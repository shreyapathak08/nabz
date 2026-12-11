package com.nabz.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;

@ConfigurationProperties(prefix = "nabz")
public record NabzProperties(
        String zone,
        int holdMinutes,
        String allowedOrigins,
        String jwtSecret,
        int jwtHours,
        Clinic clinic,
        Gemini gemini,
        Demo demo
) {
    public record Clinic(String name, String address, String phone, String hours) {}

    public record Gemini(String apiKey, String model, int timeoutSeconds) {
        public boolean enabled() {
            return apiKey != null && !apiKey.isBlank();
        }
    }

    public record Demo(boolean seed, String staffEmail, String staffPassword) {}

    public ZoneId zoneId() {
        return ZoneId.of(zone);
    }

    public List<String> originList() {
        return Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }
}
