# Love Counter

A couple's shared love counter, designed in the iOS 26 "Liquid Glass" style.

- Create a pair and share a one-time invite link with your partner
- Each partner uploads their own photo
- Either partner can pick (and change) the start date of the relationship
- Live counter of years / months / days / hours / minutes / seconds together

## Stack

- **Backend** — FastAPI + SQLite (`backend/`), persisted under `backend/data/`
- **Frontend** — React + Vite + TypeScript (`frontend/`)

## Local development

Run the backend and the frontend in two terminals:

```bash
# Terminal 1 — API on :8000
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000

# Terminal 2 — web app on :5173 (proxies /api to :8000)
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173.

## Deployment

- Frontend: static build from `frontend/dist` (set `VITE_API_BASE` at build time to the deployed backend URL).
- Backend: any ASGI host — expects a writable volume at `backend/data/`.
