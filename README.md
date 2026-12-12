# Nabz — your clinic’s pulse

![Java](https://img.shields.io/badge/Java_21-ED8B00?logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-6DB33F?logo=springboot&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_AI-8E75B2?logo=googlegemini&logoColor=white)

**A clinic booking app that patients can use in under a minute, and that never books the same slot twice.**

### 🔗 [Try the live app](https://nabz-two.vercel.app)
Staff view demo login: `staff@nabz.clinic` / `nabz@123` (or tap **Use demo login**)

| Booking on a phone | Staff queue with AI summary |
|---|---|
| <img src="docs/screenshots/phone-slots.png" width="260"> <img src="docs/screenshots/phone-confirmation.png" width="260"> | <img src="docs/screenshots/desktop-queue.png" width="560"> |

---

## The problem

Small clinics still run on phone calls and paper registers. Patients wait without knowing when their turn will come, two people sometimes get the same appointment, and doctors have a few seconds to skim handwritten notes before each patient walks in.

## What Nabz does

### For patients: phone-first, no sign-up
-  **Book in four taps:** choose a doctor, a date, a time, then enter your details
-  **Your slot is held for 5 minutes** while you fill in the form
-  **A ticket with your token number**, plus WhatsApp share and Add to calendar
-  **Live queue position:** *“You’re #3 in line, about 30 min wait”*
-  **Cancel or reschedule** with your booking ID
-  **हिन्दी / English**, and it can be installed on your home screen like an app

### For clinic staff: tablet, desktop or phone
-  **The day’s queue updates live** as patients book, with no refresh button
-  **One-tap status:** Waiting → Checked in → With doctor → Done
-  **An AI summary of every patient’s notes**, with allergies and red flags shown first
-  **Urgent patients rise to the top**, based on a suggested triage level
-  **Walk-ins** slot straight into the next free time
-  **Past visits** for returning patients

---

## What makes it stand out

**Zero double bookings, proven under pressure**
50 people tried to book the same slot at the same moment: exactly 1 succeeded and 49 were told instantly to pick another time. The database enforces the rule, so it holds even under heavy traffic.

**AI that stays honest and safe**
The AI summarises only what the patient wrote. It never diagnoses, it says “Not mentioned” instead of guessing, and every summary is labelled *AI-generated · verify with notes*. It also understands Hinglish (“3 din se bukhar”). If the AI is down, a built-in backup summariser takes over and booking is never slowed down.

**Privacy by design**
Patient names, phone numbers and emails never leave the server. The AI only sees age, gender and the symptoms text.

**Built like a real product**
It works on any screen size, live updates reach staff instantly, times always show in IST, and the demo refreshes itself every day so it’s never empty.

---

## Tech stack

| | |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, installable as an app (PWA) |
| **Backend** | Java 21, Spring Boot 3.5, Spring Security with JWT login for staff |
| **Database** | PostgreSQL 16 with Flyway migrations |
| **AI** | Google Gemini, returning structured summaries |
| **Real-time** | Server-Sent Events for live queue updates |
| **Hosting** | Vercel (frontend), Render (API), Neon (database) |

## How it fits together

```mermaid
flowchart LR
    P[ Patient] --> FE[React app]
    S[ Staff] --> FE
    FE --> API[Spring Boot API]
    API --> DB[(PostgreSQL)]
    API --> AI[Gemini AI]
    API -. live updates .-> S
```

---

## What’s next
- OTP verification before showing past visits
- Separate doctor and reception views
- SMS reminders 2 hours before an appointment
- An insights dashboard showing no-show rates and the busiest hours

---

Built by **Shreya Pathak** · [GitHub](https://github.com/shreyapathak08) · [LinkedIn](https://www.linkedin.com/in/shreyapathak01/) · [Portfolio](https://shreyaahportfolio.netlify.app)
