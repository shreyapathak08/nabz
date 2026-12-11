package com.nabz.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nabz.ai.NoteSummary;
import com.nabz.domain.Appointment;
import com.nabz.domain.Doctor;
import com.nabz.service.BookingService;
import com.nabz.service.SlotService;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;

@Component
public class Mapper {

    private final ZoneId zone;
    private final ObjectMapper json;

    public Mapper(SlotService slots, ObjectMapper json) {
        this.zone = slots.zone();
        this.json = json;
    }

    public OffsetDateTime local(Instant i) {
        return i == null ? null : i.atZone(zone).toOffsetDateTime();
    }

    public Dtos.DoctorDto doctor(Doctor d, Instant nextAvailable) {
        List<Integer> days = Arrays.stream(d.getWorkDays().split(","))
                .map(String::trim).filter(s -> !s.isEmpty()).map(Integer::parseInt).toList();
        return new Dtos.DoctorDto(d.getId(), d.getName(), d.getSpeciality(), d.getFeeInr(), d.getSlotMinutes(),
                initials(d.getName()), days, local(nextAvailable));
    }

    public Dtos.DoctorRef doctorRef(Doctor d) {
        return new Dtos.DoctorRef(d.getId(), d.getName(), d.getSpeciality());
    }

    public Dtos.BookingDto booking(Appointment a, BookingService.QueueInfo q) {
        return new Dtos.BookingDto(a.getBookingCode(), a.getStatus(), a.getTokenNo(),
                local(a.getSlotStart()), local(a.getSlotEnd()), doctorRef(a.getDoctor()),
                a.getPatient().getName(), maskPhone(a.getPatient().getPhone()), a.getReason(),
                q == null ? null : new Dtos.QueueInfoDto(q.position(), q.estimatedWaitMinutes(), q.today()));
    }

    public Dtos.QueueItemDto item(Appointment a) {
        NoteSummary s = summary(a);
        var p = a.getPatient();
        return new Dtos.QueueItemDto(a.getId(), a.getBookingCode(), a.getTokenNo(), local(a.getSlotStart()),
                a.getStatus(), a.isWalkIn(),
                new Dtos.PatientRef(p.getId(), p.getName(), p.getPhone(), p.getAge(), p.getGender()),
                doctorRef(a.getDoctor()), a.getReason(),
                s == null ? null : s.oneLiner(), a.getTriage(), a.getSummaryStatus());
    }

    public Dtos.VisitDto visit(Appointment a) {
        NoteSummary s = summary(a);
        return new Dtos.VisitDto(a.getId(), a.getBookingCode(), local(a.getSlotStart()), a.getDoctor().getName(),
                a.getStatus(), s == null ? a.getReason() : s.oneLiner());
    }

    public NoteSummary summary(Appointment a) {
        if (a.getAiSummary() == null) return null;
        try {
            return json.readValue(a.getAiSummary(), NoteSummary.class);
        } catch (Exception e) {
            return null;
        }
    }

    static String initials(String name) {
        String cleaned = name.replaceFirst("(?i)^dr\\.?\\s+", "").trim();
        String[] parts = cleaned.split("\\s+");
        String first = parts.length > 0 && !parts[0].isEmpty() ? parts[0].substring(0, 1) : "";
        String last = parts.length > 1 ? parts[parts.length - 1].substring(0, 1) : "";
        return (first + last).toUpperCase();
    }

    static String maskPhone(String phone) {
        if (phone == null || phone.length() < 4) return phone;
        return "•••••• " + phone.substring(phone.length() - 4);
    }
}
