package com.nabz.web;

import com.nabz.service.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.ErrorResponse;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.context.request.async.AsyncRequestTimeoutException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.List;

/** Every error leaves the API as { code, message, details } so the UI can show friendly text. */
@RestControllerAdvice
public class ApiErrors {

    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Dtos.ErrorDto> api(ApiException e) {
        return ResponseEntity.status(e.status()).body(new Dtos.ErrorDto(e.code(), e.getMessage(), List.of()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Dtos.ErrorDto> validation(MethodArgumentNotValidException e) {
        List<String> details = e.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getField() + ": " + f.getDefaultMessage())
                .toList();
        return ResponseEntity.badRequest()
                .body(new Dtos.ErrorDto("VALIDATION", "Please check the highlighted fields.", details));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class})
    public ResponseEntity<Dtos.ErrorDto> badInput(Exception e) {
        return ResponseEntity.badRequest()
                .body(new Dtos.ErrorDto("BAD_REQUEST", "The request was not in the expected format.", List.of()));
    }

    /** Last line of defence: the unique index fired somewhere we didn't expect. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Dtos.ErrorDto> conflict(DataIntegrityViolationException e) {
        ApiException taken = ApiException.slotTaken();
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new Dtos.ErrorDto(taken.code(), taken.getMessage(), List.of()));
    }

    /** A staff screen closed its live connection – nothing to send back. */
    @ExceptionHandler({AsyncRequestTimeoutException.class, AsyncRequestNotUsableException.class})
    public void streamClosed() {
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Dtos.ErrorDto> unexpected(Exception e) {
        if (e instanceof ErrorResponse er) { // 404 unknown path, 405 wrong method, etc.
            HttpStatusCode status = er.getStatusCode();
            return ResponseEntity.status(status)
                    .body(new Dtos.ErrorDto(status.is4xxClientError() ? "NOT_FOUND" : "ERROR",
                            status.value() == 404 ? "Not found." : "Request could not be handled.", List.of()));
        }
        log.error("Unhandled error", e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new Dtos.ErrorDto("SERVER_ERROR", "Something went wrong on our side. Please try again.", List.of()));
    }
}
