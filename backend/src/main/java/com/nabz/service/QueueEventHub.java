package com.nabz.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Pushes "queue changed" events to every open staff screen over Server-Sent Events.
 * Screens then refetch the queue, so the event itself carries no patient data.
 */
@Component
public class QueueEventHub {

    private static final Logger log = LoggerFactory.getLogger(QueueEventHub.class);
    private static final long TIMEOUT_MS = 30 * 60 * 1000L; // browsers reconnect automatically

    private final CopyOnWriteArrayList<SseEmitter> emitters = new CopyOnWriteArrayList<>();

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(TIMEOUT_MS);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(e -> emitters.remove(emitter));
        send(emitter, "hello", Map.of("at", Instant.now().toString()));
        return emitter;
    }

    /** Fired only after the change has been committed, so screens never refetch stale data. */
    @TransactionalEventListener(fallbackExecution = true)
    public void onQueueChanged(Events.QueueChanged event) {
        broadcast(event);
    }

    public void broadcast(Events.QueueChanged event) {
        Map<String, Object> payload = event.appointmentId() == null
                ? Map.of("reason", event.reason(), "at", Instant.now().toString())
                : Map.of("reason", event.reason(), "appointmentId", event.appointmentId(), "at", Instant.now().toString());
        for (SseEmitter e : emitters) send(e, "queue", payload);
    }

    /** Keeps connections alive through proxies that close idle streams. */
    @Scheduled(fixedRate = 25_000)
    public void heartbeat() {
        for (SseEmitter e : emitters) {
            try {
                e.send(SseEmitter.event().comment("ping"));
            } catch (IOException | IllegalStateException ex) {
                emitters.remove(e);
            }
        }
    }

    public int connections() {
        return emitters.size();
    }

    private void send(SseEmitter emitter, String name, Object data) {
        try {
            emitter.send(SseEmitter.event().name(name).data(data, MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException ex) {
            emitters.remove(emitter);
            log.debug("Dropped SSE client: {}", ex.getMessage());
        }
    }
}
