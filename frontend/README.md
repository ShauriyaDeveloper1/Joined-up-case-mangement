# OneStory — Frontend

React + Vite + Tailwind CSS client for the OneStory joined-up case management backend.

## Quick start

```powershell
# 1. Backend (from ../backend)
cd ..\backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env          # then set DATABASE_URL=sqlite:///./onestory_dev.db for local dev
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe seed.py             # demo users + departments
.\.venv\Scripts\python.exe seed_demo_case.py   # two rich demo cases (optional but recommended)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# 2. Frontend (from ../frontend)
npm install
copy .env.example .env         # VITE_API_BASE_URL=http://localhost:8000
npm run dev
```

Open **http://localhost:5173**.

## Demo accounts

Password for all: `DemoPass123!`

| Role | Email | What you'll see |
| :--- | :--- | :--- |
| Student | `maya.student@onestory.edu` | Two cases: one fully journeyed, one summary awaiting approval |
| Case Owner | `olivia.owner@onestory.edu` | Everything: assign, handoff, swarm, crisis review |
| Referrer | `rita.referrer@onestory.edu` | Referral flow, can open cases on a student's behalf |
| Counselling | `coun.lead@onestory.edu` | Consent-gated view of one case |
| Financial Aid | `finaid.lead@onestory.edu` | Consent-gated view of one case |
| Accommodation | `housing.lead@onestory.edu` | Consent-gated view of one case |

## Routes

| Path | Screen |
| :--- | :--- |
| `/login`, `/register` | Auth (public) |
| `/` | Dashboard — stats, recent cases, notifications, case journey |
| `/cases` | Case queue with search, status/priority filters, create modal |
| `/cases/:caseId` | Case detail with 8 tabs (below) |
| `/notifications` | Notification inbox, mark read |
| `/departments` | Department directory, availability, booking |

### Case detail tabs

`Overview` · `Timeline` · `Story & Summary` · `Consent & Access` · `Handoffs` · `Swarm` · `Progress` · `Crisis Flags`

Everything the backend exposes is reachable from the UI: case CRUD, assignment,
closure, check-ins, team routing, video/text story upload, transcription,
summary generation and student approval, department-scoped consent with live
permission toggles, the access audit log, warm handoffs with slot confirmation
and accept/reject, swarm members/tasks/activities/closure, the 9-stage progress
tracker, crisis flag review, notifications and appointment booking.

## Structure

```
src/
├── api/
│   ├── client.js          fetch wrapper: base URL, bearer token, error shaping, 401 handling
│   └── endpoints.js       one function per backend endpoint
├── context/
│   ├── AuthContext.jsx    session, login/register/logout, role helpers
│   └── ToastContext.jsx   transient notifications
├── hooks/useAsync.js      { data, error, loading, notFound, reload } loader hook
├── components/
│   ├── AppShell.jsx       sidebar + topbar + mobile nav
│   └── ui.jsx             Card, Badge, Modal, Tabs, Field, Toggle, EmptyState, …
├── lib/format.js          dates, relative time, deadline countdown
└── pages/
    ├── Login.jsx  Register.jsx  Dashboard.jsx  Cases.jsx
    ├── Notifications.jsx  Departments.jsx  CaseDetail.jsx  NotFound.jsx
    └── case/              OverviewTab, TimelineTab, StoryTab, ConsentTab,
                           HandoffTab, SwarmTab, ProgressTab, CrisisTab
```

## Configuration

`.env`:

```
VITE_API_BASE_URL=http://localhost:8000
```

## Production build

```powershell
npm run build     # outputs to dist/
npm run preview   # serves the built bundle locally
```

Serve `dist/` from any static host and point `VITE_API_BASE_URL` at the deployed
backend. The backend enables CORS for all origins by default.

## Notes

- Tokens are stored in `localStorage` (`onestory_token`); a 401 response clears
  the session and redirects to `/login`.
- "Not created yet" resources (transcript, summary, swarm) are detected by HTTP
  404 and rendered as empty states with a call to action instead of an error.
- Students never see internal staff notes or other students' records — the UI
  reflects the same rules the API enforces. 