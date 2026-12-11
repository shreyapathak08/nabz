package com.nabz.web;

import com.nabz.ai.NoteSummary;
import com.nabz.domain.AppointmentStatus;
import com.nabz.domain.SummaryStatus;
import com.nabz.domain.Triage;
import com.nabz.service.SlotService.SlotState;
import jakarta.validation.constraints.*;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** Request and response shapes of the HTTP API. */
public final class Dtos {
    private Dtos() {}

    // ------------------------------------------------------------ public

    public record ClinicDto(String name, String address, String phone, String hours, String timezone,
                            LocalDate today, int holdMinutes, int bookingWindowDays) {}

    public record DoctorDto(long id, String name, String speciality, int feeInr, int slotMinutes,
                            String initials, List<Integer> workDays, OffsetDateTime nextAvailable) {}

    public record SlotDto(OffsetDateTime start, OffsetDateTime end, int tokenNo, SlotState state) {}

    public record DaySlotsDto(long doctorId, LocalDate date, boolean working, List<SlotDto> slots) {}

    public record HoldRequest(@NotNull Long doctorId, @NotNull OffsetDateTime slotStart, UUID releaseToken) {}

    public record HoldDto(UUID holdToken, long doctorId, OffsetDateTime slotStart, OffsetDateTime expiresAt,
                          long secondsLeft) {}

    public record BookingRequest(
            @NotNull UUID holdToken,
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Size(max = 20) String phone,
            @Min(0) @Max(120) Integer age,
            @Size(max = 10) String gender,
            @NotBlank @Size(min = 3, max = 1000) String reason) {}

    public record PhoneRequest(@NotBlank String phone) {}

    public record RescheduleRequest(@NotBlank String phone, @NotNull UUID holdToken) {}

    public record QueueInfoDto(Integer position, Integer estimatedWaitMinutes, boolean today) {}

    public record DoctorRef(long id, String name, String speciality) {}

    public record BookingDto(String code, AppointmentStatus status, int tokenNo,
                             OffsetDateTime slotStart, OffsetDateTime slotEnd,
                             DoctorRef doctor, String patientName, String phoneMasked, String reason,
                             QueueInfoDto queue) {}

    // ------------------------------------------------------------ auth

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {}

    public record SessionDto(String token, OffsetDateTime expiresAt, String name, String email) {}

    // ------------------------------------------------------------ staff

    public record PatientRef(long id, String name, String phone, Integer age, String gender) {}

    public record QueueItemDto(long id, String code, int tokenNo, OffsetDateTime slotStart, AppointmentStatus status,
                               boolean walkIn, PatientRef patient, DoctorRef doctor, String reason,
                               String oneLiner, Triage triage, SummaryStatus summaryStatus) {}

    public record QueueCounts(int total, int waiting, int inConsultation, int done, int noShow, int urgent) {}

    public record QueueDto(LocalDate date, QueueCounts counts, List<QueueItemDto> items) {}

    public record VisitDto(long id, String code, OffsetDateTime slotStart, String doctorName,
                           AppointmentStatus status, String oneLiner) {}

    public record AppointmentDetailDto(QueueItemDto item, String consultationNotes, NoteSummary summary,
                                       List<VisitDto> history) {}

    public record StatusRequest(@NotNull AppointmentStatus status) {}

    public record NotesRequest(@Size(max = 4000) String notes) {}

    public record WalkInRequest(
            @NotNull Long doctorId,
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Size(max = 20) String phone,
            @Min(0) @Max(120) Integer age,
            @Size(max = 10) String gender,
            @NotBlank @Size(min = 3, max = 1000) String reason) {}

    public record ErrorDto(String code, String message, List<String> details) {}
}
