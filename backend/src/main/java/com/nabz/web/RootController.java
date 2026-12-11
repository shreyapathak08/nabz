package com.nabz.web;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@OpenAPIDefinition(info = @Info(title = "Nabz API", version = "1.0",
        description = "Clinic booking with no double bookings, a live staff queue and AI note summaries."))
@SecurityScheme(name = "bearer", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
public class RootController {

    @GetMapping("/")
    public Map<String, String> root() {
        return Map.of("name", "Nabz API", "docs", "/docs", "health", "/actuator/health");
    }
}
