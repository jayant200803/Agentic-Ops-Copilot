"""FastAPI entrypoint, with the MCP server mounted at /mcp.

The lifespan is the key bit: FastAPI does NOT run a mounted sub-app's lifespan
automatically, so we run the MCP session manager ourselves here. Skip this and
you get 'Task group is not initialized' the moment a client connects.
"""
import contextlib
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.core.startup_checks import config_problems
from app.db.lockdown import lock_down
from app.security.mcp_guard import RequireSecret
from app.security.ratelimit import limiter

from app.core.config import settings
from app.db.database import pool
from app.mcp.server import mcp
from app.api.chat import router as chat_router
from app.api.contact import router as contact_router
from app.api.tickets import router as tickets_router
from app.api.knowledge import router as knowledge_router
from app.api.activity import router as activity_router
from app.api.learning import router as learning_router
from app.api.autonomy import router as autonomy_router
from app.api.clusters import router as clusters_router
from app.api.shadow import router as shadow_router
from app.repositories import knowledge as knowledge_repo, retention, shadow as shadow_repo


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    if problems := config_problems(settings):    # fail loudly instead of running open
        raise RuntimeError("Unsafe configuration: " + " ".join(problems))
    pool.open()                          # open the DB pool on startup
    lock_down()                          # RLS on every public table (see app/db/lockdown.py)
    try:
        knowledge_repo.backfill_embeddings()   # embed any docs that have no vector yet
        shadow_repo.mark_stale_runs()          # a backtest cut off by the last shutdown can never finish
    except Exception:
        logging.getLogger(__name__).exception("embedding backfill skipped")
    try:
        if settings.retention_days > 0:           # opt-in: see app/repositories/retention.py
            retention.purge(settings.retention_days)
    except Exception:
        logging.getLogger(__name__).exception("retention purge skipped")
    async with mcp.session_manager.run():  # start the MCP session manager
        yield
    pool.close()                         # clean up on shutdown


# The interactive API docs are for development; a public server does not advertise its routes.
_docs = None if settings.app_env.lower() == "production" else "/docs"
app = FastAPI(title="Agentic Ops Copilot", version="0.4.0", lifespan=lifespan,
              docs_url=_docs, redoc_url=None, openapi_url="/openapi.json" if _docs else None)

# Register the rate limiter + its 429 handler.
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Allow the frontend (different origin: Vite dev server, or Vercel in prod) to
# call the API. Browsers block cross-origin requests otherwise.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount the MCP server. Clients (our agent, other MCP clients) connect to /mcp.
app.mount("/mcp", RequireSecret(mcp.streamable_http_app(), settings.mcp_secret))
app.include_router(chat_router)
app.include_router(contact_router)
app.include_router(tickets_router)
app.include_router(knowledge_router)
app.include_router(activity_router)
app.include_router(learning_router)
app.include_router(autonomy_router)
app.include_router(clusters_router)
app.include_router(shadow_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "env": settings.app_env}


@app.get("/health/deep")
def health_deep() -> dict:
    """Also touches the database: a monitor pinging this keeps a free Supabase project awake and shows when it is not."""
    from fastapi import HTTPException
    from app.db import database
    try:
        database.query("select 1")
    except Exception:
        raise HTTPException(status_code=503, detail="database unreachable")
    return {"status": "ok", "database": "ok"}
