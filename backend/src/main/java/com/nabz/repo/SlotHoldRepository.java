package com.nabz.repo;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Slot holds are written with plain SQL because the whole "is it free? then take it" decision
 * has to happen inside ONE statement. Splitting it into a read and a write is exactly the race
 * that causes double bookings.
 */
@Repository
public class SlotHoldRepository {

    public record Hold(UUID token, long doctorId, Instant slotStart, Instant expiresAt) {}

    private final JdbcTemplate jdbc;

    public SlotHoldRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Atomically places a hold on (doctor, slot) if:
     *   - no live appointment exists for that slot, and
     *   - nobody holds it, or the existing hold has expired (it is taken over).
     * Returns empty when someone else got there first.
     */
    public Optional<Hold> tryHold(long doctorId, Instant slotStart, int holdMinutes) {
        UUID token = UUID.randomUUID();
        List<Hold> rows = jdbc.query("""
                        INSERT INTO slot_holds (hold_token, doctor_id, slot_start, expires_at)
                        SELECT ?::uuid, ?::bigint, ?::timestamptz, now() + make_interval(mins => ?::int)
                        WHERE NOT EXISTS (
                            SELECT 1 FROM appointments
                            WHERE doctor_id = ?::bigint AND slot_start = ?::timestamptz AND status <> 'CANCELLED'
                        )
                        ON CONFLICT (doctor_id, slot_start) DO UPDATE
                            SET hold_token = EXCLUDED.hold_token,
                                expires_at = EXCLUDED.expires_at,
                                created_at = now()
                            WHERE slot_holds.expires_at < now()
                        RETURNING hold_token, doctor_id, slot_start, expires_at
                        """,
                (rs, i) -> new Hold(
                        rs.getObject("hold_token", UUID.class),
                        rs.getLong("doctor_id"),
                        rs.getTimestamp("slot_start").toInstant(),
                        rs.getTimestamp("expires_at").toInstant()),
                token, doctorId, ts(slotStart), holdMinutes,
                doctorId, ts(slotStart));
        return rows.stream().findFirst();
    }

    /**
     * Consumes a still-valid hold. Must run inside the booking transaction: if the appointment
     * insert fails, the rollback restores the hold.
     */
    public Optional<Hold> consume(UUID token) {
        List<Hold> rows = jdbc.query("""
                        DELETE FROM slot_holds
                        WHERE hold_token = ?::uuid AND expires_at > now()
                        RETURNING hold_token, doctor_id, slot_start, expires_at
                        """,
                (rs, i) -> new Hold(
                        rs.getObject("hold_token", UUID.class),
                        rs.getLong("doctor_id"),
                        rs.getTimestamp("slot_start").toInstant(),
                        rs.getTimestamp("expires_at").toInstant()),
                token);
        return rows.stream().findFirst();
    }

    public void release(UUID token) {
        jdbc.update("DELETE FROM slot_holds WHERE hold_token = ?::uuid", token);
    }

    /** Slot starts currently held (not expired) for a doctor within a time window. */
    public List<Instant> activeHolds(long doctorId, Instant from, Instant to) {
        return jdbc.query("""
                        SELECT slot_start FROM slot_holds
                        WHERE doctor_id = ?::bigint AND slot_start >= ?::timestamptz AND slot_start < ?::timestamptz AND expires_at > now()
                        """,
                (rs, i) -> rs.getTimestamp("slot_start").toInstant(),
                doctorId, ts(from), ts(to));
    }

    /** Bound as timestamptz by the PostgreSQL driver – no time-zone guessing. */
    private static OffsetDateTime ts(Instant i) {
        return OffsetDateTime.ofInstant(i, ZoneOffset.UTC);
    }

    public int purgeExpired() {
        return jdbc.update("DELETE FROM slot_holds WHERE expires_at < now() - interval '1 minute'");
    }
}
