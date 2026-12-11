package com.nabz.web;

import com.nabz.service.AuthService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Auth")
public class AuthController {

    private final AuthService auth;
    private final Mapper map;

    public AuthController(AuthService auth, Mapper map) {
        this.auth = auth;
        this.map = map;
    }

    @PostMapping("/login")
    public Dtos.SessionDto login(@Valid @RequestBody Dtos.LoginRequest req) {
        AuthService.Session s = auth.login(req.email(), req.password());
        return new Dtos.SessionDto(s.token(), map.local(s.expiresAt()), s.name(), s.email());
    }
}
