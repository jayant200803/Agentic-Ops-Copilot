"""Shadow mode API: start a backtest of the copilot on open tickets, and read the latest report."""
import asyncio

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.api.chat import _get_agent
from app.repositories import shadow as shadow_repo
from app.security.auth import get_current_user
from app.security.ratelimit import limiter
from app.services.shadow import execute, summarize

router = APIRouter(prefix="/api/shadow", tags=["shadow"])


class StartRun(BaseModel):
    count: int = Field(ge=3, le=30)


@router.post("", status_code=202)
@limiter.limit("4/hour")
async def start(body: StartRun, request: Request, user: dict = Depends(get_current_user)):
    if await run_in_threadpool(shadow_repo.running_run):
        raise HTTPException(status_code=409, detail="A backtest is already running. Wait for it to finish.")
    tickets = await run_in_threadpool(shadow_repo.sample_tickets, body.count)
    if len(tickets) < 3:
        raise HTTPException(status_code=422, detail="Need at least 3 open tickets to run a backtest.")
    agent = await _get_agent(request)
    run_id = await run_in_threadpool(shadow_repo.create_run, user.get("email") or user["sub"], len(tickets))
    task = asyncio.create_task(execute(agent, run_id, tickets))
    tasks = getattr(request.app.state, "shadow_tasks", None)
    if tasks is None:
        tasks = request.app.state.shadow_tasks = set()
    tasks.add(task)                                                              # keep a reference so it isn't garbage-collected
    task.add_done_callback(tasks.discard)
    return {"run_id": run_id, "tickets": len(tickets)}


@router.get("/latest")
def latest(user: dict = Depends(get_current_user)):
    found = shadow_repo.latest_run()
    if not found:
        return None
    run, results = found["run"], found["results"]
    return {
        "run": {"id": str(run["id"]), "status": run["status"], "requested": run["requested"], "started_by": run["started_by"],
                "created_at": run["created_at"].isoformat()},
        "results": [{**r, "ticket_id": str(r["ticket_id"]) if r["ticket_id"] else None} for r in results],
        "summary": summarize(results),
    }
