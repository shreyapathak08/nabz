-- Nabz schema
-- All timestamps are stored as timestamptz (UTC). The clinic's local zone (Asia/Kolkata)
-- is applied in the application layer.

CREATE TABLE doctors (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(120) NOT NULL,
    speciality      VARCHAR(120) NOT NULL,
    fee_inr         INTEGER      NOT NULL DEFAULT 0,
    slot_minutes    INTEGER      NOT NULL DEFAULT 15 CHECK (slot_minutes BETWEEN 5 AND 120),
    day_start       TIME         NOT NULL,
    day_end         TIME         NOT NULL,
    break_start     TIME,
    break_end       TIME,
    -- ISO weekdays the doctor works: 1 = Monday ... 7 = Sunday, comma separated
    work_days       VARCHAR(20)  NOT NULL DEFAULT '1,2,3,4,5,6',
    active          BOOLEAN      NOT NULL DEFAULT TRUE,
    CHECK (day_end > day_start)
);

CREATE TABLE patients (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(120) NOT NULL,
    phone       VARCHAR(15)  NOT NULL UNIQUE,
    age         INTEGER      CHECK (age BETWEEN 0 AND 120),
    gender      VARCHAR(10),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE appointments (
    id                  BIGSERIAL PRIMARY KEY,
    booking_code        VARCHAR(12)  NOT NULL UNIQUE,
    doctor_id           BIGINT       NOT NULL REFERENCES doctors(id),
    patient_id          BIGINT       NOT NULL REFERENCES patients(id),
    slot_start          TIMESTAMPTZ  NOT NULL,
    slot_end            TIMESTAMPTZ  NOT NULL,
    token_no            INTEGER      NOT NULL,
    status              VARCHAR(20)  NOT NULL DEFAULT 'BOOKED'
                        CHECK (status IN ('BOOKED','CHECKED_IN','IN_CONSULTATION','DONE','NO_SHOW','CANCELLED')),
    walk_in             BOOLEAN      NOT NULL DEFAULT FALSE,
    reason              TEXT         NOT NULL,
    consultation_notes  TEXT,
    ai_summary          TEXT,          -- JSON document produced by the summariser
    summary_status      VARCHAR(12)  NOT NULL DEFAULT 'PENDING'
                        CHECK (summary_status IN ('PENDING','AI','BASIC','FAILED')),
    triage              VARCHAR(10)
                        CHECK (triage IS NULL OR triage IN ('ROUTINE','SOON','URGENT')),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- THE double-booking guarantee.
-- A doctor can have at most one live (non-cancelled) appointment per slot start.
-- Whatever happens in application code, the database rejects the second insert.
CREATE UNIQUE INDEX ux_appointments_doctor_slot_live
    ON appointments (doctor_id, slot_start)
    WHERE status <> 'CANCELLED';

CREATE INDEX ix_appointments_slot_start ON appointments (slot_start);
CREATE INDEX ix_appointments_patient    ON appointments (patient_id);

-- Short-lived holds while a patient fills in their details (5 minutes by default).
-- One hold per doctor+slot; an expired hold can be taken over atomically (see SlotHoldRepository).
CREATE TABLE slot_holds (
    id          BIGSERIAL PRIMARY KEY,
    hold_token  UUID         NOT NULL UNIQUE,
    doctor_id   BIGINT       NOT NULL REFERENCES doctors(id),
    slot_start  TIMESTAMPTZ  NOT NULL,
    expires_at  TIMESTAMPTZ  NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ux_slot_holds_doctor_slot UNIQUE (doctor_id, slot_start)
);

CREATE TABLE staff_users (
    id             BIGSERIAL PRIMARY KEY,
    email          VARCHAR(160) NOT NULL UNIQUE,
    name           VARCHAR(120) NOT NULL,
    password_hash  VARCHAR(100) NOT NULL
);
