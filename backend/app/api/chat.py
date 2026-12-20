"""Streaming chat + approval endpoints.

Flow with human-in-the-loop:
  POST /api/chat         -> run the agent, stream tokens + tool events.
                            If it proposes a write action, it PAUSES and we emit
                            {type:"approval_required", thread_id, actions:[...]}.
  POST /api/chat/resume  -> human's decision (approve/reject) resumes the paused
                            run on the same thread_id and streams the continuation.

Event shapes (stable contract for the frontend):
  {type:"thread", thread_id}              first, so the client can resume later
  {type:"token", text}                    a chunk of the answer
  {type:"tool_start"/"tool_end", ...}     a tool call happening
  {type:"approval_required", thread_id, actions:[{name,args,description}]}
  {type:"done"} | {type:"error", message}
"""
import json
import logging
import uuid
from typing import Literal
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse
from langgraph.types import Command

from app.agent.graph import build_agent
from app.core.config import settings
from app.observability.langfuse import build_langfuse_handler
from app.core.approvals import pending_actions as _pending_actions
from app.core.approvals import resolve_decisions
from app.core.sources import attach_sources, parse_hits
from app.repositories import audit, autonomy
from app.security.auth import get_current_user
from app.security.injection import validate_user_message
from app.security.ratelimit import limiter

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["chat"])

async def _claim_thread(thread_id: str, user: dict, *, must_exist: bool = False) -> None:
    """Only the user who started a conversation may continue it (and approve its actions)."""
    owner = await run_in_threadpool(audit.thread_owner, thread_id)
    if owner is None:
        if must_exist:
            raise HTTPException(status_code=404, detail="Unknown thread.")
        owner = await run_in_threadpool(audit.claim_thread, thread_id, user["sub"])
    if owner != user["sub"]:
        raise HTTPException(status_code=403, detail="Not your thread.")


class ChatRequest(BaseModel):
    message: str
    thread_id: str | None = None


class Decision(BaseModel):
    type: Literal["approve", "edit", "reject"]
    edited_text: str | None = None      # for "edit": the new text of the one editable field
    message: str | None = None


class ResumeRequest(BaseModel):
    thread_id: str
    decisions: list[Decision]


async def _get_agent(request: Request):
    if not hasattr(request.app.state, "agent"):
        request.app.state.agent = await build_agent()
        request.app.state.langfuse = build_langfuse_handler()  # None if keys absent
    return request.app.state.agent


def _tool_output(out) -> str:
    """The tool's text only (one block per result, separated by '---'), not the framework's object dump."""
    content = getattr(out, "content", out)
    if isinstance(content, list):
        return "\n---\n".join(b.get("text", "") if isinstance(b, dict) else str(b) for b in content)
    return str(content)


async def _run(agent, inputs, thread_id: str, handler=None) -> AsyncIterator[dict]:
    """Stream one run (fresh message OR a resume) and finish by reporting whether
    the agent paused for approval or completed."""
    config: dict = {"configurable": {"thread_id": thread_id}}
    if handler is not None:
        # One Langfuse trace per run; group all runs of a chat under the thread_id.
        config["callbacks"] = [handler]
        config["metadata"] = {"langfuse_session_id": thread_id}
    retrieved: dict[str, dict] = {}
    try:
        async for ev in agent.astream_events(inputs, config=config, version="v2"):
            kind = ev["event"]
            if kind == "on_chat_model_stream":
                text = getattr(ev["data"]["chunk"], "content", "") or ""
                if text:
                    yield {"data": json.dumps({"type": "token", "text": text})}
            elif kind == "on_tool_start":
                yield {"data": json.dumps(
                    {"type": "tool_start", "name": ev["name"], "args": ev["data"].get("input")})}
            elif kind == "on_tool_end":
                out = _tool_output(ev["data"].get("output"))
                if ev["name"] == "search_knowledge":
                    retrieved.update(parse_hits(out))          # the only articles a reply may legitimately cite
                yield {"data": json.dumps({"type": "tool_end", "name": ev["name"], "output": out})}

        # After the stream drains, did the agent pause at an approval interrupt?
        actions = attach_sources(_pending_actions(await agent.aget_state(config)), retrieved)
        if actions:
            yield {"data": json.dumps(
                {"type": "approval_required", "thread_id": thread_id, "actions": actions})}
        else:
            yield {"data": json.dumps({"type": "done"})}
    except Exception as e:
        log.exception("agent run failed")
        busy = "429" in str(e) or "rate limit" in str(e).lower()
        message = ("The AI service is busy right now. This demo runs on a free AI plan with a daily limit, so please try again in a minute, or later today." if busy
                   else "Something went wrong while working on this. Please try again.")
        yield {"data": json.dumps({"type": "error", "message": message})}


