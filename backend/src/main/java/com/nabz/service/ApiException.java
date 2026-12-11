package com.nabz.service;

import org.springframework.http.HttpStatus;

/** Business error with a stable machine-readable code the frontend can react to. */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    public ApiException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus status() { return status; }
    public String code() { return code; }

    public static ApiException notFound(String what) {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", what + " not found");
    }

    public static ApiException badRequest(String code, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, code, message);
    }

    public static ApiException slotTaken() {
        return new ApiException(HttpStatus.CONFLICT, "SLOT_TAKEN",
                "Sorry, someone just took this slot. Please pick another one.");
    }

    public static ApiException holdExpired() {
        return new ApiException(HttpStatus.GONE, "HOLD_EXPIRED",
                "Your 5-minute hold on this slot ran out. Please pick the slot again.");
    }
}
