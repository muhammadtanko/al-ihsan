# Al-Ihsan Integrated Health Services

A health-insurance / TPA platform for Al-Ihsan: a public website where people enroll
online, and a staff **TPA Operations Console** for code requests, claims, enrollees,
facilities, payments and access control. Everything is TypeScript.

```
.
├── frontend/   # React 19 + Vite + Tailwind v4 + TanStack Query
└── backend/    # Express 5 + Prisma 6 + PostgreSQL — REST API (see backend/README.md)
```

## What it does

- **Enroll Now** (`/enrollment`) — public seven-step enrollment: personal details,
  contact, next of kin, plan, facility, review and (simulated) payment. Plans and
  facilities come from the API; submissions are stored and show up for staff.
- **Operations Console** (`/console`) — staff sign in on the website's **Login** page (`/login`) with email and password. Each
  person has a set of pages (their role's defaults, adjustable per person by an
  administrator in *Access Control*), and the API enforces it on every request.
  - Code requests → medical-officer review queue → approval with a generated code.
  - Claims submitted by facilities (itemised from the KADCHMA price list, with an
    uploaded supporting document) → review, edit/cancel lines → approve → pay.
  - Enrollees (website + KADCHMA), facilities, transactions, notifications, HR / staff,
    investigation prices, and a management dashboard.

## Run with Docker

```bash
docker compose up --build
# frontend  → http://localhost:8080
# backend   → http://localhost:4000/api/v1
# postgres  → localhost:5432
```

The backend container applies migrations on start. Load the demo data once, from your
machine, against the compose database (this wipes the tables it seeds):

```bash
cd backend && npm install && npm run db:seed
```

Copy [`.env.example`](.env.example) to `.env` to override `JWT_KEY`, `CORS_ORIGINS`,
`VITE_API_URL` or `VITE_SHOW_DEMO_ACCOUNTS`. The `VITE_*` values are baked into the
frontend at build time, so rebuild the `frontend` image after changing them.

## Run without Docker

```bash
# 1. Database + API
docker compose up -d postgres
cd backend
npm install
cp .env.example .env
npx prisma migrate deploy
npm run db:seed
npm run dev                       # http://localhost:4000

# 2. Frontend (second terminal)
cd frontend
npm install
cp .env.example .env              # optional; defaults to http://localhost:4000/api/v1
npm run dev                       # http://localhost:5173
```

### Demo console accounts

All seeded accounts use the password `Console123!` (the backend's `SEED_PASSWORD`).

| Role | Email |
| --- | --- |
| Administrator | `k.suleiman@alihsan.example` |
| Medical officer | `m.hassan@alihsan.example` |
| Desk officer | `s.bello@alihsan.example` |
| HR staff | `f.adamu@alihsan.example` (no pages until an administrator grants some) |
| Facility | `portal@alihsan.example` (Ummah Mamuda Memorial Hospital) |

The Login page lists them for one-click login in development, and in any build made
with `VITE_SHOW_DEMO_ACCOUNTS=true`.

## Tests

```bash
cd backend
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/al_ihsan_test?schema=public" npm test
```

See [`backend/README.md`](backend/README.md) for the API reference.
