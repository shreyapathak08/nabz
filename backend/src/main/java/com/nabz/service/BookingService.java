package com.nabz.service;

import com.nabz.config.NabzProperties;
import com.nabz.domain.Appointment;
import com.nabz.domain.AppointmentStatus;
import com.nabz.domain.Patient;
import com.nabz.repo.AppointmentRepository;
import com.nabz.repo.PatientRepository;
import com.nabz.repo.SlotHoldRepository;
import com.nabz.repo.SlotHoldRepository.Hold;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Patient-side booking flow:  hold a slot  ->  confirm with details  ->  (cancel | reschedule).
 *
 * Double booking is prevented in two layers:
 *  1. Holds: one atomic INSERT ... ON CONFLICT decides who gets the 5-minute hold.
 *  2. The partial unique index on appointments(doctor_id, slot_start) – the final word, even if
 *     a bug or a direct API call skips the hold step.
 */
@Service
public class BookingService {

    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
    private static final SecureRandom RANDOM = new SecureRandom();

    public record PatientDetails(String name, String phone, Integer age, String gender, String reason) {}

    public record QueueInfo(Integer position, Integer estimatedWaitMinutes, boolean today) {}

    private final SlotService slots;
    private final SlotHoldRepository holds;
    private final AppointmentRepository appointments;
    private final PatientRepository patients;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final JdbcTemplate jdbc;
    private final int holdMinutes;

    public BookingService(SlotService slots, SlotHoldRepository holds, AppointmentRepository appointments,
                          PatientRepository patients, ApplicationEventPublisher events, Clock clock,
                          JdbcTemplate jdbc, NabzProperties props) {
        this.slots = slots;
        this.holds = holds;
        this.appointments = appointments;
        this.patients = patients;
        this.events = events;
        this.clock = clock;
        this.jdbc = jdbc;
        this.holdMinutes = props.holdMinutes();
    }

    // ---------------------------------------------------------------- holds

    @Transactional
    public Hold hold(long doctorId, Instant slotStart, UUID releaseToken) {
        if (releaseToken != null) holds.release(releaseToken); // patient switched to another slot
        SlotService.ValidSlot slot = slots.validateFutureSlot(doctorId, slotStart);
        return holds.tryHold(doctorId, slot.start(), holdMinutes)
                .orElseThrow(ApiException::slotTaken);
    }

    @Transactional
    public void release(UUID token) {
        holds.release(token);
    }

    // ---------------------------------------------------------------- confirm

    @Transactional
    public Appointment confirm(UUID holdToken, PatientDetails details) {
        Hold hold = holds.consume(holdToken).orElseThrow(ApiException::holdExpired);
        SlotService.ValidSlot slot = slots.validateFutureSlot(hold.doctorId(), hold.slotStart());
        Patient patient = upsertPatient(details);
        Appointment appt = insert(slot, patient, false, details.reason());
        events.publishEvent(new Events.SummaryRequested(appt.getId()));
        events.publishEvent(new Events.QueueChanged("booked", appt.getId()));
        return appt;
    }

    /** Moves a booking to a newly held slot in one transaction: new one is created, old one cancelled. */
    @Transactional
    public Appointment reschedule(String code, String phone, UUID holdToken) {
        Appointment old = findOwned(code, phone);
        if (old.getStatus() != AppointmentStatus.BOOKED) {
            throw ApiException.badRequest("NOT_RESCHEDULABLE", "Only upcoming bookings can be rescheduled.");
        }
        Hold hold = holds.consume(holdToken).orElseThrow(ApiException::holdExpired);
        SlotService.ValidSlot slot = slots.validateFutureSlot(hold.doctorId(), hold.slotStart());
        old.moveTo(AppointmentStatus.CANCELLED);
        appointments.saveAndFlush(old); // frees the old slot before inserting (same doctor + same slot edge case)
        Appointment appt = insert(slot, old.getPatient(), false, old.getReason());
        events.publishEvent(new Events.SummaryRequested(appt.getId()));
        events.publishEvent(new Events.QueueChanged("rescheduled", appt.getId()));
        return appt;
    }

