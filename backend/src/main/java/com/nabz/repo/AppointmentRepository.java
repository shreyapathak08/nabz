package com.nabz.repo;

import com.nabz.domain.Appointment;
import com.nabz.domain.AppointmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface AppointmentRepository extends JpaRepository<Appointment, Long> {

    Optional<Appointment> findByBookingCode(String bookingCode);

    @Query("""
            select a from Appointment a
            where a.slotStart >= :from and a.slotStart < :to
              and a.status <> com.nabz.domain.AppointmentStatus.CANCELLED
            order by a.slotStart asc, a.doctor.id asc
            """)
    List<Appointment> findDay(@Param("from") Instant from, @Param("to") Instant to);

    @Query("""
            select a from Appointment a
            where a.slotStart >= :from and a.slotStart < :to and a.doctor.id = :doctorId
              and a.status <> com.nabz.domain.AppointmentStatus.CANCELLED
            order by a.slotStart asc
            """)
    List<Appointment> findDayForDoctor(@Param("from") Instant from, @Param("to") Instant to,
                                       @Param("doctorId") Long doctorId);

    @Query("""
            select a.slotStart from Appointment a
            where a.doctor.id = :doctorId and a.slotStart >= :from and a.slotStart < :to
              and a.status <> com.nabz.domain.AppointmentStatus.CANCELLED
            """)
    List<Instant> findTakenSlots(@Param("doctorId") Long doctorId, @Param("from") Instant from,
                                 @Param("to") Instant to);

    /** People ahead of this appointment in the same doctor's queue on the same day. */
    @Query("""
            select count(a) from Appointment a
            where a.doctor.id = :doctorId and a.slotStart >= :dayStart and a.slotStart < :slotStart
              and a.status in :active
            """)
    long countAhead(@Param("doctorId") Long doctorId, @Param("dayStart") Instant dayStart,
                    @Param("slotStart") Instant slotStart,
                    @Param("active") Collection<AppointmentStatus> active);

    @Query("""
            select a from Appointment a
            where a.patient.id = :patientId and a.id <> :excludeId
              and a.status <> com.nabz.domain.AppointmentStatus.CANCELLED
            order by a.slotStart desc
            """)
    List<Appointment> findHistory(@Param("patientId") Long patientId, @Param("excludeId") Long excludeId);

    boolean existsBySlotStartGreaterThanEqualAndSlotStartLessThan(Instant from, Instant to);
}
