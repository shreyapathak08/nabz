package com.nabz.domain;

import jakarta.persistence.*;

import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

@Entity
@Table(name = "doctors")
public class Doctor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    private String speciality;

    @Column(name = "fee_inr")
    private int feeInr;

    @Column(name = "slot_minutes")
    private int slotMinutes;

    @Column(name = "day_start")
    private LocalTime dayStart;

    @Column(name = "day_end")
    private LocalTime dayEnd;

    @Column(name = "break_start")
    private LocalTime breakStart;

    @Column(name = "break_end")
    private LocalTime breakEnd;

    @Column(name = "work_days")
    private String workDays;

    private boolean active = true;

    protected Doctor() {}

    public Doctor(String name, String speciality, int feeInr, int slotMinutes,
                  LocalTime dayStart, LocalTime dayEnd, LocalTime breakStart, LocalTime breakEnd,
                  String workDays) {
        this.name = name;
        this.speciality = speciality;
        this.feeInr = feeInr;
        this.slotMinutes = slotMinutes;
        this.dayStart = dayStart;
        this.dayEnd = dayEnd;
        this.breakStart = breakStart;
        this.breakEnd = breakEnd;
        this.workDays = workDays;
    }

    public Set<DayOfWeek> workingDays() {
        return Arrays.stream(workDays.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(s -> DayOfWeek.of(Integer.parseInt(s)))
                .collect(Collectors.toSet());
    }

    /** True when [start, start + slotMinutes) overlaps the doctor's break. */
    public boolean isDuringBreak(LocalTime start) {
        if (breakStart == null || breakEnd == null) return false;
        LocalTime end = start.plusMinutes(slotMinutes);
        return start.isBefore(breakEnd) && end.isAfter(breakStart);
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getSpeciality() { return speciality; }
    public int getFeeInr() { return feeInr; }
    public int getSlotMinutes() { return slotMinutes; }
    public LocalTime getDayStart() { return dayStart; }
    public LocalTime getDayEnd() { return dayEnd; }
    public LocalTime getBreakStart() { return breakStart; }
    public LocalTime getBreakEnd() { return breakEnd; }
    public String getWorkDays() { return workDays; }
    public boolean isActive() { return active; }
}
