package com.nabz;

import com.nabz.domain.Doctor;
import com.nabz.repo.AppointmentRepository;
import com.nabz.repo.DoctorRepository;
import com.nabz.service.ApiException;
import com.nabz.service.BookingService;
import com.nabz.service.SlotService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.context.TestPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalTime;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Proves the brief's key requirement against a real PostgreSQL: two people can't book the same slot.
 * Requires Docker (Testcontainers). Run with:  mvn test
 */
@SpringBootTest
@Testcontainers
@TestPropertySource(properties = {"nabz.demo.seed=false"})
class BookingConcurrencyTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired DoctorRepository doctors;
    @Autowired AppointmentRepository appointments;
    @Autowired SlotService slots;
    @Autowired BookingService booking;

    private static final int PEOPLE = 50;

    @Test
    void fiftyPeopleHoldingTheSameSlot_onlyOneGetsIt() throws Exception {
        SlotService.Slot slot = freshDoctorSlot();
        long doctorId = doctorIdFor(slot);

        AtomicInteger won = new AtomicInteger(), taken = new AtomicInteger();
        runTogether(PEOPLE, i -> {
            try {
                booking.hold(doctorId, slot.start(), null);
                won.incrementAndGet();
            } catch (ApiException e) {
                if ("SLOT_TAKEN".equals(e.code())) taken.incrementAndGet();
            }
        });

        assertThat(won.get()).isEqualTo(1);
        assertThat(taken.get()).isEqualTo(PEOPLE - 1);
    }

    @Test
    void sameHoldConfirmedFiftyTimes_createsExactlyOneBooking() throws Exception {
        SlotService.Slot slot = freshDoctorSlot();
        long doctorId = doctorIdFor(slot);
        UUID token = booking.hold(doctorId, slot.start(), null).token();

        AtomicInteger booked = new AtomicInteger();
        runTogether(PEOPLE, i -> {
            try {
                booking.confirm(token, new BookingService.PatientDetails(
                        "Patient " + i, String.format("98%08d", i), 30, "Female", "Fever for two days"));
                booked.incrementAndGet();
            } catch (ApiException ignored) {
                // HOLD_EXPIRED (already consumed) or SLOT_TAKEN – both mean "you lost"
            }
        });

        assertThat(booked.get()).isEqualTo(1);
        assertThat(appointments.findTakenSlots(doctorId, slot.start(), slot.end())).hasSize(1);
    }

    @Test
    void cancelledSlotCanBeBookedAgain() {
        SlotService.Slot slot = freshDoctorSlot();
        long doctorId = doctorIdFor(slot);
        var first = booking.confirm(booking.hold(doctorId, slot.start(), null).token(),
                new BookingService.PatientDetails("A", "9811111111", 40, "Male", "Back pain"));
        booking.cancel(first.getBookingCode(), "9811111111");

        var second = booking.confirm(booking.hold(doctorId, slot.start(), null).token(),
                new BookingService.PatientDetails("B", "9822222222", 35, "Female", "Headache"));
        assertThat(second.getSlotStart()).isEqualTo(slot.start());
    }

    // ------------------------------------------------------------------ helpers

    private final Map<SlotService.Slot, Long> slotDoctor = new HashMap<>();

    /** A new doctor per test so tests never share slots. */
    private SlotService.Slot freshDoctorSlot() {
        Doctor d = doctors.save(new Doctor("Dr. Test " + UUID.randomUUID(), "GP", 500, 15,
                LocalTime.of(0, 0), LocalTime.of(23, 45), null, null, "1,2,3,4,5,6,7"));
        SlotService.Slot slot = slots.nextAvailable(d).orElseThrow();
        slotDoctor.put(slot, d.getId());
        return slot;
    }

    private long doctorIdFor(SlotService.Slot slot) {
        return slotDoctor.get(slot);
    }

    private static void runTogether(int n, java.util.function.IntConsumer task) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(n);
        CountDownLatch ready = new CountDownLatch(n), go = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            final int idx = i;
            futures.add(pool.submit(() -> {
                ready.countDown();
                go.await();
                task.accept(idx);
                return null;
            }));
        }
        ready.await();
        go.countDown(); // release all threads at the same instant
        for (Future<?> f : futures) f.get(30, TimeUnit.SECONDS);
        pool.shutdown();
    }
}
