# Nabz: developer guide

> The project overview is in the main [README](../README.md). This page covers how Nabz works under the hood, how to run it and how to deploy it.

**A booking app a clinic would actually use.** Patients book a slot from their phone in under a minute, front-desk staff run the day’s queue live, and AI turns each patient’s notes into a summary a doctor can scan in seconds.

> **Live demo:** `https://nabz-two.vercel.app` · **API docs:** `https://nabz-0jpi.onrender.com/docs`
> **Staff demo login:** `staff@nabz.clinic` / `nabz@123` (there’s also a one-tap “Use demo login” button)

| Phone booking | Staff queue with AI summary |
|---|---|
| <img src="screenshots/phone-slots.png" width="260"> <img src="screenshots/phone-confirmation.png" width="260"> | <img src="screenshots/desktop-queue.png" width="560"> |

---

## What it does

### For patients (phone-first, no sign-up)
- **Book in four taps:** doctor → date → time → details. No password, no OTP.
- **5-minute slot hold:** once you tap a time it’s reserved for you while you type, with a visible countdown.
- **Can’t be double-booked:** if two people tap the same slot, one gets it and the other is told instantly to pick another time.
- **Ticket-style confirmation** with token number, a **Share on WhatsApp** button and **Add to calendar**.
- **Live queue position** on the day: *“You’re #3 in line, about 30 min wait”*, refreshed automatically.
- **Cancel or reschedule** using the booking ID and phone number.
- **Returning patients** are recognised by phone number. Details are pre-filled on the same device, and staff see past visits.
- **हिन्दी / English** toggle across the whole patient flow.
- **Installable** (PWA): “Add to Home Screen” for an app-like icon.

### For staff (tablet / desktop / phone)
- **Today’s queue:** every patient with token, time, status, one-line AI summary and triage tag, updated **live** (Server-Sent Events). There’s no refresh button because none is needed.
- **One-tap status flow:** Waiting → Checked in → Call in → Done, plus No-show and undo.
- **Urgent first:** the AI suggests a triage level (Routine / See soon / Urgent). Urgent waiting patients get a red bar, and one tap sorts them to the top.
- **Walk-ins:** fitted into the current slot if it’s free, otherwise the next free one.
- **Patient panel:** AI summary (allergies and red flags first), the patient’s own words, consultation notes (saving them re-summarises), and past visits.
- Filters by doctor and status, counters, and browsing other days.

---

## How double booking is prevented

The brief’s hard requirement. It’s enforced in **two independent layers**, both inside PostgreSQL, so it holds no matter how many server instances run or what order requests arrive in.

**1. Atomic slot holds:** one SQL statement decides who gets the 5-minute hold:

```sql
INSERT INTO slot_holds (hold_token, doctor_id, slot_start, expires_at)
SELECT ?, ?, ?, now() + interval '5 min'
WHERE NOT EXISTS (SELECT 1 FROM appointments
                  WHERE doctor_id = ? AND slot_start = ? AND status <> 'CANCELLED')
ON CONFLICT (doctor_id, slot_start) DO UPDATE          -- someone else's hold exists…
    SET hold_token = EXCLUDED.hold_token, expires_at = EXCLUDED.expires_at
    WHERE slot_holds.expires_at < now()                 -- …take it over only if it expired
RETURNING hold_token;                                   -- no row back = someone else has it
```

There is no "check, then write" gap for a second request to slip through.

**2. The database has the final word:** a partial unique index:

```sql
CREATE UNIQUE INDEX ux_appointments_doctor_slot_live
    ON appointments (doctor_id, slot_start) WHERE status <> 'CANCELLED';
```

Even if a bug or a hand-crafted API call skips the hold step, the second insert is rejected and the API returns `409 SLOT_TAKEN`. Cancelled bookings don’t count, so a freed slot can be booked again.

Confirming a booking *consumes* the hold (`DELETE … WHERE hold_token = ? AND expires_at > now() RETURNING …`) in the same transaction as the insert, so one hold can create at most one booking.

### Proof
| Test | Result |
|---|---|
| 50 people hold the same slot at the same instant | **1 × 201, 49 × 409** |
| 50 confirmations using the same hold at once | **1 booking**, 49 rejected |
| Cancel → rebook the same slot | works |

Run it yourself:

```bash
# Against the live app (or http://localhost:8080). Cleans up after itself.
node scripts/race-test.mjs https://nabz-0jpi.onrender.com

# JUnit + Testcontainers against a real PostgreSQL (needs Docker)
cd backend && mvn test
```

---

## AI summaries: helpful, honest and safe

- **When:** once, in the background, right after a booking or a notes save. It’s stored, so pages never wait on the AI, and a slow or down AI never slows booking.
- **What:** structured JSON enforced by the API’s response schema: one-liner, chief complaint, symptoms, duration, medicines, **allergies**, **red flags**, follow-ups, triage and *why*.
- **Safety rules in the prompt:** summarise only what’s written, never diagnose or advise, write “Not mentioned” rather than guess, and choose the higher triage level when unsure. The UI always labels it *“AI-generated · verify with notes”* and shows the original notes right below.
- **Privacy:** only age, gender and the note text leave the server. Names, phone numbers and emails are stripped first.
- **Hinglish:** “3 din se bukhar aur khansi” is understood and summarised in English.
- **Fallback chain:** Gemini → built-in keyword summariser (works with no API key, also understands common Hinglish) → *“Summary unavailable — read the original notes”* with a retry button.

---

## Architecture

