package com.nabz.domain;

import java.util.EnumSet;
import java.util.Set;

public enum AppointmentStatus {
    BOOKED, CHECKED_IN, IN_CONSULTATION, DONE, NO_SHOW, CANCELLED;

    /** Statuses that still occupy a place in the day's queue. */
    public static final Set<AppointmentStatus> ACTIVE = EnumSet.of(BOOKED, CHECKED_IN, IN_CONSULTATION);

    /** Allowed transitions for staff actions. Cancellation is a patient/booking action. */
    public boolean canMoveTo(AppointmentStatus next) {
        return switch (this) {
            case BOOKED -> next == CHECKED_IN || next == IN_CONSULTATION || next == NO_SHOW || next == CANCELLED;
            case CHECKED_IN -> next == IN_CONSULTATION || next == NO_SHOW || next == BOOKED;
            case IN_CONSULTATION -> next == DONE || next == CHECKED_IN;
            case NO_SHOW -> next == CHECKED_IN || next == BOOKED;
            case DONE -> next == IN_CONSULTATION;
            case CANCELLED -> false;
        };
    }
}
