# RoomSync – Classroom & Laboratory Booking System (MongoDB Atlas Backend)

Node.js, Express, and Mongoose backend configured to connect to an **existing MongoDB Atlas cluster** (`Project 0` -> existing cluster) using the `roomsync` database.

## 1. Existing MongoDB Atlas Setup

This project connects directly to your existing MongoDB Atlas cluster (no new Atlas project or cluster is created).

- **Database Provider:** MongoDB Atlas (existing cluster in `Project 0`)
- **ODM:** Mongoose (`^8.9.5`)
- **Database Name:** `roomsync`

## 2. Environment Variables

Configure `backend/.env` (never commit `.env` to git; a template is provided in `backend/.env.example`):

```env
MONGODB_URI=mongodb+srv://<username>:<password>@<existing-cluster-host>/
DB_NAME=roomsync
PORT=5000
JWT_SECRET=replace_with_a_strong_random_secret
SMTP_EMAIL=your_sender_email@gmail.com
SMTP_APP_PASSWORD=your_16_character_gmail_app_password
FACULTY_EMAIL_1=niyasnadaf@gmail.com
FACULTY_EMAIL_2=satvikpc217@gmail.com
```

RoomSync automatically approves conflict-free faculty bookings and saves booking conflicts, invalid requests, or scheduling restrictions as `REJECTED` with a reason. Email is sent after the booking decision commits. When SMTP is not configured, the booking still completes and its email status is recorded as `NOT_CONFIGURED`; email delivery starts for new requests after SMTP is configured. A `PENDING` notification left by a process shutdown is retried on backend startup.

To enable Gmail delivery, turn on 2-Step Verification for the sender Google account, create an App Password in Google Account security settings, and place it in `SMTP_APP_PASSWORD`. Do not use the Gmail account password. To repair or create only the two faculty login records, run `cd backend && node scripts/syncTargetFacultyAccounts.js`. Both initial passwords are `RoomSync@Demo123`; change them before using the accounts beyond local testing.

Booking outcome summaries go to both configured faculty recipients, and a separate decision email goes to the booking owner. When an HOD explicitly overrides a faculty booking, RoomSync emails the affected faculty member with the HOD name, new booking ID, room, time, and reason; the HOD also receives a booking confirmation. Booking and override email delivery states are stored with their booking records. Email failure does not roll back the database decision.

To try both accounts, run `cd backend && node scripts/syncTargetFacultyAccounts.js`, then sign in as `niyasnadaf@gmail.com` or `satvikpc217@gmail.com` using the demo password. Submit an available classroom or lab slot to see `APPROVED`; submit the same overlapping slot from the other account to see `REJECTED` with its conflict reason. The integration test `cd backend && npm run test:bookings` covers conflict rejection, invalid-date rejection, and concurrent overlapping submissions against the configured MongoDB database.

Security rules enforced:
- `backend/.env` is listed in `.gitignore`.
- Database credentials are never hardcoded or exposed in frontend code.
- `backend/config/db.js` redacts credentials from any log or error output.

## 3. Connection & Full-Stack Run Instructions

1. Install backend and frontend dependencies:
   ```bash
   cd backend
   npm install
   cd ../frontend
   npm install
   npm run build
   ```
2. Update `backend/.env` with your actual `MONGODB_URI` copied from your existing MongoDB Atlas cluster.
3. Seed the database (idempotent):
   ```bash
   cd ../backend
   npm run seed
   ```
4. Start the full-stack server (Express serves the built frontend from `frontend/dist` + `/api/*` routes on port `5000`):
   ```bash
   npm start
   ```
   Expected startup output:
   ```text
   MongoDB Atlas connected successfully.
   Database: roomsync
   Backend running on port 5000.
   ```
5. *(Optional Development Mode)* Run Vite dev server with `/api` proxy on port `5173` while backend runs on `5000`:
   ```bash
   cd frontend
   npm run dev
   ```

## 3A. Frontend Features (`frontend/`)

- **Role-Based Sign-In (`LoginView`)**: Authenticates via `POST /api/auth/login` with quick-fill demo accounts for HOD (`hod.cse@roomsync.demo`), Faculty (`arvind.deshmukh@roomsync.demo`), and Student (`student001.cse5a@roomsync.demo`). No database credentials exist in frontend code.
- **Dynamic Availability & Booking (`AvailabilityFinder`)**: Live slot filtering across all 10 classrooms (`ROOM-101`–`ROOM-103` initially free; `ROOM-104` timetable-locked; `ROOM-105`–`ROOM-110` config-locked/maintenance) and 5 laboratories (`LAB-201`–`LAB-205`).
- **HOD Priority Override Modal**: Displays existing faculty & booking details, enforces explicit confirmation, executes the transactional HOD override, preserves both records, and triggers faculty notifications.
- **Bookings & Audit History (`BookingsView`)**, **Weekly Timetable (`TimetableView`)**, **Academic Directory (`DirectoryView`)**, and **Notifications (`NotificationsView`)**.

## 4. Database Collections (`roomsync`)

All 12 collections are initialized via Mongoose schemas and indexes without dropping existing data:

