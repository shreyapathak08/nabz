package com.nabz.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "appointments")
public class Appointment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "booking_code")
    private String bookingCode;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "doctor_id")
    private Doctor doctor;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "patient_id")
    private Patient patient;

    @Column(name = "slot_start")
    private Instant slotStart;

    @Column(name = "slot_end")
    private Instant slotEnd;

    @Column(name = "token_no")
    private int tokenNo;

    @Enumerated(EnumType.STRING)
    private AppointmentStatus status = AppointmentStatus.BOOKED;

    @Column(name = "walk_in")
    private boolean walkIn;

    private String reason;

    @Column(name = "consultation_notes")
    private String consultationNotes;

    @Column(name = "ai_summary")
    private String aiSummary;

    @Enumerated(EnumType.STRING)
    @Column(name = "summary_status")
    private SummaryStatus summaryStatus = SummaryStatus.PENDING;

    @Enumerated(EnumType.STRING)
    private Triage triage;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt = Instant.now();

    protected Appointment() {}

    public Appointment(String bookingCode, Doctor doctor, Patient patient, Instant slotStart, Instant slotEnd,
                       int tokenNo, boolean walkIn, String reason) {
        this.bookingCode = bookingCode;
        this.doctor = doctor;
        this.patient = patient;
        this.slotStart = slotStart;
        this.slotEnd = slotEnd;
        this.tokenNo = tokenNo;
        this.walkIn = walkIn;
        this.reason = reason;
    }

    public void moveTo(AppointmentStatus next) {
        this.status = next;
        touch();
    }

    public void setConsultationNotes(String notes) {
        this.consultationNotes = notes;
        this.summaryStatus = SummaryStatus.PENDING;
        touch();
    }

    public void applySummary(String json, SummaryStatus status, Triage triage) {
        this.aiSummary = json;
        this.summaryStatus = status;
        this.triage = triage;
        touch();
    }

    public void markSummaryPending() {
        this.summaryStatus = SummaryStatus.PENDING;
        touch();
    }

    private void touch() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getBookingCode() { return bookingCode; }
    public Doctor getDoctor() { return doctor; }
    public Patient getPatient() { return patient; }
    public Instant getSlotStart() { return slotStart; }
    public Instant getSlotEnd() { return slotEnd; }
    public int getTokenNo() { return tokenNo; }
    public AppointmentStatus getStatus() { return status; }
    public boolean isWalkIn() { return walkIn; }
    public String getReason() { return reason; }
    public String getConsultationNotes() { return consultationNotes; }
    public String getAiSummary() { return aiSummary; }
    public SummaryStatus getSummaryStatus() { return summaryStatus; }
    public Triage getTriage() { return triage; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