MAX_AUTO_STEPS = 3      # a run may auto-approve at most this many times in a row


async def _stream(agent, inputs, thread_id: str, handler=None) -> AsyncIterator[dict]:
    """_run, plus earned autonomy: if every action the agent paused on is covered by a rule a person
    switched on (and the draft cites a real article), approve it here instead of asking."""
    for step in range(MAX_AUTO_STEPS + 1):
        held = None
        async for ev in _run(agent, inputs, thread_id, handler):
            data = json.loads(ev["data"])
            if data["type"] == "approval_required":
                held = data                       # decide below whether a human must see this
            else:
                yield ev
        if held is None:
            return
        actions = held["actions"]
        rules = await run_in_threadpool(autonomy.enabled_rules)
        cited = [str(s["id"]) for a in actions for s in (a.get("sources") or [])]
        document_of = await run_in_threadpool(autonomy.document_ids, cited)
        if step >= MAX_AUTO_STEPS or not autonomy.all_covered(actions, set(rules), document_of):
            await run_in_threadpool(audit.set_awaiting, thread_id, True)     # retention must not delete this thread
            yield {"data": json.dumps(held)}      # a person decides
            return
        rule = rules[(actions[0]["name"], document_of[str(actions[0]["sources"][0]["id"])])]
        who = {"sub": f"rule:{actions[0]['name']}", "email": f"auto-approved (rule enabled by {rule['enabled_by']})"}
        await run_in_threadpool(audit.record_decisions, thread_id, who, [("approve", a, None) for a in actions], True)
        yield {"data": json.dumps({"type": "auto_approved", "actions": [a["name"] for a in actions],
                                   "titles": [a["sources"][0]["title"] for a in actions], "enabled_by": rule["enabled_by"]})}
        inputs = Command(resume={"decisions": [{"type": "approve"} for _ in actions]})


@router.post("/chat")
@limiter.limit(settings.rate_limit)
async def chat(req: ChatRequest, request: Request, user: dict = Depends(get_current_user)):
    # Input validation + prompt-injection guard before any agent work.
    message = validate_user_message(req.message, settings.max_message_chars)
    agent = await _get_agent(request)
    thread_id = req.thread_id or str(uuid.uuid4())
    await _claim_thread(thread_id, user)

    handler = request.app.state.langfuse

    async def gen():
        yield {"data": json.dumps({"type": "thread", "thread_id": thread_id})}
        async for ev in _stream(agent, {"messages": [{"role": "user", "content": message}]}, thread_id, handler):
            yield ev

    return EventSourceResponse(gen())


@router.post("/chat/resume")
@limiter.limit(settings.rate_limit)
async def resume(req: ResumeRequest, request: Request, user: dict = Depends(get_current_user)):
    await _claim_thread(req.thread_id, user, must_exist=True)
    agent = await _get_agent(request)
    handler = request.app.state.langfuse

    pending = _pending_actions(await agent.aget_state({"configurable": {"thread_id": req.thread_id}}))
    if not pending:
        raise HTTPException(status_code=409, detail="Nothing is waiting for approval on this thread.")
    try:
        agent_decisions, audit_rows = resolve_decisions(pending, [d.model_dump() for d in req.decisions])
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    # Audit trail: record who decided what (and any edit), before anything runs.
    await run_in_threadpool(audit.record_decisions, req.thread_id, user, audit_rows)
    await run_in_threadpool(audit.set_awaiting, req.thread_id, False)

    async def gen():
        async for ev in _stream(agent, Command(resume={"decisions": agent_decisions}), req.thread_id, handler):
            yield ev

    return EventSourceResponse(gen())
