package com.nabz.ai;

import com.nabz.domain.Triage;

import java.util.List;

/**
 * Structured summary of a patient's notes, shown to staff next to the queue.
 * It summarises what was written; it never diagnoses.
 */
public record NoteSummary(
        String oneLiner,
        String chiefComplaint,
        List<String> symptoms,
        String duration,
        List<String> medications,
        List<String> allergies,
        List<String> redFlags,
        List<String> followUps,
        Triage triage,
        String triageReason
) {
    public NoteSummary {
        symptoms = symptoms == null ? List.of() : symptoms;
        medications = medications == null ? List.of() : medications;
        allergies = allergies == null ? List.of() : allergies;
        redFlags = redFlags == null ? List.of() : redFlags;
        followUps = followUps == null ? List.of() : followUps;
        if (triage == null) triage = Triage.ROUTINE;
    }
}
