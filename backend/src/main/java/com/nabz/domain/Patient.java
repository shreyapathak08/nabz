package com.nabz.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "patients")
public class Patient {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    private String phone;
    private Integer age;
    private String gender;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;

    protected Patient() {}

    public Patient(String name, String phone, Integer age, String gender) {
        this.name = name;
        this.phone = phone;
        this.age = age;
        this.gender = gender;
    }

    /** Returning patients keep one record per phone number; refresh the latest details. */
    public void refresh(String name, Integer age, String gender) {
        this.name = name;
        if (age != null) this.age = age;
        if (gender != null && !gender.isBlank()) this.gender = gender;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getPhone() { return phone; }
    public Integer getAge() { return age; }
    public String getGender() { return gender; }
    public Instant getCreatedAt() { return createdAt; }
}
