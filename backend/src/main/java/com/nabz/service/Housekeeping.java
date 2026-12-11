package com.nabz.service;

import com.nabz.repo.SlotHoldRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Expired holds are already ignored by every query; this just keeps the table small. */
@Component
public class Housekeeping {

    private final SlotHoldRepository holds;

    public Housekeeping(SlotHoldRepository holds) {
        this.holds = holds;
    }

    @Scheduled(fixedRate = 60_000)
    public void purgeExpiredHolds() {
        holds.purgeExpired();
    }
}
