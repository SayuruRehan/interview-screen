# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AI-powered async interview screening tool. Candidates complete voice interviews (bot speaks questions via TTS, candidate records answers which are transcribed via STT). Reviewers see transcripts, per-question AI scores, and an overall fit recommendation.

## Architecture

Two-service monorepo:

- `backend/` — FastAPI (Python) REST API
- `frontend/` — Next.js 14 (TypeScript, App Router)
- PostgreSQL database managed via SQLAlchemy + Alembic migrations

**Request flow:**
1. Candidate browser → Next.js frontend → FastAPI backend
2. FastAPI calls Azure `insightbot7738904955` (`gpt-4o-mini-tts`) to generate question audio → returned to browser as MP3
3. Candidate records answer → audio blob POSTed to FastAPI → Azure `insightbot7738904955` (`gpt-4o-mini-transcribe`) transcribes → transcript returned
4. On session submit → FastAPI calls Azure `aitestnew` (`gpt-4o`) to score each answer and produce an overall fit recommendation
5. Results stored in PostgreSQL, surfaced on reviewer dashboard

## Dev Commands

### Backend
```bash
cd backend
python -m venv .venv && .venv\Scripts\activate   # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload                      # dev server on :8000
python -m alembic upgrade head                               # apply migrations
python -m alembic revision --autogenerate -m "description"  # generate new migration
pytest                                             # run all tests
pytest tests/test_auth.py::test_login             # run single test
```

### Frontend
```bash
cd frontend
npm install
npm run dev        # dev server on :3000
npm run build
npm run lint
```

### Database (local dev)
```bash
docker compose up -d postgres   # starts PostgreSQL on :5432
```

## Key Services (`backend/app/services/`)

- `tts.py` — Azure `insightbot7738904955` / `gpt-4o-mini-tts`; `text_to_audio(text: str) -> bytes`
- `stt.py` — Azure `insightbot7738904955` / `gpt-4o-mini-transcribe`; `transcribe(audio: bytes) -> str`
- `evaluator.py` — Azure `aitestnew` / `gpt-4o`; `score_answer(...) -> {score, reasoning}` and `overall_fit(...) -> {overall_fit, recommendation}`

## Auth

JWT-based with two roles: `reviewer` and `candidate`. Roles are enforced via FastAPI dependencies in `backend/app/dependencies.py` (`require_reviewer`, `get_current_user`). Tokens stored in `httpOnly` cookies on the frontend.

## Environment Variables

Backend (`.env`):
```
DATABASE_URL=postgresql+psycopg://interview:interview@localhost:5432/interview_screen
SECRET_KEY=...

# insightbot7738904955 — TTS + STT
AZURE_SPEECH_ENDPOINT=https://insightbot7738904955.cognitiveservices.azure.com/
AZURE_SPEECH_API_KEY=<your-key>
AZURE_TTS_DEPLOYMENT=gpt-4o-mini-tts
AZURE_STT_DEPLOYMENT=gpt-4o-mini-transcribe

# aitestnew — GPT-4o evaluation
AZURE_EVAL_ENDPOINT=https://aitestnew.openai.azure.com/
AZURE_EVAL_API_KEY=<your-key>
AZURE_EVAL_DEPLOYMENT=gpt-4o
```

Frontend (`.env.local`):
```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Data Model (key relationships)

```
users (role: reviewer|candidate)
  └── interviews (created by reviewer) → questions (ordered)
        └── sessions (interview + candidate pairing)
              ├── answers (one per question: transcript + audio_path)
              └── evaluations (one per question + one overall)
```

## Evaluation Prompts

Prompts sent to Azure Foundry are defined in `backend/app/services/evaluator.py`. Per-question prompt returns `{"score": 1-10, "reasoning": "..."}`. Overall prompt returns `{"overall_fit": "strong"|"maybe"|"not_a_fit", "recommendation": "..."}`. Always parse as JSON — if parsing fails, store raw text and log a warning.

## Frontend Route Structure

- `/login`, `/register` — public auth pages
- `/interview/[sessionId]` — candidate interview UI (question → record → confirm loop)
- `/dashboard` — reviewer: all sessions with status + fit badges
- `/dashboard/interviews/[id]` — edit interview questions
- `/dashboard/candidates/[sessionId]` — per-candidate full results
- `/dashboard/candidates/compare` — side-by-side question comparison across candidates
