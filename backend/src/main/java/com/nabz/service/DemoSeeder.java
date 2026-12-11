package com.nabz.service;

import com.nabz.config.NabzProperties;
import com.nabz.domain.*;
import com.nabz.repo.AppointmentRepository;
import com.nabz.repo.DoctorRepository;
import com.nabz.repo.StaffUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Makes the live demo useful the moment a judge opens it: a staff login, three doctors, and a
 * realistic queue for *today* (re-created every day at 00:05 IST, and on startup if today is empty).
 * Turn off in a real clinic with SEED_DEMO=false.
 */
@Component
public class DemoSeeder {

    private static final Logger log = LoggerFactory.getLogger(DemoSeeder.class);

    private record Sample(String name, String phone, int age, String gender, String reason, int doctorIndex,
                          boolean walkIn) {}

    /*
     * Order matters: per doctor, the first two land in slots that already ended (Done), the third is
     * with the doctor now, the rest are waiting. So the urgent chest-pain patient is visibly waiting.
     */
    private static final List<Sample> SAMPLES = List.of(
            new Sample("Priya Verma", "9810000002", 29, "Female",
                    "3 din se bukhar aur khansi hai. Took Dolo 650 twice. Allergic to penicillin.", 0, false),
            new Sample("Meena Gupta", "9810000004", 64, "Female",
                    "Routine sugar and BP check-up. Taking metformin and telmisartan. No new complaints.", 0, false),
            new Sample("Imran Khan", "9810000006", 41, "Male",
                    "Lower back pain for 1 month after lifting heavy boxes. Taking ibuprofen sometimes.", 0, true),
            new Sample("Rajesh Kumar", "9810000001", 58, "Male",
                    "Chest pain and tightness since this morning, feels breathless while climbing stairs. On amlodipine for BP.", 0, false),
            new Sample("Ishita Rao", "9810000007", 3, "Female",
                    "Runny nose and sneezing for 4 days, playing normally. Follow-up for last week's cough.", 1, false),
            new Sample("Aarav Singh", "9810000003", 6, "Male",
                    "My son has been vomiting since last night and is not eating. Mild fever.", 1, false),
            new Sample("Vikram Patel", "9810000008", 47, "Male",
                    "Acne scars and pigmentation on face, want treatment options.", 2, false),
            new Sample("Neha Joshi", "9810000005", 34, "Female",
                    "Itchy red rash on both arms for 2 weeks, worse at night. No known allergies.", 2, false)
    );

    private final DoctorRepository doctors;
    private final StaffUserRepository staff;
    private final AppointmentRepository appointments;
    private final SlotService slots;
    private final BookingService booking;
    private final PasswordEncoder encoder;
    private final ApplicationEventPublisher events;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final NabzProperties props;

