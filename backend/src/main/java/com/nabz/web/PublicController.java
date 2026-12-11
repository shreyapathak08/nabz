package com.nabz.web;

import com.nabz.config.NabzProperties;
import com.nabz.domain.Appointment;
import com.nabz.domain.Doctor;
import com.nabz.repo.DoctorRepository;
import com.nabz.repo.SlotHoldRepository;
import com.nabz.service.BookingService;
import com.nabz.service.SlotService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/public")
@Tag(name = "Patient", description = "Public booking endpoints – no login")
public class PublicController {

    private final NabzProperties props;
    private final DoctorRepository doctors;
    private final SlotService slots;
    private final BookingService booking;
    private final Mapper map;
    private final Clock clock;

    public PublicController(NabzProperties props, DoctorRepository doctors, SlotService slots,
                            BookingService booking, Mapper map, Clock clock) {
        this.props = props;
        this.doctors = doctors;
        this.slots = slots;
        this.booking = booking;
        this.map = map;
        this.clock = clock;
    }

    @GetMapping("/clinic")
    public Dtos.ClinicDto clinic() {
        var c = props.clinic();
        return new Dtos.ClinicDto(c.name(), c.address(), c.phone(), c.hours(), props.zone(), slots.today(),
                props.holdMinutes(), SlotService.BOOKING_WINDOW_DAYS);
    }

    @GetMapping("/doctors")
    public List<Dtos.DoctorDto> doctors() {
        return doctors.findByActiveTrueOrderByIdAsc().stream()
                .map(d -> map.doctor(d, slots.nextAvailable(d).map(SlotService.Slot::start).orElse(null)))
                .toList();
    }

    @GetMapping("/doctors/{id}/slots")
    @Operation(summary = "All slots for a doctor on a date, with state AVAILABLE / BOOKED / HELD / PAST")
    public Dtos.DaySlotsDto slots(@PathVariable long id,
                                  @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        Doctor d = slots.doctor(id);
        var list = slots.slotsFor(d, date).stream()
                .map(s -> new Dtos.SlotDto(map.local(s.start()), map.local(s.end()), s.tokenNo(), s.state()))
                .toList();
        return new Dtos.DaySlotsDto(id, date, d.workingDays().contains(date.getDayOfWeek()), list);
    }

    @PostMapping("/holds")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Hold a slot for 5 minutes while the patient fills in details. 409 if taken.")
    public Dtos.HoldDto hold(@Valid @RequestBody Dtos.HoldRequest req) {
        SlotHoldRepository.Hold h = booking.hold(req.doctorId(), req.slotStart().toInstant(), req.releaseToken());
        long secondsLeft = Math.max(0, Duration.between(clock.instant(), h.expiresAt()).toSeconds());
        return new Dtos.HoldDto(h.token(), h.doctorId(), map.local(h.slotStart()), map.local(h.expiresAt()), secondsLeft);
    }

    @DeleteMapping("/holds/{token}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void release(@PathVariable UUID token) {
        booking.release(token);
    }

    @PostMapping("/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Confirm a held slot. 410 if the hold expired, 409 if the slot was taken.")
    public Dtos.BookingDto confirm(@Valid @RequestBody Dtos.BookingRequest req) {
        Appointment a = booking.confirm(req.holdToken(), new BookingService.PatientDetails(
                req.name(), req.phone(), req.age(), req.gender(), req.reason()));
        return map.booking(a, booking.queueInfo(a));
    }

    @GetMapping("/bookings/{code}")
    @Operation(summary = "Look up a booking by code + phone, including live queue position on the day")
    public Dtos.BookingDto lookup(@PathVariable String code, @RequestParam String phone) {
        Appointment a = booking.findOwned(code, phone);
        return map.booking(a, booking.queueInfo(a));
    }

    @PostMapping("/bookings/{code}/cancel")
    public Dtos.BookingDto cancel(@PathVariable String code, @Valid @RequestBody Dtos.PhoneRequest req) {
        Appointment a = booking.cancel(code, req.phone());
        return map.booking(a, null);
    }

    @PostMapping("/bookings/{code}/reschedule")
    public Dtos.BookingDto reschedule(@PathVariable String code, @Valid @RequestBody Dtos.RescheduleRequest req) {
        Appointment a = booking.reschedule(code, req.phone(), req.holdToken());
        return map.booking(a, booking.queueInfo(a));
    }
}