1. `users` – Authenticated accounts (`ADMIN`, `HOD`, `FACULTY`, `STUDENT`), unique index on `email`.
2. `students` – 50 CSE 5th Semester Division A demo students, unique index on `usn`.
3. `faculty` – 10 CSE faculty members (including HOD `FAC001`), unique index on `facultyId` and `email`.
4. `classrooms` – 10 classrooms (`ROOM-101` to `ROOM-110`), unique index on `roomCode` and `roomNumber`.
5. `laboratories` – 5 laboratories (`LAB-201` to `LAB-205`), unique index on `labCode` and `labNumber`.
6. `divisions` – 1 division (`CSE-5A`, Department: `CSE`, `5th Semester`).
7. `subjects` – 8 CSE 5th Semester subjects (`21CS51`–`21CS58`).
8. `timetables` – Weekly timetable for `CSE-5A`, indexed on `divisionId` and resource/day/interval.
9. `bookings` – Classroom & lab reservations, indexed on `resourceId`, `bookingDate`, `status`, time intervals, plus a partial unique index preventing duplicate active bookings (`APPROVED`/`PENDING`).
10. `notifications` – Booking confirmations and HOD override alerts.
11. `overridehistories` – Audit trail linking overridden faculty bookings and new HOD bookings.
12. `systemlogs` – Structured system activity and override logs.

## 5. Single Division Dataset & Initially Free Classrooms

- **Department:** `CSE` | **Semester:** `5th Semester` | **Division:** `CSE-5A`
- **Initially Free Classrooms (3):** `ROOM-101`, `ROOM-102`, `ROOM-103` (`ACTIVE`, bookable, not scheduled in timetable).
- **Occupied / Unavailable Classrooms (7):**
  - `ROOM-104`: Occupied by official `CSE-5A` weekly timetable classes (`timetables`).
  - `ROOM-105`, `ROOM-106`: Occupied by parallel semester timetable configuration (`OCCUPIED_BY_CONFIG`).
  - `ROOM-107`: `RESERVED` for departmental assessments.
  - `ROOM-108`, `ROOM-109`: `MAINTENANCE`.
  - `ROOM-110`: `UNAVAILABLE`.

## 6. Seeding Instructions

Run the idempotent seed script (uses upserts on stable identifiers; never drops the database or deletes booking history):

```bash
cd backend
npm run seed
```

Demo login password for seeded accounts: `RoomSync@Demo123` (e.g. `hod.cse@roomsync.demo`, `arvind.deshmukh@roomsync.demo`).

## 7. API Endpoints Summary

- `GET /api/health` – Verify server and MongoDB Atlas connection status.
- `POST /api/auth/login` – Authenticate and obtain JWT token.
- `GET /api/resources/classrooms` | `GET /api/resources/laboratories`
- `GET /api/resources/availability?resourceType=CLASSROOM&bookingDate=YYYY-MM-DD&startTime=10:00&endTime=11:00` – Dynamic availability check (displays existing faculty booking & override eligibility to HOD).
- `GET /api/bookings` | `POST /api/bookings` – List or create classroom/lab bookings with atomic overlap prevention.
- `POST /api/bookings/:id/override` – HOD priority override (requires `confirmOverride: true`, runs inside a MongoDB transaction, marks faculty booking `OVERRIDDEN`, creates HOD booking `APPROVED`, notifies faculty, and logs audit history).
- `GET /api/academic/overview` | `GET /api/academic/students` | `GET /api/academic/faculty` | `GET /api/academic/timetable`

## 8. Database Test Cases & Actual Results

Executed against the existing MongoDB Atlas cluster (`cluster0.pjg3q7l.mongodb.net`, database `roomsync`) via `npm run test:db` inside `backend/`:

| Test ID | Description | Status | Observed Result |
| :--- | :--- | :--- | :--- |
| DB-01 | Connect to the existing MongoDB Atlas cluster | **PASS** | Connected and pinged Atlas cluster (`MongoDB Atlas connected successfully.`) |
| DB-02 | Verify `roomsync` database access | **PASS** | Verified database `roomsync` with all 12 collections (`users`, `students`, `faculty`, `classrooms`, `laboratories`, `divisions`, `subjects`, `timetables`, `bookings`, `notifications`, `overridehistories`, `systemlogs`) |
| DB-03 | Create and retrieve student records | **PASS** | Created & retrieved USN `1CR24CST1036` |
| DB-04 | Create and retrieve faculty records | **PASS** | Created & retrieved Faculty ID `FACT1036` |
| DB-05 | Verify exactly three initially free classrooms | **PASS** | Free classrooms (`2026-12-28 10:00-11:00`): `ROOM-101`, `ROOM-102`, `ROOM-103` (3 of 10) |
| DB-06 | Verify classroom booking persistence | **PASS** | Persisted classroom booking for `ROOM-101` (`APPROVED`) |
| DB-07 | Verify laboratory booking persistence | **PASS** | Persisted laboratory booking for `LAB-203` (`APPROVED`) |
| DB-08 | Verify HOD override transaction | **PASS** | Overrode faculty booking (`OVERRIDDEN`) -> created HOD booking (`APPROVED`) with `Notification`, `OverrideHistory`, and timetable/HOD-lock protection |
| DB-09 | Verify booking conflict prevention | **PASS** | Rejected exact and partial overlapping bookings with `409 Conflict` |
| DB-10 | Verify duplicate seed prevention | **PASS** | Re-seeding produced 0 duplicates (`50` students, `10` faculty, `10` classrooms, `3` initially free, `5` labs, `1` division, `8` subjects, `37` timetable slots) and preserved booking history |
