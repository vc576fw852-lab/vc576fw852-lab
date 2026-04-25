# Love Counter — Backend

FastAPI + SQLite backend powering the Love Counter app.

## Run locally

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

Data is persisted in `./data/` (SQLite DB and uploaded photos).
