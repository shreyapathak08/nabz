package com.nabz.service;

import com.nabz.domain.Appointment;
import com.nabz.domain.AppointmentStatus;
import com.nabz.domain.Doctor;
import com.nabz.domain.Patient;
import com.nabz.repo.AppointmentRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.util.List;

@Service
public class StaffService {

    private final AppointmentRepository appointments;
    private final SlotService slots;
    private final BookingService booking;
    private final ApplicationEventPublisher events;
    private final TransactionTemplate newTx;

    public StaffService(AppointmentRepository appointments, SlotService slots, BookingService booking,
                        ApplicationEventPublisher events, PlatformTransactionManager txManager) {
        this.appointments = appointments;
        this.slots = slots;
        this.booking = booking;
        this.events = events;
        this.newTx = new TransactionTemplate(txManager);
        this.newTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Transactional(readOnly = true)
    public List<Appointment> queue(LocalDate date, Long doctorId) {
        var from = slots.dayStart(date);
        var to = slots.dayEnd(date);
        return doctorId == null
                ? appointments.findDay(from, to)
                : appointments.findDayForDoctor(from, to, doctorId);
    }

    @Transactional(readOnly = true)
    public Appointment get(long id) {
        return appointments.findById(id).orElseThrow(() -> ApiException.notFound("Appointment"));
    }

    @Transactional(readOnly = true)
    public List<Appointment> history(Appointment appt) {
        return appointments.findHistory(appt.getPatient().getId(), appt.getId());
    }

    @Transactional
    public Appointment updateStatus(long id, AppointmentStatus next) {
        Appointment appt = get(id);
        if (appt.getStatus() == next) return appt;
        if (!appt.getStatus().canMoveTo(next)) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_TRANSITION",
                    "Can't change " + appt.getStatus() + " to " + next + ".");
        }
        appt.moveTo(next);
        events.publishEvent(new Events.QueueChanged("status", appt.getId()));
        return appt;
    }

    @Transactional
    public Appointment saveNotes(long id, String notes) {
        Appointment appt = get(id);
        appt.setConsultationNotes(notes == null ? null : notes.trim());
        events.publishEvent(new Events.SummaryRequested(appt.getId()));
        events.publishEvent(new Events.QueueChanged("notes", appt.getId()));
        return appt;
    }

    @Transactional
    public Appointment resummarise(long id) {
        Appointment appt = get(id);
        appt.markSummaryPending();
        events.publishEvent(new Events.SummaryRequested(appt.getId()));
        events.publishEvent(new Events.QueueChanged("summary", appt.getId()));
        return appt;
    }

    /**
     * Fits a walk-in into the current slot if it's free, otherwise the next free one today.
     * Each attempt runs in its own transaction: if an online booking wins a slot at the same
     * instant, the unique index rejects us and we simply try the next slot.
     */
    public Appointment addWalkIn(long doctorId, BookingService.PatientDetails details) {
        BookingService.normalisePhone(details.phone()); // validate before doing any work
        Doctor doctor = slots.doctor(doctorId);
        List<SlotService.ValidSlot> candidates = slots.walkInCandidates(doctor);
        for (SlotService.ValidSlot slot : candidates) {
            try {
                Appointment appt = newTx.execute(status -> {
                    Patient patient = booking.upsertPatient(details);
                    Appointment a = booking.insert(slot, patient, true, details.reason());
                    events.publishEvent(new Events.SummaryRequested(a.getId()));
                    events.publishEvent(new Events.QueueChanged("walk-in", a.getId()));
                    return a;
                });
                if (appt != null) return appt;
            } catch (ApiException e) {
                if (!"SLOT_TAKEN".equals(e.code())) throw e;
                // taken a moment ago – try the next slot
            }
        }
        throw new ApiException(HttpStatus.CONFLICT, "NO_SLOTS_LEFT",
                "No free slots left today for " + doctor.getName() + ".");
    }
}
