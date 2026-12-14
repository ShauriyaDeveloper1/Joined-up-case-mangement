# OneStory – Joined-Up Case Management Platform (Backend)

> *"Tell it once. Get handed off warmly. Get a team around you."*

OneStory is a consent-based university student-support case-management backend built with **FastAPI**, **SQLAlchemy 2.0**, **Alembic**, **Pydantic**, **PyJWT**, **bcrypt**, and **APScheduler**.

---

## 1. Architecture Overview

```
CLIENT APPLICATIONS (Frontend / Mobile)
               |
               v
       FASTAPI REST API (app/api/routes/)
               |
               v
  AUTHENTICATION & RBAC (app/core/security.py, permissions.py)
               |
               v
       BUSINESS SERVICES (app/services/)
  -----------------------------------------------------
  | CaseService | ConsentService | HandoffService     |
  | SwarmService| StoryService   | SummaryService     |
  | ProgressSvc | NotificationSvc| CrisisService      |
  -----------------------------------------------------
               |
               v
    INTEGRATION ADAPTERS (app/integrations/)
  (Transcription, LLM Summarization, Calendar, Notifications)
               |
               v
     DATA ACCESS LAYER (SQLAlchemy 2.0 + Alembic)
               |
               v
      DATABASE (PostgreSQL / SQLite for local dev)
```

### Background Scheduler Choice
**APScheduler (`BackgroundScheduler`)** is used for the 48-hour handoff escalation job and swarm task deadline reminders (`app/tasks/scheduler.py`).
- **Why APScheduler?** It requires zero external broker infrastructure (no Redis/Celery worker required for development or single-instance deployment) while running reliable interval checks against the database. The escalation logic (`handoff_service.escalate_overdue_handoffs`) is isolated in the service layer so it can be moved to Celery Beat or a cloud cron without refactoring business logic.

---

## 2. Database Schema & Entity Relationships

- **`users`** -> 1:1 with **`students`** or **`staff`**; `staff` -> N:1 with **`departments`**; `departments` -> 1:N with **`support_teams`**.
- **`cases`** -> N:1 with `users` (`student_id`, `primary_owner_id`, `created_by_id`); 1:N with **`case_owners`** (ownership history), **`case_assignments`**, **`case_timeline`** (with `is_internal` flag hidden from students).
- **`case_videos`** -> N:1 with `cases`; **`transcripts`** -> N:1 with `case_videos`; **`summary_documents`** -> N:1 with `transcripts` (requires student approval before sharing).
- **`consent_records`** -> N:1 with `cases`; 1:N with **`consent_permissions`** (per-department, per-scope) and **`consent_history`**.
- **`access_audit_logs`** -> records consent-gated reads of case content (case, timeline, story, transcript, summary, handoffs, swarm, progress) with `granted=True/False`.
- **`handoffs`** -> N:1 with `cases`, `departments`, and **`appointments`**.
- **`swarms`** -> 1:1 with `cases` (no duplicate cases created); 1:N with **`swarm_members`**, **`swarm_tasks`**, **`swarm_activities`**.
- **`progress_events`**, **`notifications`**, **`crisis_flags`** -> N:1 with `cases` / `users`.

---

## 3. Environment & Database Setup

### Prerequisites
- Python 3.11+ (tested on Python 3.12.5)
- PostgreSQL 15+ (via Docker Compose or local/hosted instance)

### 1. Configure Environment
```powershell
cd backend
copy .env.example .env
```
Edit `.env` to set your `DATABASE_URL` and `SECRET_KEY`.

### 2. Start PostgreSQL (Optional via Docker Compose)
```powershell
docker compose up -d
```

### 3. Install Dependencies
```powershell
python -m pip install -r requirements.txt
```

### 4. Run Database Migrations
```powershell
python -m alembic upgrade head
```

### 5. Seed Synthetic Demo Data
```powershell
python seed.py
```

---

## 4. Running the Server & Swagger Docs

```powershell
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc
- **Health Check**: http://localhost:8000/health

---

## 5. Synthetic Demo Credentials (`seed.py`)

| Role | Email | Password | Department |
| :--- | :--- | :--- | :--- |
| Student | `maya.student@onestory.edu` | `DemoPass123!` | — |
| Case Owner | `olivia.owner@onestory.edu` | `DemoPass123!` | — |
| Referrer | `rita.referrer@onestory.edu` | `DemoPass123!` | Academic Advising (`ACAD`) |
| Support Team | `coun.lead@onestory.edu` | `DemoPass123!` | Counselling (`COUN`) |
| Support Team | `finaid.lead@onestory.edu` | `DemoPass123!` | Financial Aid (`FINA`) |
| Support Team | `housing.lead@onestory.edu` | `DemoPass123!` | Accommodation Services (`ACCOM`) |

---

## 6. Running Automated Tests

```powershell
cd backend
python -m pytest -v
```

Tests run against an isolated temporary SQLite database and mock providers, verifying:
- Registration, login, and JWT RBAC
- Unique case ID generation, duplicate prevention, and internal note hiding
- Video upload validation, mock transcription, summary generation, and student approval gating
- Department-scoped consent granting, revocation, and `access_audit_logs`
- Warm handoffs, slot confirmation, department acceptance, and 48-hour escalation
- Automatic 3-team Case Swarm trigger, task assignment/completion, and closure
- Progress tracker updates and crisis keyword human-review flagging

---

## 7. Known Limitations / Future Extensions
- External transcription (e.g., Whisper/Deepgram), LLM summarization (e.g., OpenAI/Gemini), and live calendar/SMTP adapters currently use provider-independent mock implementations until API keys are configured.
- Uploaded video files are stored on local disk (`UPLOAD_DIR`); production deployments should swap in an S3/GCS storage adapter.
- The current Alembic migration and test suite were executed against SQLite because a PostgreSQL daemon was not running in the local environment; run `python -m alembic upgrade head` after starting PostgreSQL to apply the schema to Postgres.