    public DemoSeeder(DoctorRepository doctors, StaffUserRepository staff, AppointmentRepository appointments,
                      SlotService slots, BookingService booking, PasswordEncoder encoder,
                      ApplicationEventPublisher events, PlatformTransactionManager txManager, Clock clock,
                      NabzProperties props) {
        this.doctors = doctors;
        this.staff = staff;
        this.appointments = appointments;
        this.slots = slots;
        this.booking = booking;
        this.encoder = encoder;
        this.events = events;
        this.tx = new TransactionTemplate(txManager);
        this.clock = clock;
        this.props = props;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onStartup() {
        if (!props.demo().seed()) return;
        tx.executeWithoutResult(s -> {
            seedStaff();
            seedDoctors();
        });
        seedToday();
    }

    @Scheduled(cron = "0 5 0 * * *", zone = "Asia/Kolkata")
    public void daily() {
        if (props.demo().seed()) seedToday();
    }

    private void seedStaff() {
        String email = props.demo().staffEmail();
        if (staff.findByEmailIgnoreCase(email).isEmpty()) {
            staff.save(new StaffUser(email, "Front Desk", encoder.encode(props.demo().staffPassword())));
            log.info("Seeded staff login {}", email);
        }
    }

    private void seedDoctors() {
        if (doctors.count() > 0) return;
        doctors.save(new Doctor("Dr. Ananya Sharma", "General Physician", 500, 15,
                LocalTime.of(9, 0), LocalTime.of(20, 0), LocalTime.of(13, 0), LocalTime.of(14, 0),
                "1,2,3,4,5,6,7"));
        doctors.save(new Doctor("Dr. Rohan Mehta", "Paediatrician", 700, 20,
                LocalTime.of(10, 0), LocalTime.of(18, 0), LocalTime.of(13, 30), LocalTime.of(14, 30),
                "1,2,3,4,5,6"));
        doctors.save(new Doctor("Dr. Kavya Iyer", "Dermatologist", 800, 15,
                LocalTime.of(11, 0), LocalTime.of(19, 0), LocalTime.of(15, 0), LocalTime.of(15, 30),
                "1,2,3,4,5"));
        log.info("Seeded 3 doctors");
    }

    /** Spreads the sample patients around "now": a few already seen, one in the room, the rest waiting. */
    void seedToday() {
        LocalDate today = slots.today();
        if (appointments.existsBySlotStartGreaterThanEqualAndSlotStartLessThan(slots.dayStart(today), slots.dayEnd(today))) {
            return;
        }
        List<Long> ids = new ArrayList<>();
        tx.executeWithoutResult(s -> {
            List<Doctor> docs = doctors.findByActiveTrueOrderByIdAsc();
            Instant now = clock.instant();
            int[] cursor = new int[docs.size()];
            for (int i = 0; i < SAMPLES.size(); i++) {
                Sample sample = SAMPLES.get(i);
                if (sample.doctorIndex() >= docs.size()) continue;
                Doctor doc = docs.get(sample.doctorIndex());
                List<SlotService.Slot> day = slots.slotsFor(doc, today);
                if (day.isEmpty()) continue;

                // Start two slots before "now" so the queue has history, the current patient and upcoming ones
                int startIdx = 0;
                for (int k = 0; k < day.size(); k++) {
                    if (day.get(k).end().isAfter(now)) { startIdx = Math.max(0, k - 2); break; }
                    startIdx = Math.max(0, day.size() - 3);
                }
                int idx = Math.min(day.size() - 1, startIdx + cursor[sample.doctorIndex()]++);
                SlotService.Slot slot = day.get(idx);
                if (slot.state() == SlotService.SlotState.BOOKED) continue;

                Patient p = booking.upsertPatient(new BookingService.PatientDetails(
                        sample.name(), sample.phone(), sample.age(), sample.gender(), sample.reason()));
                Appointment a = booking.insert(new SlotService.ValidSlot(doc, slot.start(), slot.end(), slot.tokenNo()),
                        p, sample.walkIn(), sample.reason());

                if (slot.end().isBefore(now)) a.moveTo(AppointmentStatus.DONE);
                else if (!slot.start().isAfter(now)) a.moveTo(AppointmentStatus.IN_CONSULTATION);
                else if (Duration.between(now, slot.start()).toMinutes() < 30) a.moveTo(AppointmentStatus.CHECKED_IN);
                ids.add(a.getId());
            }
            seedPastVisit(docs, today);
        });
        ids.forEach(id -> events.publishEvent(new Events.SummaryRequested(id)));
        log.info("Seeded {} demo appointments for {}", ids.size(), today);
    }

    /** One returning patient, so "past visits" has something to show. */
    private void seedPastVisit(List<Doctor> docs, LocalDate today) {
        if (docs.isEmpty()) return;
        Doctor doc = docs.get(0);
        LocalDate past = today.minusDays(7);
        List<SlotService.Slot> day = slots.slotsFor(doc, past);
        if (day.isEmpty()) return;
        SlotService.Slot slot = day.get(Math.min(4, day.size() - 1));
        if (slot.state() == SlotService.SlotState.BOOKED) return;
        Patient p = booking.upsertPatient(new BookingService.PatientDetails(
                "Priya Verma", "9810000002", 29, "Female", ""));
        Appointment a = booking.insert(new SlotService.ValidSlot(doc, slot.start(), slot.end(), slot.tokenNo()), p, false,
                "Sore throat and mild fever for 2 days.");
        a.moveTo(AppointmentStatus.DONE);
        a.setConsultationNotes("Viral pharyngitis suspected. Advised warm saline gargles, paracetamol SOS. Allergic to penicillin – avoid. Follow-up if fever persists beyond 3 days.");
        events.publishEvent(new Events.SummaryRequested(a.getId()));
    }
}
