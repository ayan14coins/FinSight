# FinSight Backend (FastAPI)

## What this is
Single-user FastAPI backend that:
- protects all endpoints with a single bearer token (`APP_API_KEY`)
- stores transactions/budgets/snapshots in Postgres (Supabase)
- caches dashboard snapshots in Redis (Upstash)
- optionally enriches transactions with an LLM (Groq) when `GROQ_API_KEY` is set

## Local run
1. Create `backend/.env` (copy from `.env.example`).
2. Install deps:
   - `pip install -r backend/requirements.txt`
3. Start:
   - `uvicorn app.main:app --reload --port 8000`

## Auth
Send header on every request:
`Authorization: Bearer <APP_API_KEY>`

## Endpoints
- `GET /health`
- `POST /transactions/ingest`
- `GET /transactions`
- `GET /dashboard/snapshot`
- `POST /dashboard/refresh`
