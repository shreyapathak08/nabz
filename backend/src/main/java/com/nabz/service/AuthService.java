package com.nabz.service;

import com.nabz.config.NabzProperties;
import com.nabz.domain.StaffUser;
import com.nabz.repo.StaffUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

@Service
public class AuthService {

    public record Session(String token, Instant expiresAt, String name, String email) {}

    private final StaffUserRepository staff;
    private final PasswordEncoder encoder;
    private final JwtEncoder jwt;
    private final Clock clock;
    private final int hours;

    public AuthService(StaffUserRepository staff, PasswordEncoder encoder, JwtEncoder jwt, Clock clock,
                       NabzProperties props) {
        this.staff = staff;
        this.encoder = encoder;
        this.jwt = jwt;
        this.clock = clock;
        this.hours = props.jwtHours();
    }

    public Session login(String email, String password) {
        StaffUser user = staff.findByEmailIgnoreCase(email.trim())
                .filter(u -> encoder.matches(password, u.getPasswordHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS",
                        "Email or password is incorrect."));
        Instant now = clock.instant();
        Instant exp = now.plus(Duration.ofHours(hours));
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("nabz")
                .subject(user.getEmail())
                .issuedAt(now)
                .expiresAt(exp)
                .claim("name", user.getName())
                .claim("role", "STAFF")
                .build();
        String token = jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return new Session(token, exp, user.getName(), user.getEmail());
    }
}