    @Transactional
    public Appointment cancel(String code, String phone) {
        Appointment appt = findOwned(code, phone);
        if (appt.getStatus() != AppointmentStatus.BOOKED && appt.getStatus() != AppointmentStatus.CHECKED_IN) {
            throw ApiException.badRequest("NOT_CANCELLABLE", "This booking can no longer be cancelled.");
        }
        appt.moveTo(AppointmentStatus.CANCELLED);
        events.publishEvent(new Events.QueueChanged("cancelled", appt.getId()));
        return appt;
    }

    @Transactional(readOnly = true)
    public Appointment findOwned(String code, String phone) {
        Appointment appt = appointments.findByBookingCode(code.trim().toUpperCase())
                .orElseThrow(() -> ApiException.notFound("Booking"));
        if (!appt.getPatient().getPhone().equals(normalisePhone(phone))) {
            // Same message as "not found" so booking codes can't be probed
            throw ApiException.notFound("Booking");
        }
        return appt;
    }

    // ---------------------------------------------------------------- queue position

    public QueueInfo queueInfo(Appointment appt) {
        LocalDate apptDay = appt.getSlotStart().atZone(slots.zone()).toLocalDate();
        boolean isToday = apptDay.equals(slots.today());
        if (!isToday || !AppointmentStatus.ACTIVE.contains(appt.getStatus())) {
            return new QueueInfo(null, null, isToday);
        }
        if (appt.getStatus() == AppointmentStatus.IN_CONSULTATION) return new QueueInfo(0, 0, true);
        long ahead = appointments.countAhead(appt.getDoctor().getId(), slots.dayStart(apptDay),
                appt.getSlotStart(), AppointmentStatus.ACTIVE);
        int slotMins = appt.getDoctor().getSlotMinutes();
        // Wait is the later of "people ahead x slot length" and "time until the slot starts"
        long untilSlot = Math.max(0, java.time.Duration.between(clock.instant(), appt.getSlotStart()).toMinutes());
        long wait = Math.max(ahead * slotMins, untilSlot);
        return new QueueInfo((int) ahead + 1, (int) wait, true);
    }

    // ---------------------------------------------------------------- shared helpers (also used by walk-ins)

    /**
     * Returning patients are recognised by phone number: one record per phone, refreshed with the
     * latest details. A single upsert statement, so two first bookings from one phone can't collide.
     */
    Patient upsertPatient(PatientDetails d) {
        String phone = normalisePhone(d.phone());
        Long id = jdbc.queryForObject("""
                        INSERT INTO patients (name, phone, age, gender) VALUES (?, ?, ?::int, ?)
                        ON CONFLICT (phone) DO UPDATE
                            SET name = EXCLUDED.name,
                                age = COALESCE(EXCLUDED.age, patients.age),
                                gender = COALESCE(EXCLUDED.gender, patients.gender)
                        RETURNING id
                        """, Long.class,
                d.name().trim(), phone, d.age(), blankToNull(d.gender()));
        return patients.findById(id).orElseThrow();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    Appointment insert(SlotService.ValidSlot slot, Patient patient, boolean walkIn, String reason) {
        Appointment appt = new Appointment(newCode(), slot.doctor(), patient, slot.start(), slot.end(),
                slot.tokenNo(), walkIn, reason.trim());
        try {
            return appointments.saveAndFlush(appt);
        } catch (DataIntegrityViolationException e) {
            throw ApiException.slotTaken();
        }
    }

    public static String normalisePhone(String raw) {
        if (raw == null) throw ApiException.badRequest("INVALID_PHONE", "Phone number is required.");
        String digits = raw.replaceAll("\\D", "");
        if (digits.length() == 12 && digits.startsWith("91")) digits = digits.substring(2);
        if (digits.length() == 11 && digits.startsWith("0")) digits = digits.substring(1);
        if (!digits.matches("[6-9]\\d{9}")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PHONE", "Enter a valid 10-digit mobile number.");
        }
        return digits;
    }

    private static String newCode() {
        StringBuilder sb = new StringBuilder("NBZ-");
        for (int i = 0; i < 6; i++) sb.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
        return sb.toString();
    }
}
