package com.nabz.service;

import com.nabz.config.NabzProperties;
import com.nabz.domain.Doctor;
import com.nabz.repo.AppointmentRepository;
import com.nabz.repo.DoctorRepository;
import com.nabz.repo.SlotHoldRepository;
import org.springframework.stereotype.Service;

import java.time.*;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Turns a doctor's schedule into concrete slots and checks that a requested slot is real.
 * Slots are never stored: they are derived from working hours, so changing hours needs no migration.
 */
@Service
public class SlotService {

    public static final int BOOKING_WINDOW_DAYS = 14;

    public enum SlotState { AVAILABLE, BOOKED, HELD, PAST }

    public record Slot(Instant start, Instant end, int tokenNo, SlotState state) {}

    /** A validated slot that exists in the doctor's schedule. */
    public record ValidSlot(Doctor doctor, Instant start, Instant end, int tokenNo) {}

    private final DoctorRepository doctors;
    private final AppointmentRepository appointments;
    private final SlotHoldRepository holds;
    private final Clock clock;
    private final ZoneId zone;

    public SlotService(DoctorRepository doctors, AppointmentRepository appointments,
                       SlotHoldRepository holds, Clock clock, NabzProperties props) {
        this.doctors = doctors;
        this.appointments = appointments;
        this.holds = holds;
        this.clock = clock;
        this.zone = props.zoneId();
    }

    public ZoneId zone() { return zone; }

    public LocalDate today() { return LocalDate.now(clock.withZone(zone)); }

    public Instant dayStart(LocalDate date) { return date.atStartOfDay(zone).toInstant(); }

    public Instant dayEnd(LocalDate date) { return date.plusDays(1).atStartOfDay(zone).toInstant(); }

    public Doctor doctor(long id) {
        return doctors.findById(id).filter(Doctor::isActive)
                .orElseThrow(() -> ApiException.notFound("Doctor"));
    }

    /** Every slot in the doctor's day, in order, with its numbering (token = position in the day). */
    public List<Slot> slotsFor(Doctor doctor, LocalDate date) {
        List<Slot> result = new ArrayList<>();
        if (!doctor.workingDays().contains(date.getDayOfWeek())) return result;

        Instant from = dayStart(date), to = dayEnd(date);
        Set<Instant> booked = new HashSet<>(appointments.findTakenSlots(doctor.getId(), from, to));
        Set<Instant> held = new HashSet<>(holds.activeHolds(doctor.getId(), from, to));
        Instant now = clock.instant();

        int index = 0;
        for (LocalTime t = doctor.getDayStart();
             !t.plusMinutes(doctor.getSlotMinutes()).isAfter(doctor.getDayEnd()) && !t.isBefore(doctor.getDayStart());
             t = t.plusMinutes(doctor.getSlotMinutes())) {
            index++;
            if (doctor.isDuringBreak(t)) continue;
            Instant start = date.atTime(t).atZone(zone).toInstant();
            Instant end = start.plus(Duration.ofMinutes(doctor.getSlotMinutes()));
            SlotState state;
            if (booked.contains(start)) state = SlotState.BOOKED;
            else if (!start.isAfter(now)) state = SlotState.PAST;
            else if (held.contains(start)) state = SlotState.HELD;
            else state = SlotState.AVAILABLE;
            result.add(new Slot(start, end, index, state));
            if (t.plusMinutes(doctor.getSlotMinutes()).equals(LocalTime.MIDNIGHT)) break;
        }
        return result;
    }

    /** Rejects anything that is not a real, future, bookable slot in the doctor's schedule. */
    public ValidSlot validateFutureSlot(long doctorId, Instant start) {
        Doctor doctor = doctor(doctorId);
        LocalDate date = start.atZone(zone).toLocalDate();
        if (date.isAfter(today().plusDays(BOOKING_WINDOW_DAYS))) {
            throw ApiException.badRequest("OUT_OF_WINDOW",
                    "Bookings open " + BOOKING_WINDOW_DAYS + " days in advance.");
        }
        if (!start.isAfter(clock.instant())) {
            throw ApiException.badRequest("SLOT_IN_PAST", "This slot has already started.");
        }
        return slotInSchedule(doctor, start)
                .orElseThrow(() -> ApiException.badRequest("INVALID_SLOT",
                        "That time is not a slot in the doctor's schedule."));
    }

    public Optional<ValidSlot> slotInSchedule(Doctor doctor, Instant start) {
        LocalDate date = start.atZone(zone).toLocalDate();
        return slotsFor(doctor, date).stream()
                .filter(s -> s.start().equals(start))
                .findFirst()
                .map(s -> new ValidSlot(doctor, s.start(), s.end(), s.tokenNo()));
    }

    /**
     * Candidate slots for a walk-in today, best first: the slot happening right now (if free),
     * then upcoming free slots. Held slots are skipped – someone is mid-booking.
     */
    public List<ValidSlot> walkInCandidates(Doctor doctor) {
        Instant now = clock.instant();
        List<ValidSlot> out = new ArrayList<>();
        for (Slot s : slotsFor(doctor, today())) {
            boolean current = !s.start().isAfter(now) && s.end().isAfter(now);
            boolean upcoming = s.start().isAfter(now);
            boolean free = s.state() == SlotState.AVAILABLE
                    || (current && s.state() == SlotState.PAST);
            if ((current || upcoming) && free) {
                out.add(new ValidSlot(doctor, s.start(), s.end(), s.tokenNo()));
            }
        }
        return out;
    }

    /** Next bookable slot from now, looking up to the booking window ahead. */
    public Optional<Slot> nextAvailable(Doctor doctor) {
        LocalDate d = today();
        for (int i = 0; i <= BOOKING_WINDOW_DAYS; i++) {
            Optional<Slot> s = slotsFor(doctor, d.plusDays(i)).stream()
                    .filter(x -> x.state() == SlotState.AVAILABLE)
                    .findFirst();
            if (s.isPresent()) return s;
        }
        return Optional.empty();
    }
}
