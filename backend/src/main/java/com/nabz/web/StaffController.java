package com.nabz.web;

import com.nabz.domain.Appointment;
import com.nabz.domain.AppointmentStatus;
import com.nabz.domain.Triage;
import com.nabz.repo.DoctorRepository;
import com.nabz.service.BookingService;
import com.nabz.service.QueueEventHub;
import com.nabz.service.SlotService;
import com.nabz.service.StaffService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/staff")
@Tag(name = "Staff", description = "Front desk and doctor endpoints – JWT required")
@SecurityRequirement(name = "bearer")
public class StaffController {

    private final StaffService staff;
    private final SlotService slots;
    private final DoctorRepository doctors;
    private final QueueEventHub hub;
    private final Mapper map;

    public StaffController(StaffService staff, SlotService slots, DoctorRepository doctors, QueueEventHub hub,
                           Mapper map) {
        this.staff = staff;
        this.slots = slots;
        this.doctors = doctors;
        this.hub = hub;
        this.map = map;
    }

    @GetMapping("/doctors")
    public List<Dtos.DoctorDto> doctors() {
        return doctors.findByActiveTrueOrderByIdAsc().stream().map(d -> map.doctor(d, null)).toList();
    }

    @GetMapping("/queue")
    @Operation(summary = "The day's queue (defaults to today), optionally for one doctor")
    public Dtos.QueueDto queue(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                               @RequestParam(required = false) Long doctorId) {
        LocalDate day = date == null ? slots.today() : date;
        List<Appointment> list = staff.queue(day, doctorId);
        int waiting = 0, inRoom = 0, done = 0, noShow = 0, urgent = 0;
        for (Appointment a : list) {
            switch (a.getStatus()) {
                case BOOKED, CHECKED_IN -> waiting++;
                case IN_CONSULTATION -> inRoom++;
                case DONE -> done++;
                case NO_SHOW -> noShow++;
                default -> { }
            }
            if (a.getTriage() == Triage.URGENT && AppointmentStatus.ACTIVE.contains(a.getStatus())) urgent++;
        }
        return new Dtos.QueueDto(day, new Dtos.QueueCounts(list.size(), waiting, inRoom, done, noShow, urgent),
                list.stream().map(map::item).toList());
    }

    @GetMapping("/appointments/{id}")
    public Dtos.AppointmentDetailDto detail(@PathVariable long id) {
        return detailDto(staff.get(id));
    }

    @PatchMapping("/appointments/{id}/status")
    public Dtos.QueueItemDto status(@PathVariable long id, @Valid @RequestBody Dtos.StatusRequest req) {
        return map.item(staff.updateStatus(id, req.status()));
    }

    @PutMapping("/appointments/{id}/notes")
    @Operation(summary = "Save consultation notes; the summary is regenerated in the background")
    public Dtos.AppointmentDetailDto notes(@PathVariable long id, @Valid @RequestBody Dtos.NotesRequest req) {
        return detailDto(staff.saveNotes(id, req.notes()));
    }

    @PostMapping("/appointments/{id}/summarise")
    public Dtos.AppointmentDetailDto resummarise(@PathVariable long id) {
        return detailDto(staff.resummarise(id));
    }

    @PostMapping("/walk-ins")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a walk-in to the current or next free slot today")
    public Dtos.QueueItemDto walkIn(@Valid @RequestBody Dtos.WalkInRequest req) {
        Appointment a = staff.addWalkIn(req.doctorId(), new BookingService.PatientDetails(
                req.name(), req.phone(), req.age(), req.gender(), req.reason()));
        return map.item(a);
    }

    @GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(summary = "Server-Sent Events: 'queue' fires whenever the queue changes")
    public SseEmitter stream() {
        return hub.subscribe();
    }

    private Dtos.AppointmentDetailDto detailDto(Appointment a) {
        Appointment fresh = staff.get(a.getId());
        return new Dtos.AppointmentDetailDto(map.item(fresh), fresh.getConsultationNotes(), map.summary(fresh),
                staff.history(fresh).stream().map(map::visit).toList());
    }
}
