package com.nabz.service;

/** Application events, published inside transactions and handled after commit. */
public final class Events {
    private Events() {}

    /** Something changed in the queue (booking, cancel, status, walk-in, new summary). */
    public record QueueChanged(String reason, Long appointmentId) {}

    /** An appointment's notes need (re)summarising. */
    public record SummaryRequested(long appointmentId) {}
}