```mermaid
flowchart LR
    P[Patient phone] -->|REST| FE
    S[Staff tablet / PC] -->|REST + SSE| FE
    FE[React app<br/>Vercel] -->|HTTPS| API[Spring Boot API<br/>Render]
    API -->|JDBC| DB[(PostgreSQL<br/>Neon)]
    API -->|after commit, async| AI[Gemini API]
    API -. queue changed .-> S
```

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 19 + Vite + TypeScript, Tailwind CSS v4 | Fast, typed, phone-first styling |
| Data fetching | TanStack Query | Caching, background refresh, loading states |
| i18n | react-i18next | Hindi / English patient flow |
| PWA | vite-plugin-pwa | Add to Home Screen; API calls are never cached |
| Backend | Java 21, Spring Boot 3.5 (Web, Data JPA, Validation, Security) | |
| Auth | Spring Security resource server, HS256 JWT | Staff only; patients never log in |
| Live updates | Server-Sent Events | One-way “queue changed” pushes; simpler than WebSockets |
| Database | PostgreSQL 16 + Flyway migrations | Constraints do the hard work |
| AI | Gemini (`responseSchema` structured output) | Configurable model via `GEMINI_MODEL` |
| API docs | springdoc / Swagger UI at `/docs` | |

**Design choices worth noting**
- **Slots are computed, not stored:** they’re derived from each doctor’s working hours, slot length and break, so changing hours needs no data migration. Token number = the slot’s position in the doctor’s day, which is stable and never races.
- **All times are stored in UTC and shown in IST**, whatever timezone the device or server is in.
- **SSE events carry no patient data:** they only say “something changed” and the screen refetches with its JWT. If the stream drops, the UI falls back to polling and shows *Reconnecting*.
- **Demo data:** three doctors and a realistic queue for *today* (some seen, one in the room, an urgent chest-pain patient waiting). It’s re-seeded daily at 00:05 IST so the demo is never empty. Switch it off with `SEED_DEMO=false`.

### Project layout
```
backend/   Spring Boot API  (domain · repo · service · ai · web · config)
frontend/  React app        (pages/patient · pages/staff · components · lib)
scripts/   race-test.mjs    (double-booking proof against any running API)
docs/      screenshots
```

---

## Run locally

**Requirements:** Java 21, Maven 3.9+, Node 20+, and Docker (or a local PostgreSQL).

```bash
# 1. Database + API
docker compose up --build               # Postgres on 5432, API on http://localhost:8080
#    …or run Postgres yourself and start the API from IntelliJ / `cd backend && mvn spring-boot:run`

# 2. Frontend
cd frontend
cp .env.example .env                    # VITE_API_URL=http://localhost:8080
npm install
npm run dev                             # http://localhost:5173
```

Optional: put a free Google AI Studio key in `GEMINI_API_KEY` for AI summaries. Without one, the keyword summariser is used and everything else works the same.

---

## Deploy (free tier, about 20 minutes)

1. **Database: [Neon](https://neon.tech).** Create a project and copy the host, user and password. The JDBC URL looks like `jdbc:postgresql://<host>/<db>?sslmode=require`.
2. **API: [Render](https://render.com).** New → Blueprint → pick this repo (uses `render.yaml`), or New → Web Service → Docker with root directory `backend`. Set `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `ALLOWED_ORIGINS` (your Vercel URL), `JWT_SECRET` and optionally `GEMINI_API_KEY`. Flyway creates the tables on first start.
3. **Frontend: [Vercel](https://vercel.com).** Import the repo with root directory `frontend` and set `VITE_API_URL` to your Render URL. `vercel.json` handles client-side routes.
4. **No cold starts:** Render’s free tier sleeps after 15 minutes idle. Add a free [UptimeRobot](https://uptimerobot.com) monitor hitting `https://<your-api>/actuator/health` every 5 minutes.
5. Run `node scripts/race-test.mjs https://<your-api>` and paste the output into your submission.

---

## API at a glance

| Method | Path | |
|---|---|---|
| GET | `/api/public/doctors` | Doctors with next free slot |
| GET | `/api/public/doctors/{id}/slots?date=` | Slots: AVAILABLE / BOOKED / HELD / PAST |
| POST | `/api/public/holds` | Hold a slot for 5 min (`409` if taken) |
| POST | `/api/public/bookings` | Confirm with details (`410` hold expired, `409` taken) |
| GET | `/api/public/bookings/{code}?phone=` | Booking + live queue position |
| POST | `/api/public/bookings/{code}/cancel` · `/reschedule` | |
| POST | `/api/auth/login` | Staff JWT |
| GET | `/api/staff/queue?date=&doctorId=` | Day’s queue + counters |
| PATCH | `/api/staff/appointments/{id}/status` | Status transitions (validated) |
| PUT | `/api/staff/appointments/{id}/notes` | Save notes → re-summarise |
| POST | `/api/staff/walk-ins` | Next free slot today |
| GET | `/api/staff/stream` | SSE: `queue` events |

Full interactive docs: `/docs`.

---

## Trade-offs and what’s next

- **Phone + booking ID instead of OTP:** this keeps booking friction near zero for the demo. In production I’d add OTP (e.g. MSG91) before showing past visits or allowing cancellation.
- **One staff role:** the brief asks for staff to see the queue. Next would be separate doctor and reception views, where doctors see only their own patients.
- **No SMS reminders yet:** WhatsApp share covers it for now. Next is a scheduled job sending reminders 2 hours before.
- **Not built (deliberately):** payments, video consults, a full EHR. They don’t change what a clinic needs on day one.
- **Next:** doctor leave days, automatic no-show after 15 minutes, an insights dashboard (no-show rate, busiest hours) and voice-note input.
