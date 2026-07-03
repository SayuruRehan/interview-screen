# HRMS Interview Screening Platform — System Overview

> **Version:** June 2026  
> **Audience:** Developers, solution architects, technical stakeholders  
> **Scope:** Full platform — backend, frontend, infrastructure, AI pipeline, security

---

## Table of Contents

1. [Platform Overview](#1-platform-overview)
2. [System Architecture](#2-system-architecture)
3. [Data Model](#3-data-model)
4. [Authentication & Authorization](#4-authentication--authorization)
5. [Reviewer Journey](#5-reviewer-journey-step-by-step)
6. [Candidate Journey](#6-candidate-journey-step-by-step)
7. [AI Evaluation Pipeline](#7-ai-evaluation-pipeline)
8. [Proctoring System](#8-proctoring-system)
9. [Blob Storage Security](#9-blob-storage-security)
10. [Infrastructure & Deployment](#10-infrastructure--deployment)
11. [Environment Variables](#11-environment-variables)
12. [API Reference](#12-api-reference)
13. [Frontend Route Structure](#13-frontend-route-structure)
14. [Known Limitations & Pending Work](#14-known-limitations--pending-work)
15. [Troubleshooting Guide](#15-troubleshooting-guide)

---

## 1. Platform Overview

### Problem Being Solved

Traditional hiring pipelines have a bottleneck: the first-round interview requires a human on both ends, in real time. For organisations screening dozens to hundreds of candidates per role, this is enormously expensive in recruiter hours. Most candidates are screened out within the first 10 minutes, yet coordinating schedules, briefing interviewers, and maintaining consistency across candidates all consume the same effort regardless of outcome.

The HRMS Interview Screening Platform solves this by replacing the first-round screening interview with an asynchronous, AI-evaluated voice interview. Candidates receive an invite link and complete the interview on their own schedule — the platform asks questions via AI-generated speech, records and transcribes their answers, and delivers scored, structured evaluation results to the reviewer before a human ever spends a minute on the candidate.

### Who Uses It

**Reviewers (hiring team):**  
HR professionals, hiring managers, and recruiters within the organisation. They create interview tracks, define questions, invite candidates, and consume the AI-scored results on the reviewer dashboard.

**Candidates:**  
Job applicants. They receive an invite link by email, complete the voice interview through a browser, and have no permanent account — the platform creates a minimal record for them automatically when invited.

### Key Differentiators

**Voice-first, not form-based.**  
Candidates speak their answers into a microphone. The platform captures audio, transcribes it using Azure's speech-to-text model, and uses the transcript for evaluation. This produces a much richer signal than typed answers — tone, articulation, and language quality are all observable in the transcript.

**AI-scored answers with structured output.**  
Each answer is scored 1–10 by GPT-4o, with reasoning, observed strengths, language assessment, and identified gaps. This goes far beyond keyword matching — the model is given the full job description and question context, and its reasoning is surfaced verbatim for the reviewer to interrogate.

**No candidate account required.**  
Candidates access their interview via a one-time invite token embedded in a link. There is no registration form, no password, and no app to install. The moment they click the link and consent to camera access, they are in the interview.

**Built-in proctoring.**  
The platform captures webcam snapshots throughout the interview and tracks tab-switch and window-focus events, storing both for reviewer inspection. Candidates cannot scount questions ahead of time, as questions are delivered one-by-one only after the previous answer is confirmed.

**Resume alignment analysis.**  
If the reviewer uploads the candidate's resume before the interview, the AI performs a separate cross-reference — comparing what the resume claims against what the candidate actually demonstrated in the voice interview. This surfaces gaps between stated and demonstrated ability.

**PDF evaluation report.**  
Reviewers can download a formatted PDF report for any completed session, suitable for sharing with decision-makers who don't access the dashboard.

---

## 2. System Architecture

### Request Flow (Text Diagram)

```
CANDIDATE BROWSER
    │
    │ 1. Open invite URL → /invite/{token} (served by Next.js frontend)
    │ 2. GET /auth/validate-invite/{token}  ─────────────────────────────────┐
    │ 3. POST /auth/claim-invite/{token} ─────────────────────────────────── │
    │                                                                          │
    │  [Interview in progress]                                                 │
    │ 4. GET /tts?text=...&_token=... ──── FastAPI ──── Azure TTS ────────── ▼
    │         (MP3 audio bytes streamed back to browser)              [Audio played]
    │                                                                          
    │ 5. [Candidate records answer via MediaRecorder API]                     
    │ 6. POST /sessions/{id}/snapshots ──── FastAPI ──── Azure Blob ─────────
    │ 7. POST /answers/{session_id}/{question_id} ─── FastAPI ─── Azure STT
    │         (transcript returned, stored in DB)                             
    │                                                                          
    │ 8. POST /sessions/{id}/proctoring ─── FastAPI ─── PostgreSQL           
    │ 9. POST /sessions/{id}/submit ─────── FastAPI ─── Azure GPT-4o ────── PostgreSQL
    │         (all answers scored; overall fit computed; DB updated)          
    │                                                                          
REVIEWER BROWSER                                                              
    │ 10. GET /sessions ──────────────────── FastAPI ──── PostgreSQL          
    │ 11. GET /sessions/{id} ─────────────── FastAPI ──── PostgreSQL          
    │ 12. GET /sessions/{id}/snapshots/{n} ── FastAPI ─── Azure Blob (SAS redirect)
    │ 13. GET /evaluations/{session_id} ─── FastAPI ──── PostgreSQL          
    │ 14. GET /evaluations/{session_id}/report ─ FastAPI ─ reportlab → PDF bytes
```

### Two-Service Monorepo

The codebase is a single git repository (`meeting-style` branch) containing two independently deployable services:

- **`backend/`** — FastAPI (Python) REST API. Owns all business logic, database access, AI calls, and blob storage operations. Exposes a JSON API on port 8000.
- **`frontend/`** — Next.js 14 (TypeScript, App Router) web application. Renders the reviewer dashboard and candidate interview UI. Communicates exclusively through the backend API. Runs on port 3000.

The separation exists because the two services have distinct deployment requirements: the backend is a CPU-bound Python process that may need to scale horizontally (more workers), while the frontend is a Node.js server mostly serving static assets.

Azure DevOps holds two separate repositories for CI/CD purposes:
- `HRMS_Screening_Bot_Backend` — backend subtree only (root = `backend/` contents)
- `HRMS_Screening_Bot_Frontend` — frontend subtree only (root = `frontend/` contents)

### External Dependencies

| Azure Resource | Purpose | Models Used |
|---|---|---|
| `insightbot7738904955` | Text-to-Speech (question audio) | `gpt-4o-mini-tts` |
| `insightbot7738904955` | Speech-to-Text (answer transcription) | `gpt-4o-mini-transcribe` |
| `aitestnew` | AI evaluation (scoring + fit) | `gpt-4o` |
| `hrmsinterviewbotstorage` | Blob Storage (audio, snapshots, resumes) | — |
| Resend / SMTP | Email delivery (invite links) | — |

The platform also supports alternative LLM providers for evaluation via the `EVAL_PROVIDER` config switch: `azure` (default), `openai`, `anthropic`, or `gemini`.

### Technology Stack

| Component | Language | Framework / Runtime | Notes |
|---|---|---|---|
| Backend API | Python 3.12 | FastAPI 0.115 | Async where needed (file uploads) |
| ORM | Python | SQLAlchemy 2.x + Alembic | Migrations in `backend/alembic/` |
| Database | SQL | PostgreSQL 16 | Native install on host (not Docker) |
| Auth tokens | Python | python-jose (JWT, HS256) | bcrypt password hashing |
| TTS/STT | Python | openai SDK (AzureOpenAI) | API version `2025-01-01-preview` |
| LLM evaluation | Python | openai SDK / anthropic SDK | Switchable via `EVAL_PROVIDER` |
| Blob storage | Python | azure-storage-blob | SAS tokens for private access |
| PDF report | Python | reportlab 4.x | Generated in-memory, streamed |
| Frontend | TypeScript | Next.js 14 App Router | `node:20-alpine` Docker image |
| Styling | CSS | Tailwind CSS | Inline utility classes |
| HTTP server (prod) | — | Gunicorn + UvicornWorker | 5 workers, 120s timeout |
| Reverse proxy (live) | — | nginx | SSL termination, upstream proxy |
| Containerisation | — | Docker + Docker Compose | Two containers: backend, frontend |
| Email | Python | fastapi-mail / smtplib | Async background task |

### Why Native PostgreSQL (Not Docker)

On both VMs, PostgreSQL runs as a native Ubuntu service rather than in a Docker container. This decision was made because:

1. **Data persistence across container rebuilds.** Docker volume data is tied to the Docker daemon and can be lost on `docker compose down -v` or VM rebuild. Native PostgreSQL with its data directory on a separate disk (`/data/postgresql/`) survives complete container teardowns.
2. **Simpler backup.** Native PostgreSQL integrates with standard `pg_dump` backup patterns and OS-level snapshot tools without having to exec into containers.
3. **Separation of concerns.** Application containers are ephemeral; the database is not. Keeping them separate reflects this distinction.

Backend Docker containers reach the host PostgreSQL via `host.docker.internal` (mapped via `extra_hosts: host.docker.internal:host-gateway` in `docker-compose.yml`).

---

## 3. Data Model

### Entity Reference

#### `users`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | integer | PK, indexed | Auto-increment primary key |
| `email` | varchar | UNIQUE, NOT NULL, indexed | Login identifier; also used for invite delivery |
| `password_hash` | varchar | NOT NULL | bcrypt hash; set to `"!"` for candidate accounts (no direct login) |
| `name` | varchar | NOT NULL | Full name; used in TTS greetings and PDF reports |
| `role` | enum | NOT NULL | `reviewer` or `candidate` |
| `created_at` | timestamp | — | UTC, defaults to `datetime.utcnow()` |

Candidate accounts are auto-created at invite time with `password_hash="!"` — a value that can never match any bcrypt hash, making direct password login impossible. Candidates authenticate exclusively via invite tokens.

#### `interviews`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | integer | PK, indexed | Auto-increment primary key |
| `title` | varchar | NOT NULL | Interview track name (e.g. "Engineering (Software, Cloud, AI, Data, Security)") |
| `job_description` | text | NOT NULL | Full job description text; fed verbatim into evaluation prompts |
| `created_by` | integer | FK → users.id, NOT NULL | Reviewer who created the interview |
| `created_at` | timestamp | — | UTC |

#### `questions`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | integer | PK, indexed | Auto-increment primary key |
| `interview_id` | integer | FK → interviews.id, NOT NULL | Parent interview |
| `text` | text | NOT NULL | Full question text; sent to TTS and evaluation |
| `order_index` | integer | NOT NULL, default 0 | Determines question sequence |

Questions are deleted and recreated on every `PUT /interviews/{id}/questions` call. See [FK Cascade Order](#fk-cascade-delete-order) for why this is safe.

#### `sessions`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | integer | PK, indexed | Auto-increment primary key |
| `interview_id` | integer | FK → interviews.id, NOT NULL | Which interview template is being used |
| `candidate_id` | integer | FK → users.id, NOT NULL | The candidate assigned to this session |
| `status` | enum | NOT NULL | `pending`, `in_progress`, or `completed` |
| `created_at` | timestamp | — | UTC; when the reviewer assigned the candidate |
| `completed_at` | timestamp | nullable | UTC; set on `POST /sessions/{id}/submit` |
| `resume_path` | varchar | nullable | Blob path of uploaded resume file |
| `resume_text` | text | nullable | Extracted plain text from resume; fed into evaluation |
| `invite_token` | varchar | UNIQUE, nullable, indexed | `secrets.token_urlsafe(32)` — URL-safe random 43-character token |
| `invite_expires_at` | timestamp | nullable | 7 days after session creation (or last regeneration) |
| `focus_events` | text | nullable | JSON array of tab-switch events: `[{"type":"hide"/"show","ts":ms},...]` |

#### `answers`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | integer | PK, indexed | Auto-increment primary key |
| `session_id` | integer | FK → sessions.id, NOT NULL | Parent session |
| `question_id` | integer | FK → questions.id, NOT NULL | Which question this answers |
| `transcript` | text | nullable | Transcribed text from Azure STT |
| `audio_path` | text | nullable | Blob path of uploaded audio (WebM format) |
| `submitted_at` | timestamp | — | UTC; when the audio was processed |

One `Answer` row per (session, question) pair. Re-recording a question overwrites the existing row's `transcript` and `audio_path`.

#### `evaluations`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | integer | PK, indexed | Auto-increment primary key |
| `session_id` | integer | FK → sessions.id, NOT NULL | Parent session |
| `question_id` | integer | FK → questions.id, **nullable** | NULL = overall evaluation row |
| `score` | integer | nullable | 1–10 per-question score |
| `reasoning` | text | nullable | AI reasoning for the score |
| `overall_fit` | enum | nullable | `strong`, `maybe`, or `not_a_fit` |
| `recommendation` | text | nullable | 1–2 sentence hiring recommendation |
| `resume_alignment` | text | nullable | JSON blob: `{probable_score, alignment_summary, matches, gaps}` |
| `language_score` | integer | nullable | 1–10 language quality score |
| `language_assessment` | text | nullable | CEFR-referenced language quality note |
| `strengths` | text | nullable | JSON array of observed strengths (stored as string) |
| `weaknesses` | text | nullable | JSON array of identified gaps (stored as string) |
| `executive_summary` | text | nullable | 4–6 sentence overall summary for hiring managers |
| `global_scores` | text | nullable | JSON: `{language_communication, logical_reasoning, attitude_mindset, adaptability}` |
| `created_at` | timestamp | — | UTC |

The `question_id IS NULL` condition is used to distinguish the overall session evaluation from per-question evaluations. A completed session will have N+1 evaluation rows (N per question, 1 overall).

#### `snapshots`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | integer | PK, indexed | Auto-increment primary key |
| `session_id` | integer | FK → sessions.id, NOT NULL, indexed | Parent session |
| `question_id` | integer | FK → questions.id, nullable | Which question the camera was active for |
| `image_path` | varchar | NOT NULL | Blob path of the JPEG image |
| `captured_at` | timestamp | — | UTC; when the snapshot was taken |

### Text-Based ERD

```
users
  ├── id (PK)
  ├── email (UNIQUE)
  ├── password_hash
  ├── name
  ├── role: reviewer | candidate
  └── created_at

interviews
  ├── id (PK)
  ├── title
  ├── job_description
  ├── created_by → users.id
  └── created_at
        │
        └── questions (one-to-many)
              ├── id (PK)
              ├── interview_id → interviews.id
              ├── text
              └── order_index

sessions
  ├── id (PK)
  ├── interview_id → interviews.id
  ├── candidate_id → users.id
  ├── status: pending | in_progress | completed
  ├── created_at / completed_at
  ├── resume_path / resume_text
  ├── invite_token (UNIQUE) / invite_expires_at
  └── focus_events (JSON text)
        │
        ├── answers (one-to-many)
        │     ├── id (PK)
        │     ├── session_id → sessions.id
        │     ├── question_id → questions.id
        │     ├── transcript
        │     ├── audio_path
        │     └── submitted_at
        │
        ├── evaluations (one-to-many)
        │     ├── id (PK)
        │     ├── session_id → sessions.id
        │     ├── question_id → questions.id  (NULL = overall)
        │     ├── score / reasoning
        │     ├── overall_fit / recommendation
        │     ├── executive_summary / global_scores
        │     ├── language_score / language_assessment
        │     ├── strengths / weaknesses
        │     └── resume_alignment
        │
        └── snapshots (one-to-many)
              ├── id (PK)
              ├── session_id → sessions.id
              ├── question_id → questions.id
              ├── image_path
              └── captured_at
```

### FK Cascade Delete Order

When replacing questions on an interview (`PUT /interviews/{id}/questions`), or when deleting sessions during re-seeding, dependent rows must be removed in the correct order to avoid FK violations:

```
1. snapshots     (FK → questions.id AND sessions.id)
2. evaluations   (FK → questions.id AND sessions.id)
3. answers       (FK → questions.id AND sessions.id)
4. sessions      (FK → interviews.id)
5. questions     (FK → interviews.id)
6. interviews    (no FK constraints below)
```

SQLAlchemy's `cascade="all, delete-orphan"` on `InterviewSession.answers`, `.evaluations`, and `.snapshots` handles session deletion cascades automatically. However, deleting `questions` directly (not via the interview ORM object) bypasses SQLAlchemy cascades — this requires explicit manual deletion in application code, as implemented in `backend/app/routers/interviews.py:replace_questions`.

### Enum Values

| Model | Column | Values |
|---|---|---|
| `User` | `role` | `reviewer`, `candidate` |
| `InterviewSession` | `status` | `pending`, `in_progress`, `completed` |
| `Evaluation` | `overall_fit` | `strong`, `maybe`, `not_a_fit` |

---

## 4. Authentication & Authorization

### JWT Token Flow

The platform uses JWT (JSON Web Tokens) signed with `HS256` using the `SECRET_KEY` environment variable. Tokens are issued with a configurable expiry (`ACCESS_TOKEN_EXPIRE_MINUTES`, default 60 minutes).

**Token payload structure:**
```json
{
  "sub": "42",      // user ID as string
  "exp": 1234567890 // Unix timestamp
}
```

**How the frontend stores tokens:**  
The frontend stores the JWT in `localStorage` under the key `access_token`. This is a design trade-off: `httpOnly` cookies are safer against XSS but complicate the cross-origin setup between frontend (port 3000) and backend (port 8000). All API requests include the token as a `Bearer` header assembled client-side in `frontend/lib/api.ts`.

### Two Token Types

**Reviewer JWT** — issued on `POST /auth/login`:
- Lifetime: `ACCESS_TOKEN_EXPIRE_MINUTES` (default 60 min)
- Sub: reviewer's user ID
- Used for all reviewer-facing endpoints (dashboard, session management, evaluations)

**Candidate JWT** — issued on `POST /auth/claim-invite/{token}`:
- Lifetime: same as reviewer JWT (60 min by default)
- Sub: candidate's user ID
- Scoped to: candidate's own session only (enforced by `session.candidate_id != current_user.id` checks)
- Also returned: `session_id` and `interview_title` in the response body

### Role Enforcement

Two FastAPI dependencies in `backend/app/dependencies.py` enforce authorization:

**`get_current_user`** — decodes the JWT Bearer token from the `Authorization` header. Returns the user record or raises 401 if the token is invalid or the user doesn't exist. Used on all authenticated endpoints.

**`require_reviewer`** — calls `get_current_user` and then checks `user.role == UserRole.reviewer`. Raises 403 if the user is a candidate. Applied to all reviewer-facing endpoints: creating interviews, viewing dashboards, managing sessions, downloading reports.

A candidate who presents their JWT to a reviewer endpoint (e.g. `GET /evaluations/{session_id}`) will receive a `403 Reviewer access required` response. The response contains no information about what was being requested.

### Invite Token Mechanism

When a reviewer creates a session (`POST /sessions`), the backend:

1. Generates a cryptographically random token: `secrets.token_urlsafe(32)` — this produces a 43-character URL-safe base64 string
2. Sets expiry to 7 days from creation: `datetime.utcnow() + timedelta(days=7)`
3. Stores both in `sessions.invite_token` (UNIQUE indexed) and `sessions.invite_expires_at`
4. Constructs the invite URL: `{APP_BASE_URL}/invite/{token}`
5. Sends the URL to the candidate via email (background task, non-blocking)

On `GET /auth/validate-invite/{token}` (opened when candidate clicks the link):
- Returns the interview title and candidate name
- Raises 410 if the token has expired
- Raises 409 if the session is already completed
- Does NOT issue a JWT — this is a pre-authentication read

On `POST /auth/claim-invite/{token}` (when candidate clicks "Begin Interview"):
- Re-validates expiry and completion status
- Issues a candidate JWT
- Returns the session ID so the frontend can redirect to `/interview/{sessionId}`
- The invite token remains in the database and is not consumed — the expiry check and completion check are the gates, not single-use invalidation

The invite token can be regenerated by a reviewer via `POST /sessions/{id}/regenerate-invite`, which generates a new token and resets the 7-day expiry. This is used when the original link has expired or needs to be revoked and reissued.

### Session Isolation for Candidates

Candidates can only access their own session. Every endpoint that a candidate may call includes a check:

```python
if session.candidate_id != current_user.id:
    raise HTTPException(status_code=403, detail="Access denied")
```

This check exists on: `GET /sessions/{id}`, `POST /sessions/{id}/start`, `POST /sessions/{id}/submit`, `POST /sessions/{id}/proctoring`, `POST /sessions/{id}/snapshots`, `POST /answers/{session_id}/{question_id}`.

---

## 5. Reviewer Journey (Step-by-Step)

This section describes every action a reviewer takes, the HTTP call it triggers, and what the backend does.

### Step 1: Register an Account

**Action:** Reviewer visits `/register` and submits name, email, password.  
**Frontend call:** `POST /auth/register` with `{name, email, password, role: "reviewer"}`  
**Backend:**
- Checks for duplicate email; raises 400 if already registered
- Hashes password with bcrypt
- Creates a `User` row with `role = reviewer`
- Issues a JWT
- Returns `{access_token, role, name, user_id}`  
**Frontend:** Stores token in `localStorage`, redirects to `/dashboard`

> **Note:** Reviewer self-registration is currently open — no approval gate or invite code is required. Any person who knows the registration URL can create a reviewer account.

### Step 2: Create an Interview

**Action:** Reviewer visits `/dashboard/interviews`, clicks "New Interview", fills in title, job description, and questions.  
**Frontend call:** `POST /interviews` with `{title, job_description, questions: [{text, order_index}]}`  
**Backend:**
- Creates an `Interview` row
- Creates `Question` rows for each question in the list
- Returns the full interview with questions  

### Step 3: Edit Questions

**Action:** Reviewer visits `/dashboard/interviews/{id}`, edits question text or order, saves.  
**Frontend call:** `PUT /interviews/{id}/questions` with the updated question list  
**Backend:**
- Finds all existing question IDs for this interview
- Deletes dependent records in FK-safe order: Snapshots → Evaluations → Answers → Questions
- Inserts the new question set fresh
- Returns the updated interview

This is a full replacement — not a patch. All prior answer and evaluation data for those questions is permanently deleted. This is intentional: question rewording invalidates prior answers, so old data would be misleading.

### Step 4: Assign a Candidate

**Action:** Reviewer clicks "Assign Candidate" on an interview, enters candidate name and email.  
**Frontend call:** `POST /sessions` with `{interview_id, candidate_email, candidate_name}`  
**Backend:**
- Looks up whether a user with that email already exists with `role = candidate`
- If not found, auto-creates a `User` row with `password_hash="!"` (no direct login possible)
- Generates a `secrets.token_urlsafe(32)` invite token, sets 7-day expiry
- Creates an `InterviewSession` row linking the interview and candidate
- In a background task (non-blocking): sends the invite email with the link
- Returns the session including the `invite_url`

### Step 5: Copy and Share the Invite Link

**Action:** Reviewer copies the invite URL from the dashboard to send manually if email failed.  
**Link format:** `{APP_BASE_URL}/invite/{token}`  
**Example:** `https://screening.zillione.com.au/invite/aBcDeFgHiJkLmNoPqRsTuVwXyZ1234567890123`

The `APP_BASE_URL` is set in `backend/.env` and controls the domain used in invite links. It must match the publicly accessible frontend URL.

### Step 6: Renew an Expired Link

**Action:** Reviewer clicks "Renew" on a session whose invite link has expired.  
**Frontend call:** `POST /sessions/{id}/regenerate-invite`  
**Backend:**
- Verifies the session exists and is not completed
- Generates a new token and resets expiry to 7 days from now
- Returns the updated session (new `invite_url`)

### Step 7: Monitor the Dashboard

**Action:** Reviewer views `/dashboard` to see all sessions and their current status.  
**Frontend call:** `GET /sessions`  
**Backend:**
- Returns all sessions ordered by `created_at` descending
- Each session includes: `status`, `candidate_name`, `candidate_email`, `interview_title`, `question_count`, `invite_url`, `invite_expires_at`, `completed_at`
- Status badges: **Pending** (invited, not started), **In Progress** (started but not submitted), **Completed** (submitted and evaluated)

### Step 8: View a Candidate's Results

**Action:** Reviewer clicks a completed session to see full evaluation.  
**Frontend calls:**
1. `GET /sessions/{id}` → session details, questions, answers (transcripts)
2. `GET /evaluations/{session_id}` → all evaluation rows (per-question + overall)
3. `GET /sessions/{id}/snapshots` → list of snapshot metadata  

**What the reviewer sees:**
- Overall fit badge (STRONG FIT / MAYBE / NOT A FIT)
- Executive summary
- Global competency scores: Language & Communication, Logical Reasoning, Attitude & Mindset, Adaptability
- Per-question breakdown: question text, score, reasoning, strengths, gaps, language assessment
- Resume alignment section (if resume was uploaded)
- Proctoring data: tab-switch hide count, snapshot gallery

### Step 9: View Snapshots

**Action:** Reviewer clicks on a snapshot thumbnail in the proctoring section.  
**Frontend call:** `GET /sessions/{id}/snapshots/{snapshot_id}?token={jwt}`  
**Backend:**
- Manually validates the JWT from the query parameter (needed because `<img src>` cannot set Bearer headers)
- Verifies the user is a reviewer
- Generates a 60-minute SAS URL for the blob
- Returns a `302 redirect` to the SAS URL

The browser follows the redirect and loads the image directly from Azure Blob Storage. The SAS URL is not surfaced to the reviewer.

### Step 10: Download PDF Report

**Action:** Reviewer clicks "↓ Download Report" on a candidate detail page.  
**Frontend call:** `GET /evaluations/{session_id}/report` with Bearer auth header  
**Backend:**
- Loads session, interview, evaluations, questions, candidate from DB
- Calls `report_generator.generate_evaluation_pdf()` using reportlab
- Returns the PDF bytes as `application/pdf` with `Content-Disposition: attachment`  

**Frontend:** Uses `fetch()` with auth header, converts response to a Blob, creates a temporary `<a>` element and triggers a download.

### Step 11: Re-Evaluate (If Needed)

**Action:** Reviewer clicks "Re-evaluate" to regenerate the overall assessment without re-scoring individual answers.  
**Frontend call:** `POST /evaluations/{session_id}/re-evaluate`  
**Backend:**
- Deletes the existing overall evaluation row (`question_id IS NULL`)
- Keeps per-question evaluation rows untouched
- Rebuilds `scored_questions` from existing per-question rows
- Calls `overall_fit()` again with the same data
- If a resume exists, also re-runs `resume_alignment_check()`
- Creates a new overall evaluation row
- Returns all evaluation rows

---

## 6. Candidate Journey (Step-by-Step)

This section describes the candidate's complete experience from receiving the invite to completing the interview.

### Step 1: Open the Invite Link

**Action:** Candidate clicks the email link or pastes the URL: `{domain}/invite/{token}`  
**Frontend:** Renders the invite landing page at `/invite/[token]`  
**Backend call:** `GET /auth/validate-invite/{token}`  
**Response:** `{interview_title, candidate_name}`  
**Possible errors:**
- 404: Token doesn't exist (link tampered with or wrong URL)
- 410: Token has expired (reviewer must regenerate)
- 409: Interview already completed (candidate already submitted)

### Step 2: Integrity Notice

**Action:** The page displays the interview title and the following requirements before any data flows:
- Camera access is required throughout the interview
- A quiet environment is expected
- The candidate's name is shown so they can confirm they're in the right place

No backend call occurs at this step.

### Step 3: Begin Interview

**Action:** Candidate clicks "Begin Interview"  
**Backend call:** `POST /auth/claim-invite/{token}`  
**Response:** `{access_token, role: "candidate", name, user_id, session_id, interview_title}`  
**Frontend:**
- Stores the JWT in `localStorage`
- Redirects to `/interview/{session_id}`

### Step 4: Microphone Test

**Frontend:** Renders the mic test page. The browser captures audio for 2–3 seconds using the native `MediaRecorder` API and plays it back locally. No backend call is made. The candidate confirms their microphone is working before proceeding.

### Step 5: Camera Permission

**Frontend:** Calls `navigator.mediaDevices.getUserMedia({video: true})`. The browser shows a native permission prompt. If the candidate denies camera access, the interview cannot proceed — the platform requires webcam access for proctoring. On HTTPS (production), this prompt appears once. On HTTP (dev), it must be re-granted each session or allowed via Chrome flags.

**Backend call:** `POST /sessions/{id}/start` — transitions session status from `pending` to `in_progress`

### Step 6: Question-by-Question Flow

For each question in the interview (delivered sequentially; the next question is not revealed until the current answer is confirmed):

**6a. TTS Audio Fetch**  
The frontend constructs a URL with the question text and JWT:  
`GET /tts?text={encoded_question}&_token={jwt}`  
The token is passed as a query parameter because the browser's native `<audio>` element cannot set `Authorization` headers. The backend validates the JWT via query param, calls `tts.text_to_audio(text)`, and streams back MP3 bytes. The browser plays the audio automatically.

**6b. Recording**  
After the audio finishes, the candidate clicks "Start Recording". The frontend starts `MediaRecorder` on the candidate's microphone stream. Recording continues until the candidate clicks "Stop Recording".

**6c. Webcam Snapshot (Fire-and-Forget)**  
While recording, the frontend captures a JPEG frame from the video stream using an off-screen `<canvas>`. It uploads this asynchronously in the background:  
`POST /sessions/{id}/snapshots` with form data: `{file: jpeg_blob, question_id: N}`  
The backend stores the JPEG in Azure Blob Storage and records the metadata. The upload is fire-and-forget — a failure does not block the interview.

**6d. Answer Submission**  
After the candidate stops recording, the audio blob is POSTed to the backend:  
`POST /answers/{session_id}/{question_id}` with `Content-Type: multipart/form-data`  
The backend:
1. Reads the audio bytes
2. Calls `stt.transcribe(audio_bytes, filename="audio.webm")` via Azure STT
3. Uploads the audio file to Azure Blob Storage (`audio-uploads` container)
4. Creates (or updates) an `Answer` row with the transcript and blob path
5. Returns `{transcript, answer_id}`

The frontend displays the transcript to the candidate for review.

**6e. Confirm or Re-record**  
The candidate reads the transcript and either:
- Confirms — the answer is accepted and the next question begins
- Re-records — the frontend discards the transcript and starts a new recording. On re-submission, the backend overwrites the existing `Answer` row for this (session, question) pair.

### Step 7: Submit Focus Events

After the final answer is confirmed, and before calling submit, the frontend sends all logged tab-switch events:  
`POST /sessions/{id}/proctoring` with `{focus_events: [{type:"hide"|"show", ts:ms}, ...]}`  
The backend stores these as JSON in `sessions.focus_events`.

### Step 8: Submit the Interview

**Backend call:** `POST /sessions/{id}/submit`  
This is the most compute-intensive call — it triggers the full AI evaluation pipeline (see Section 7). The call is synchronous — the frontend waits for it to complete before showing the "Interview complete" screen. Gunicorn is configured with `--timeout 120` to allow up to 2 minutes for this call.

### Step 9: Interview Complete

The frontend shows a completion screen. The candidate's JWT is cleared from `localStorage`. The candidate has no further access to the system.

---

## 7. AI Evaluation Pipeline

The evaluation pipeline runs synchronously during `POST /sessions/{id}/submit`. For a 3-question interview, it makes 4 sequential API calls to the configured LLM provider.

### Provider Configuration

The platform supports multiple LLM providers, controlled by `EVAL_PROVIDER` in `.env`:

| `EVAL_PROVIDER` | Endpoint | Model |
|---|---|---|
| `azure` (default) | `AZURE_EVAL_ENDPOINT` (Azure OpenAI) | `AZURE_EVAL_DEPLOYMENT` (default: `gpt-4o`) |
| `openai` | `api.openai.com` | `EVAL_MODEL` (default: `gpt-4o`) |
| `anthropic` | `api.anthropic.com` | `EVAL_MODEL` |
| `gemini` | `generativelanguage.googleapis.com/v1beta/openai/` | `EVAL_MODEL` |

All providers use `temperature=0.2` for consistent, deterministic scoring.

### Step 1: Per-Question Scoring

For each answer in the session:

**Input to LLM:**
```
Role: {interview.title}
Job Description: {interview.job_description}

Interview Question: {question.text}
Candidate's Answer (transcribed from voice): {answer.transcript}

Note: This is a voice interview transcript — minor informal phrasing is expected.
Evaluate technical substance, not surface polish.

{template.scoring_criteria}  ← role-specific criteria from eval_templates.py
```

**Expected JSON output:**
```json
{
  "score": 7,
  "reasoning": "The candidate demonstrated a clear understanding of...",
  "language_score": 8,
  "language_assessment": "CEFR C1 — coherent argumentation, varied vocabulary",
  "strengths": ["Specific strength 1", "Specific strength 2"],
  "weaknesses": ["Specific gap 1"]
}
```

**If transcript is empty:** The answer is automatically marked as skipped with `score=0` and `reasoning="No answer was provided"` — no LLM call is made.

**Error handling:** If JSON parsing fails (e.g. model returned markdown code fences), the raw text is stored as `reasoning` and a warning is logged. The evaluation is not retried — this is accepted data loss.

**Stored as:** `Evaluation` row with `question_id` set to the answered question's ID.

### Step 2: Overall Fit Assessment

After all per-question scores are collected:

**Input to LLM:**
```
Role: {interview.title}
Job Description: {interview.job_description}

Candidate Interview Results:
Q: {question_1_text}
Score: 7/10
Reasoning: {reasoning_1}

Q: {question_2_text}
Score: 5/10
Reasoning: {reasoning_2}

... (all Q&A pairs)

{template.fit_definitions}  ← role-specific fit thresholds from eval_templates.py
```

**Expected JSON output:**
```json
{
  "overall_fit": "strong",
  "executive_summary": "4-6 sentence scannable summary...",
  "global_scores": {
    "language_communication": 8,
    "logical_reasoning": 7,
    "attitude_mindset": 9,
    "adaptability": 7
  },
  "recommendation": "Advance to technical round — strong conceptual foundation..."
}
```

**Stored as:** `Evaluation` row with `question_id = NULL` (overall row).

### Step 3: Resume Alignment (Conditional)

Only run if `session.resume_text` is non-null:

**Input to LLM:**
```
Role: {interview.title}
Job Description: {interview.job_description}

Candidate Resume:
{session.resume_text}

Interview Performance:
Q: ... Interview Score: 7/10 Observation: ...
```

**Expected JSON output:**
```json
{
  "probable_score": 7,
  "alignment_summary": "The resume's claims about Python expertise are largely confirmed...",
  "matches": ["Claimed 5 years Python — demonstrated strong scripting depth"],
  "gaps": ["Claimed Kubernetes experience — not referenced at any point in interview"]
}
```

**Stored as:** `Evaluation.resume_alignment` on the overall evaluation row (serialised as JSON string).

### Role-Specific Templates

The platform uses role-specific scoring rubrics and fit definitions stored in `backend/app/services/eval_templates.py`. Each template maps to an interview track and provides:
- `role_label` — a human-readable role description for the system prompt
- `scoring_criteria` — role-specific rubric injected into the per-question prompt
- `fit_definitions` — what "strong", "maybe", and "not_a_fit" mean for this particular role

This ensures that "8/10 for a Business Analyst answer" is calibrated differently from "8/10 for an Engineering answer".

### Usage Logging

Every LLM call is logged to the Python logger via `backend/app/services/usage_logging.py`. Logged fields include:
- Provider and deployment name
- Token counts (prompt + completion)
- Character counts and estimated tokens (for cost monitoring)
- Elapsed milliseconds
- Operation type (`tts`, `stt`, `evaluation_score`, `evaluation_overall`, `resume_alignment`)

This data is written to the application's stdout and captured by Docker logs. It is not currently written to the database or an external observability system.

---

## 8. Proctoring System

The platform implements three independent proctoring mechanisms. None of these are binary pass/fail — they produce signals that reviewers interpret in context. A candidate who switched tabs once may have received a phone call; a candidate who switched tabs 15 times is suspicious.

### 8.1 Webcam Snapshots

**What it captures:** A JPEG photograph of whatever the webcam sees at the moment of snapshot capture.

**When snapshots are taken:** At the start of each question's recording phase, and periodically during recording (interval controlled by the frontend component). The exact cadence is implementation-defined — typically one snapshot per question per recording session.

**How it's stored:**
1. Frontend: Draws a video frame onto an off-screen `<canvas>` element and converts it to a JPEG blob
2. Frontend: POSTs the blob to `POST /sessions/{session_id}/snapshots` with `question_id` in form data
3. Backend: Uploads to Azure Blob Storage (`snapshot-uploads` container), path: `{safe_candidate_name}/{uuid}.jpg`
4. Backend: Creates a `Snapshot` row with the blob path and current timestamp

**How reviewers see them:**
1. `GET /sessions/{id}/snapshots` returns a list of snapshot metadata
2. For each snapshot, the reviewer's browser loads: `GET /sessions/{id}/snapshots/{snapshot_id}?token={jwt}`
3. The backend validates the JWT via query param, generates a 60-minute SAS URL, and returns a 302 redirect
4. The browser follows the redirect and fetches the image directly from Azure Blob Storage

Snapshots are never publicly accessible. The SAS URL signature is tied to the specific blob and expires after 60 minutes.

### 8.2 Tab-Switch Detection

**What it captures:** Browser visibility change events — every time the candidate navigates away from the interview tab or returns to it.

**Event sources:** Two event listeners on the interview page:
- `document.addEventListener("visibilitychange")` — fires when the tab is backgrounded or restored
- `window.addEventListener("blur")` and `window.addEventListener("focus")` — fires when the window loses or gains OS focus (e.g. Alt-Tab)

**Event structure:**
```json
{"type": "hide", "ts": 1718432145678}  // candidate left the tab (epoch ms)
{"type": "show", "ts": 1718432148000}  // candidate returned
```

**Deduplication:** Events within 100ms of the same type are dropped to prevent double-firing from events that fire on both the visibilitychange and blur channels simultaneously.

**When transmitted:** The full list of focus events accumulated during the entire interview is sent in a single call at the end:  
`POST /sessions/{id}/proctoring` with `{focus_events: [...]}`  
This call happens just before `POST /sessions/{id}/submit`.

**Storage:** Serialised as a JSON string in `sessions.focus_events`.

**How reviewers see it:** The candidate detail page parses the focus events JSON and displays the count of `"hide"` events as a "Tab switches" metric in the proctoring section.

### 8.3 Resume Upload (Integrity Signal)

While not a traditional proctoring mechanism, the resume upload provides an integrity check. The AI performs a `resume_alignment_check()` that explicitly flags:
- Resume claims **confirmed** by interview performance
- Resume claims **not demonstrated** or contradicted in the interview

This surfaces candidates who may have inflated their resume, as their interview performance will diverge from stated credentials. The `gaps` array in the alignment result names specific claims that weren't demonstrated.

---

## 9. Blob Storage Security

### Container Architecture

Azure Blob Storage account `hrmsinterviewbotstorage` has three private containers:

| Container Name | Contents | Access Level |
|---|---|---|
| `audio-uploads` | Candidate answer recordings (WebM) | Private |
| `snapshot-uploads` | Webcam JPEG snapshots | Private |
| `resume-uploads` | Candidate resume files (PDF/TXT) | Private |

**All three containers have anonymous access disabled.** There are no public URLs for any blob in any container. Anyone with a guessed blob URL (without a valid SAS token signature) will receive a 403 Forbidden response from Azure.

### SAS Token Generation

The backend generates temporary, scoped Shared Access Signature (SAS) tokens on demand for each read request. There are two configuration paths:

**Using a connection string (production):**

`AZURE_STORAGE_CONNECTION_STRING` is used to derive the `AccountName` and `AccountKey`. For each read request, the backend calls:
```python
generate_blob_sas(
    account_name=account_name,
    container_name=container_name,
    blob_name=blob_name,
    account_key=account_key,
    permission=BlobSasPermissions(read=True),   # read-only
    expiry=datetime.now(timezone.utc) + timedelta(minutes=60),
)
```
This produces a signed token that:
- Is valid for exactly 60 minutes
- Is read-only (no write, delete, or list permissions)
- Is scoped to the exact blob path — the token cannot be used to read a different blob
- Contains a cryptographic signature — it cannot be forged or modified

**Using a SAS URL (testing):**

`AZURE_STORAGE_SAS_URL` can be set to a pre-generated SAS URL (e.g. a container-level SAS from the Azure Portal). In this mode, the token in the URL is reused for all reads. This is acceptable for development but not for production because:
- The token has a fixed expiry set at generation time
- The same token applies to all blobs

### What the URL Looks Like

A connection-string-generated SAS URL has this structure:
```
https://hrmsinterviewbotstorage.blob.core.windows.net/snapshot-uploads/{blob_name}
  ?sv=2024-11-04
  &sr=b
  &sig={HMAC-SHA256-signature}
  &se=2026-06-15T15%3A30%3A00Z
  &sp=r
```

- `sv` — storage API version
- `sr=b` — scope: blob (not container or account)
- `sig` — HMAC-SHA256 signature using the account key
- `se` — expiry (60 minutes from generation)
- `sp=r` — permissions: read only

After the `se` timestamp passes, Azure returns 403 Forbidden for any request using this URL, regardless of how it was obtained.

### No Permanent Public URLs

The system never stores or exposes permanent blob URLs. The `image_path`, `audio_path`, and `resume_path` database columns store only the blob path within the container (e.g. `John_Doe/abc123.jpg`) — not a URL. URLs are assembled on-demand per request, with a fresh SAS token each time.

---

## 10. Infrastructure & Deployment

### Live Environment

**VM:** `HRMS-InterviewBot-live`  
- Azure region: Australia East  
- OS: Ubuntu 22.04 LTS  
- SKU: Standard B2s (2 vCPU, 4GB RAM)  
- Data disk: 32GB Standard HDD, attached and mounted at `/data`  
- PostgreSQL data directory: `/data/postgresql/16/main`

**Public URLs:**  
- Frontend: `https://screening.zillione.com.au`  
- Backend API: `https://screeningapis.zillione.com.au`

**SSL:** Let's Encrypt certificates via Certbot. Auto-renew via `certbot.timer` systemd unit. Certificates stored at `/etc/letsencrypt/live/`.

**Nginx:**  
Configuration files: `/etc/nginx/conf.d/`  
Two server blocks — one per domain. Each block proxies to the appropriate Docker container port on localhost.

Required nginx settings (must be present in each API-facing proxy block):
```nginx
client_max_body_size 50M;        # audio answer uploads are 1.6–1.8MB
proxy_read_timeout 300s;         # evaluation can take 60–90s for 3 questions
proxy_connect_timeout 60s;
proxy_send_timeout 60s;
```

If `client_max_body_size` is not set (default 1MB), audio answer uploads return `413 Request Entity Too Large` and the candidate sees "Could not reach API".

**App location:** `/root/app/`

```
/root/app/
├── backend/        (cloned from HRMS_Screening_Bot_Backend)
│   ├── app/
│   ├── alembic/
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env        (NOT in git — created manually)
├── frontend/       (cloned from HRMS_Screening_Bot_Frontend)
│   ├── app/
│   ├── Dockerfile
│   ├── package.json
│   └── ...
├── docker-compose.yml
└── .env            (NEXT_PUBLIC_API_URL build arg)
```

### Dev Environment

**VM:** `HRMS-InterviewBot-dev`  
- Azure region: Australia East  
- OS: Ubuntu 22.04 LTS  
- SKU: Standard B1ms (2 vCPU, 2GB RAM)  
- Storage: OS disk only (30GB), no separate data disk (cost saving)  
- PostgreSQL data directory: `/var/lib/postgresql/16/main` (OS disk)

**Access via IP (no domain configured):**
- Frontend: `http://20.120.15.238:3000`
- Backend: `http://20.120.15.238:8000`

Azure Network Security Group rules must allow inbound TCP on ports 3000 and 8000 from the reviewer's IP or `0.0.0.0/0` for testing.

### Docker Compose Setup

Both environments use a two-service `docker-compose.yml` with no PostgreSQL container (PostgreSQL runs natively on the host):

```yaml
services:
  backend:
    build: ./backend
    restart: unless-stopped
    env_file: ./backend/.env
    ports:
      - "8000:8000"
    extra_hosts:
      - "host.docker.internal:host-gateway"  # enables container → host PostgreSQL
    command: sh -c "python -m alembic upgrade head && gunicorn app.main:app -w 5 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000 --timeout 120"

  frontend:
    build:
      context: ./frontend
      args:
        NEXT_PUBLIC_API_URL: ${NEXT_PUBLIC_API_URL:-http://localhost:8000}  # baked at build time
    restart: unless-stopped
    ports:
      - "3000:3000"
    depends_on:
      - backend
```

**Critical: `NEXT_PUBLIC_API_URL` is a Docker build ARG, not a runtime environment variable.** It is embedded into the Next.js JavaScript bundle at `docker compose build` time. Changing the `.env` file and restarting the container without rebuilding has no effect — the old URL is still in the bundle. To apply a new URL:

```bash
docker compose build --no-cache frontend
docker compose up -d frontend
```

**`docker compose restart` does NOT re-read `env_file`.** To pick up `.env` changes to the backend container:
```bash
docker compose up -d --force-recreate backend
```

### Deployment Update Process

When new backend code is pushed to Azure DevOps:

```bash
# On the VM:
cd /root/app/backend
git pull                                           # pull latest from HRMS_Screening_Bot_Backend

cd /root/app
docker compose up -d --build backend              # rebuild and restart backend only
# OR rebuild both if frontend also changed:
docker compose up -d --build
```

The backend startup command runs `alembic upgrade head` before starting Gunicorn, so migrations are applied automatically on every container start.

### Pushing Code to Azure DevOps

Because the local repo is a monorepo and the Azure DevOps repos are split by service, `git subtree push` is used:

```bash
# Backend changes:
git subtree push --prefix=backend backend-origin main

# Frontend changes:
git subtree push --prefix=frontend frontend-origin main
```

**Important:** Both Azure DevOps repos have an initial README commit that creates an unrelated history. If a direct `git subtree push` fails with "refusing to merge unrelated histories", the resolution is:
```bash
git subtree split --prefix=backend -b backend-split
git fetch backend-origin main
git checkout backend-split
git merge backend-origin/main --allow-unrelated-histories --no-edit
git push backend-origin backend-split:main
git checkout meeting-style
git branch -D backend-split
```

### PostgreSQL Access on VMs

PostgreSQL listens on TCP `127.0.0.1:5432` (and the Docker bridge range for container connectivity). To access the database from the VM shell:

```bash
# Correct — uses TCP, not Unix socket:
psql -U interview -d interview_screen -h 127.0.0.1

# WRONG — will fail with "peer authentication failed":
psql -U interview interview_screen
```

The `interview` user uses MD5 password authentication over TCP. Unix socket connections use peer authentication, which requires the connecting OS user to match the PostgreSQL user.

### Database Persistence

On the live VM, the PostgreSQL data directory is on a separate Azure managed disk (`/data`). This means:
- Rebuilding Docker containers does not affect the database
- VM OS disk failure does not lose database data
- The disk can be detached and reattached to a new VM for disaster recovery

On the dev VM, the data directory is on the OS disk — acceptable for a development environment where data is not critical.

---

## 11. Environment Variables

### Backend (`.env` in `backend/`)

| Variable | Required | Default | Used By | Description |
|---|---|---|---|---|
| `DATABASE_URL` | Yes | — | SQLAlchemy | PostgreSQL connection string. Format: `postgresql+psycopg://user:pass@host:5432/dbname`. Use `host.docker.internal` as host when running in Docker against native PostgreSQL. |
| `SECRET_KEY` | Yes | — | JWT | Random secret for signing JWTs. Generate with: `python -c "import secrets; print(secrets.token_hex(32))"` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `60` | JWT | How long issued JWTs remain valid. |
| `AZURE_SPEECH_ENDPOINT` | Yes | — | TTS, STT | Azure OpenAI endpoint for the `insightbot7738904955` resource. Format: `https://insightbot7738904955.cognitiveservices.azure.com/` |
| `AZURE_SPEECH_API_KEY` | Yes | — | TTS, STT | API key for the speech resource. |
| `AZURE_SPEECH_API_VERSION` | No | `2025-01-01-preview` | TTS, STT | Azure OpenAI API version for TTS/STT. |
| `AZURE_TTS_DEPLOYMENT` | No | `gpt-4o-mini-tts` | TTS | Azure deployment name for the TTS model. |
| `AZURE_STT_DEPLOYMENT` | No | `gpt-4o-mini-transcribe` | STT | Azure deployment name for the STT model. |
| `AZURE_EVAL_ENDPOINT` | Yes (if `EVAL_PROVIDER=azure`) | `""` | Evaluator | Azure OpenAI endpoint for the `aitestnew` resource. |
| `AZURE_EVAL_API_KEY` | Yes (if `EVAL_PROVIDER=azure`) | `""` | Evaluator | API key for the evaluation resource. |
| `AZURE_EVAL_API_VERSION` | No | `2024-08-01-preview` | Evaluator | Azure OpenAI API version for evaluation. |
| `AZURE_EVAL_DEPLOYMENT` | No | `gpt-4o` | Evaluator | Azure deployment name for the evaluation model. |
| `EVAL_PROVIDER` | No | `azure` | Evaluator | LLM provider: `azure`, `openai`, `anthropic`, or `gemini`. |
| `EVAL_MODEL` | No | `gpt-4o` | Evaluator | Model name when `EVAL_PROVIDER` is not `azure`. |
| `OPENAI_API_KEY` | No | `""` | Evaluator | Required if `EVAL_PROVIDER=openai`. |
| `ANTHROPIC_API_KEY` | No | `""` | Evaluator | Required if `EVAL_PROVIDER=anthropic`. |
| `GEMINI_API_KEY` | No | `""` | Evaluator | Required if `EVAL_PROVIDER=gemini`. |
| `AZURE_STORAGE_CONNECTION_STRING` | Yes* | `""` | Blob Storage | Full Azure Storage connection string. Preferred for production — enables fresh SAS token generation per request. |
| `AZURE_STORAGE_SAS_URL` | Yes* | `""` | Blob Storage | Pre-generated SAS URL. Use for testing only. One of `CONNECTION_STRING` or `SAS_URL` must be set. |
| `CORS_ORIGINS` | No | `http://localhost:3000` | CORS middleware | Comma-separated list of allowed origins. Must include the frontend's public URL in production. Example: `https://screening.zillione.com.au` |
| `APP_BASE_URL` | No | `http://localhost:3000` | Sessions | Base URL used when constructing invite links. Must match the publicly accessible frontend URL. |
| `MAIL_SERVER` | No | `smtp.gmail.com` | Email | SMTP server hostname. |
| `MAIL_PORT` | No | `587` | Email | SMTP port (587 for STARTTLS, 465 for SSL). |
| `MAIL_USERNAME` | No | `""` | Email | SMTP username (email address). If empty, email sending is disabled. |
| `MAIL_PASSWORD` | No | `""` | Email | SMTP password or app password. |
| `MAIL_FROM` | No | `""` | Email | From address for invite emails. |

### Frontend Root (`.env` in monorepo root, for Docker build)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Yes (production) | `http://localhost:8000` | Backend API base URL. Baked into the Next.js bundle at Docker build time. Must match the publicly accessible backend URL. |

### Frontend Application (`.env.local` in `frontend/`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Yes (local dev) | — | Backend API base URL for local development. Not used in Docker builds. |

---

## 12. API Reference

All endpoints are served by the FastAPI backend on port 8000. The interactive documentation is available at `/docs` (Swagger UI) and `/redoc`.

### Authentication

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | None | Create a new reviewer account |
| `POST` | `/auth/login` | None | Login and receive a JWT |
| `GET` | `/auth/validate-invite/{token}` | None | Check invite validity; returns interview title + candidate name |
| `POST` | `/auth/claim-invite/{token}` | None | Exchange invite token for a candidate JWT + session ID |
| `GET` | `/auth/me` | Reviewer or Candidate | Return current user info |

### Interviews

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/interviews` | Reviewer | List all interview templates |
| `POST` | `/interviews` | Reviewer | Create a new interview with questions |
| `GET` | `/interviews/{id}` | Reviewer | Get a single interview with questions |
| `PUT` | `/interviews/{id}` | Reviewer | Update interview title or job description |
| `PUT` | `/interviews/{id}/questions` | Reviewer | Replace all questions (full replacement — deletes existing data) |

### Sessions

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/sessions` | Reviewer | Create a session (assign candidate to interview; send invite email) |
| `GET` | `/sessions` | Reviewer | List all sessions with status and candidate info |
| `GET` | `/sessions/compare` | Reviewer | Compare answers across sessions for a given `question_id` |
| `GET` | `/sessions/{id}` | Reviewer or Candidate* | Get full session detail: questions, answers, resume text, focus events |
| `POST` | `/sessions/{id}/start` | Candidate | Transition session from `pending` to `in_progress` |
| `POST` | `/sessions/{id}/submit` | Candidate | Submit the interview; triggers AI evaluation |
| `POST` | `/sessions/{id}/proctoring` | Candidate | Submit accumulated focus events |
| `POST` | `/sessions/{id}/resume` | Reviewer | Upload a PDF/TXT resume; extracts and stores text |
| `POST` | `/sessions/{id}/regenerate-invite` | Reviewer | Generate a new invite token; resets 7-day expiry |
| `POST` | `/sessions/{id}/snapshots` | Candidate | Upload a webcam snapshot JPEG |
| `GET` | `/sessions/{id}/snapshots` | Reviewer | List all snapshots for a session |
| `GET` | `/sessions/{id}/snapshots/{snap_id}` | Reviewer* | Redirect to SAS URL for a specific snapshot (JWT via `?token=` param) |

*Candidates can only access their own session. The snapshot endpoint requires the JWT as a query parameter (`?token=`) rather than a Bearer header because it is loaded as an `<img src>` URL.

### Answers

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/answers/{session_id}/{question_id}` | Candidate | Submit an audio answer; transcribes via STT; stores audio in blob |
| `GET` | `/answers/{session_id}/{question_id}/audio-url` | Reviewer | Get a 60-minute SAS URL for playback of a specific answer's audio |

### Evaluations

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/evaluations/{session_id}` | Reviewer | Get all evaluations (per-question + overall) for a session |
| `POST` | `/evaluations/{session_id}/re-evaluate` | Reviewer | Regenerate overall fit + resume alignment without re-scoring questions |
| `GET` | `/evaluations/{session_id}/report` | Reviewer | Download a PDF evaluation report |

### TTS

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/tts?text={text}&_token={jwt}` | Any valid JWT (query param) | Generate and stream MP3 audio for the given text |

The `_token` query parameter is used instead of a Bearer header because the browser's native `<audio>` element cannot set custom headers on audio source URLs.

### Health

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | None | Returns `{"status": "ok"}` — used for container health checks and uptime monitoring |

---

## 13. Frontend Route Structure

### Public Routes

| Route | File | Access | Description |
|---|---|---|---|
| `/` | `app/page.tsx` | Public | Root redirect — sends authenticated reviewers to `/dashboard`, others to `/login` |
| `/login` | `app/(auth)/login/page.tsx` | Public | Reviewer login form. Calls `POST /auth/login`. Stores JWT in `localStorage`, redirects to `/dashboard`. |
| `/register` | `app/(auth)/register/page.tsx` | Public | Reviewer registration form. Calls `POST /auth/register`. Currently open with no approval gate. |
| `/invite/[token]` | `app/invite/[token]/page.tsx` | Public | Candidate invite landing page. Validates token, shows interview title and candidate name, then redirects to claim flow. |

### Candidate Routes

| Route | File | Access | Description |
|---|---|---|---|
| `/interview/[sessionId]` | `app/interview/[sessionId]/page.tsx` | Candidate JWT | Main interview UI. Phases: intro → mic_test → meeting_room → done. Manages video stream, focus event logging, and snapshot capture. |

**Interview page phases:**
- `intro` — Welcome screen; shows interview title and begins camera setup. Triggered for `pending` sessions.
- `mic_test` — Microphone test; plays back a short recording. Triggered for `in_progress` sessions (returning candidates skip the intro and land here).
- `meeting_room` — Main interview loop: renders `MeetingRoom` component with question audio, recording, and confirmation flow.
- `done` — "Interview complete" screen. Clears JWT.

The `MeetingRoom` component (`frontend/components/interview/MeetingRoom.tsx`) drives the per-question flow: TTS playback → MediaRecorder recording → audio upload → transcript display → confirm/re-record.

### Reviewer Routes

| Route | File | Access | Description |
|---|---|---|---|
| `/dashboard` | `app/dashboard/page.tsx` | Reviewer JWT | Main dashboard. Lists all sessions grouped by status. Shows candidate name, interview title, status badge, invite URL controls (copy link, renew). |
| `/dashboard/interviews` | `app/dashboard/interviews/page.tsx` | Reviewer JWT | Interview template management. Lists all interviews with question counts. Link to edit. |
| `/dashboard/interviews/[id]` | `app/dashboard/interviews/[id]/page.tsx` | Reviewer JWT | Interview question editor. Inline add/remove/reorder questions. Calls `PUT /interviews/{id}/questions` on save. |
| `/dashboard/candidates/[sessionId]` | `app/dashboard/candidates/[sessionId]/page.tsx` | Reviewer JWT | Full candidate evaluation view. Shows overall fit, global scores, per-question breakdown, resume alignment, proctoring data, and snapshot gallery. Includes "↓ Download Report" and "Re-evaluate" buttons. |
| `/dashboard/candidates/compare` | `app/dashboard/candidates/compare/page.tsx` | Reviewer JWT | Side-by-side comparison of multiple candidates' answers to the same question. Currently hidden from navigation (page exists but is not linked from any UI element). |

---

## 14. Known Limitations & Pending Work

### Email Delivery Blocked

Invite emails are sent via SMTP (configured via `MAIL_SERVER`, `MAIL_USERNAME`, etc.). On the live VM, the configured SMTP credentials use a custom domain (`zillione.com.au`) with Resend as the provider. Email delivery to external addresses is currently blocked because the Resend domain verification for `zillione.com.au` has not been completed. Until the DNS TXT/CNAME records required by Resend are added and verified, all outbound emails will be silently dropped or bounced.

**Workaround:** Reviewers can copy the invite URL manually from the dashboard (the `invite_url` field is always shown) and share it via any channel.

### Reviewer Self-Registration is Open

Any person who navigates to `/register` can create a reviewer account with full access to all candidate data, evaluations, and session controls. There is no invite code, approval workflow, or email domain restriction.

**Planned fix:** Add an admin role or a registration gate (e.g. a secret registration code configured in `.env`).

### Invite Link Click Tracking Not Implemented

The design for tracking how many times a candidate's invite link has been opened (as a proctoring signal) has been specified in detail (stored in the project plan file) but has not yet been implemented. The feature would add:
- `invite_link_clicks` counter on `InterviewSession`
- `invite_active` boolean to disable links without deleting sessions
- Dashboard display of click counts
- Toggle button to activate/deactivate links

### nginx `proxy_read_timeout` Not Confirmed

The live nginx configuration needs `proxy_read_timeout 300s` to handle long-running evaluation calls (which can take 60–90 seconds for a 3-question interview when GPT-4o is under load). The default nginx `proxy_read_timeout` is 60 seconds. This is a solution architect task — access to the nginx config on the live VM is required.

### Compare Feature Hidden

The candidate comparison page (`/dashboard/candidates/compare`) exists and is functional at the code level but has been removed from the navigation. It can still be accessed by constructing the URL manually: `/dashboard/candidates/compare?interview_id={id}`.

### Token Expiry During Long Interviews

JWT tokens expire after `ACCESS_TOKEN_EXPIRE_MINUTES` (default 60 minutes). A candidate who takes longer than 60 minutes to complete an interview (e.g. pauses between questions) will find their token expired when they try to submit. The interview cannot be resumed after token expiry without a new invite link.

---

## 15. Troubleshooting Guide

### "Could not reach API" Error in the Browser

This generic error comes from `frontend/lib/api.ts` when a `fetch()` call throws a network error (i.e. the request never received a response). Causes and diagnosis:

**A. nginx 413 (audio upload too large)**  
*Symptoms:* Error appears specifically when submitting an answer (after recording), not on page load.  
*Diagnosis:* SSH to the live VM and run:
```bash
tail -f /var/log/nginx/access.log
```
Submit an answer and watch for a `413` status code on `POST /answers/...`.  
*Fix:* Add to the nginx server block for `screeningapis.zillione.com.au`:
```nginx
client_max_body_size 50M;
```
Then: `sudo nginx -t && sudo systemctl reload nginx`

**B. Backend container not running**  
*Diagnosis:*
```bash
docker compose ps          # check backend is "Up"
curl http://localhost:8000/health  # should return {"status":"ok"}
```
*Fix:* `docker compose up -d backend`

**C. CORS misconfiguration**  
*Symptoms:* Browser console shows "CORS error" or "No 'Access-Control-Allow-Origin' header".  
*Diagnosis:* Check `CORS_ORIGINS` in `backend/.env`:
```bash
grep CORS_ORIGINS /root/app/backend/.env
```
It must exactly match the frontend's origin (including protocol and no trailing slash).  
*Fix:* Update `CORS_ORIGINS`, then: `docker compose up -d --force-recreate backend`

**D. Wrong `NEXT_PUBLIC_API_URL` baked into frontend bundle**  
*Symptoms:* Network tab shows requests going to `localhost:8000` or the wrong domain.  
*Fix:* Rebuild the frontend with the correct URL:
```bash
# Edit /root/app/.env to set NEXT_PUBLIC_API_URL
docker compose build --no-cache frontend
docker compose up -d frontend
```

### FK Violation When Saving Interview Questions

**Error:** `ForeignKeyViolationError: insert or update on table "questions" violates foreign key constraint "answers_question_id_fkey"`  
**Cause:** Attempting to delete questions that still have dependent rows (answers, evaluations, or snapshots).  
**Fix:** This was resolved in `backend/app/routers/interviews.py` by deleting dependents before questions:
```python
db.query(Snapshot).filter(Snapshot.question_id.in_(q_ids)).delete(synchronize_session=False)
db.query(Evaluation).filter(Evaluation.question_id.in_(q_ids)).delete(synchronize_session=False)
db.query(Answer).filter(Answer.question_id.in_(q_ids)).delete(synchronize_session=False)
db.query(Question).filter(Question.interview_id == interview_id).delete()
```
If this error reappears, verify all three delete statements are present and running before the `Question` delete.

### PostgreSQL Authentication Failed

**Error:** `FATAL: Peer authentication failed for user "interview"`  
**Cause:** Connecting via Unix socket (default) when the OS user doesn't match the PostgreSQL user.  
**Fix:** Always use TCP with explicit host:
```bash
psql -U interview -d interview_screen -h 127.0.0.1
```

### Microphone/Camera Blocked in Browser

**Symptom:** Browser shows "Permission denied" for camera or microphone; the interview cannot proceed.

**Production (HTTPS):** The browser will prompt for camera/mic permission once. If the candidate clicked "Block", they must manually reset permissions:
- Chrome: Click the camera/lock icon in the address bar → Reset permissions

**Development (HTTP):** Chrome blocks `getUserMedia` on non-HTTPS origins except `localhost`. Accessing the dev VM at `http://20.120.15.238:3000` will fail for camera access.  
**Fix for dev VM testing:**
```
chrome://flags/#unsafely-treat-insecure-origin-as-secure
```
Add `http://20.120.15.238:3000` to the list, enable, relaunch Chrome.

### Invite Link Shows `localhost` in the URL

**Symptom:** Reviewer copies the invite link from the dashboard; the URL contains `http://localhost:3000` instead of the VM's IP or domain.  
**Cause:** `APP_BASE_URL` in `backend/.env` is set to `http://localhost:3000` (default), and the backend container was not restarted after changing it.  
**Fix:**
```bash
# 1. Edit the .env file:
sed -i 's|APP_BASE_URL=http://localhost:3000|APP_BASE_URL=http://20.120.15.238:3000|' /root/app/backend/.env

# 2. Force-recreate the backend container to pick up the new env:
docker compose up -d --force-recreate backend

# 3. Verify:
docker compose exec backend env | grep APP_BASE_URL
```

Note: Existing sessions that were created with the wrong `APP_BASE_URL` will still have the old URL in the generated invite links. Regenerating the invite (`POST /sessions/{id}/regenerate-invite`) will use the new `APP_BASE_URL`.

### Backend `.env` Change Not Taking Effect

**Symptom:** Changed a value in `backend/.env` but the backend is still using the old value.  
**Cause:** `docker compose restart` does NOT re-read `env_file`. The old environment is still active in the running container.  
**Fix:**
```bash
docker compose up -d --force-recreate backend
```

### Seed Script FK Violation

**Symptom:** `python seed_interviews.py` fails with a FK constraint error when trying to delete sessions.  
**Cause:** Snapshots reference sessions, and the seed script tries to delete sessions before snapshots.  
**Fix:** Delete in the correct order before running the seed:
```python
from app.models.snapshot import Snapshot
db.query(Snapshot).delete()
db.query(Evaluation).delete()
db.query(Answer).delete()
db.query(InterviewSession).delete()
db.query(Question).delete()
db.query(Interview).delete()
db.commit()
```
The current `seed_interviews.py` does not delete snapshots — run this inline Python first:
```bash
docker compose exec backend python -c "
from app.database import SessionLocal
from app.models.snapshot import Snapshot
from app.models.evaluation import Evaluation
from app.models.answer import Answer
from app.models.session import InterviewSession
from app.models.interview import Interview, Question
db = SessionLocal()
db.query(Snapshot).delete()
db.query(Evaluation).delete()
db.query(Answer).delete()
db.query(InterviewSession).delete()
db.query(Question).delete()
db.query(Interview).delete()
db.commit()
print('Cleared.')
db.close()
"
```

### Evaluation Takes Too Long / Request Times Out

**Symptom:** `POST /sessions/{id}/submit` times out, candidate sees an error.  
**Cause:** GPT-4o can take 60–90 seconds under load for a 3-question interview. nginx default `proxy_read_timeout` is 60 seconds.  
**Fix:** Add to the nginx API proxy config:
```nginx
proxy_read_timeout 300s;
```
Then: `sudo nginx -t && sudo systemctl reload nginx`  
Gunicorn is already configured with `--timeout 120` to handle long requests from the backend's side.

---

*This document was generated from the live codebase and infrastructure state as of June 2026.*  
*Maintainer: HRMS Engineering Team, Zillione*
