package com.nabz.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nabz.domain.Appointment;
import com.nabz.domain.SummaryStatus;
import com.nabz.repo.AppointmentRepository;
import com.nabz.service.Events;
import com.nabz.service.QueueEventHub;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.regex.Pattern;

/**
 * Summarises notes once, when they are saved, and stores the result – pages never call the AI.
 * Runs in the background after the booking has committed, so a slow AI never slows down booking.
 * Order of preference: Gemini -> built-in keyword summariser -> FAILED (staff see original notes).
 */
@Service
public class SummaryService {

    private static final Logger log = LoggerFactory.getLogger(SummaryService.class);
    private static final Pattern PHONE = Pattern.compile("(\\+?91[\\s-]?)?[6-9]\\d{4}[\\s-]?\\d{5}");
    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+\\.[\\w.]+");

    private final AppointmentRepository appointments;
    private final GeminiClient gemini;
    private final BasicSummarizer basic;
    private final ObjectMapper mapper;
    private final QueueEventHub hub;
    private final TransactionTemplate tx;

    public SummaryService(AppointmentRepository appointments, GeminiClient gemini, BasicSummarizer basic,
                          ObjectMapper mapper, QueueEventHub hub, PlatformTransactionManager txManager) {
        this.appointments = appointments;
        this.gemini = gemini;
        this.basic = basic;
        this.mapper = mapper;
        this.hub = hub;
        this.tx = new TransactionTemplate(txManager);
    }

    @Async
    @TransactionalEventListener(fallbackExecution = true)
    public void onSummaryRequested(Events.SummaryRequested event) {
        summarise(event.appointmentId());
    }

    public void summarise(long appointmentId) {
        Input input = tx.execute(s -> appointments.findById(appointmentId)
                .map(a -> new Input(a.getReason(), a.getConsultationNotes(), a.getPatient().getName(),
                        a.getPatient().getAge(), a.getPatient().getGender()))
                .orElse(null));
        if (input == null) return;

        NoteSummary summary = null;
        SummaryStatus status = SummaryStatus.FAILED;

        if (gemini.enabled()) {
            try {
                summary = gemini.summarise(anonymise(input));
                status = SummaryStatus.AI;
            } catch (Exception e) {
                log.warn("AI summary failed for appointment {} – using basic summary: {}", appointmentId, e.getMessage());
            }
        }
        if (summary == null) {
            try {
                summary = basic.summarise(input.reason(), input.notes());
                status = SummaryStatus.BASIC;
            } catch (Exception e) {
                log.error("Basic summary failed for appointment {}", appointmentId, e);
            }
        }

        final NoteSummary result = summary;
        final SummaryStatus finalStatus = status;
        tx.executeWithoutResult(s -> appointments.findById(appointmentId).ifPresent(a -> {
            a.applySummary(result == null ? null : toJson(result), finalStatus,
                    result == null ? null : result.triage());
            appointments.save(a);
        }));
        hub.broadcast(new Events.QueueChanged("summary", appointmentId));
    }

    /** Only age, gender and the notes leave the server. Names, phone numbers and emails are stripped. */
    String anonymise(Input in) {
        String reason = scrub(in.reason(), in.name());
        String notes = scrub(in.notes(), in.name());
        StringBuilder sb = new StringBuilder();
        sb.append("Patient: ")
                .append(in.age() == null ? "age not given" : in.age() + " years")
                .append(", ")
                .append(in.gender() == null ? "gender not given" : in.gender())
                .append("\n\nReason for visit (written by the patient):\n")
                .append(reason == null || reason.isBlank() ? "(none)" : reason);
        if (notes != null && !notes.isBlank()) {
            sb.append("\n\nConsultation notes (written by the doctor):\n").append(notes);
        }
        return sb.toString();
    }

    private static String scrub(String text, String name) {
        if (text == null) return null;
        String out = PHONE.matcher(text).replaceAll("[phone]");
        out = EMAIL.matcher(out).replaceAll("[email]");
        if (name != null) {
            for (String part : name.trim().split("\\s+")) {
                if (part.length() >= 3) {
                    out = out.replaceAll("(?i)\\b" + Pattern.quote(part) + "\\b", "[patient]");
                }
            }
        }
        return out;
    }

    private String toJson(NoteSummary s) {
        try {
            return mapper.writeValueAsString(s);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    record Input(String reason, String notes, String name, Integer age, String gender) {}
}
