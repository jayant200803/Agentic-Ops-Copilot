"""One approval, many tickets: group look-alike open tickets, draft ONE reply, send it to each customer.

Every ticket still gets its own audit row, its own email, and its own status change.
"""
import asyncio
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.agent.llm import build_model
from app.core.bulk import MAX_SIZE, cluster, greeting_problem, personalize
from app.core.embeddings import embed
from app.repositories import audit, autonomy, knowledge as knowledge_repo, tickets as tickets_repo
from app.security.auth import get_current_user
from app.security.ratelimit import limiter
from app.services.replies import send_reply

router = APIRouter(prefix="/api/clusters", tags=["clusters"])

DRAFT_PROMPT = (
    "You write ONE reply that will be sent to several customers who raised the same kind of request. "
    "Start with exactly 'Hi {name},' (the literal text {name}; never use a real customer name). "
    "Base every fact on the ARTICLES below. If they do not cover the request, say a specialist will follow up; do not invent policy. "
    "Use no other placeholders. Keep it short and friendly. Sign off as 'Support Team'. Reply with the email text only."
)
MIN_SCORE = 0.35          # below this an article is not really about the request


class Group(BaseModel):
    ticket_ids: list[uuid.UUID] = Field(min_length=2, max_length=MAX_SIZE)


class BulkSend(Group):
    reply_text: str = Field(min_length=1, max_length=5000)
    original_text: str | None = Field(default=None, max_length=5000)   # the draft as generated, to record an edit
    source_ids: list[str] = Field(default_factory=list, max_length=10)


@router.get("")
async def clusters(user: dict = Depends(get_current_user)):
    rows = await run_in_threadpool(tickets_repo.open_tickets)
    vectors = await run_in_threadpool(embed, [f"{r['subject']}. {r['body']}" for r in rows])
    return [
        {"id": str(rows[g[0]]["id"]), "label": rows[g[0]]["subject"], "size": len(g),
         "tickets": [{"id": str(rows[i]["id"]), "subject": rows[i]["subject"], "body": rows[i]["body"], "customer": rows[i]["customer_name"]} for i in g]}
        for g in cluster(vectors)
    ]


def _tickets(ids: list[uuid.UUID]) -> list[dict]:
    found = {str(t["id"]): t for t in tickets_repo.get_tickets_with_customers([str(i) for i in ids])}
    ordered = [found[str(i)] for i in ids if str(i) in found]
    if len(ordered) != len(ids):
        raise HTTPException(status_code=404, detail="Some tickets no longer exist. Reload the page.")
    return ordered


@router.post("/draft")
@limiter.limit("10/minute")
async def draft(group: Group, request: Request, user: dict = Depends(get_current_user)):
    tickets = await run_in_threadpool(_tickets, group.ticket_ids)
    rep = tickets[0]
    hits = [h for h in await run_in_threadpool(knowledge_repo.search_knowledge, f"{rep['subject']}. {rep['body']}", 3) if h["score"] >= MIN_SCORE]
    articles = "\n\n".join(f"[{h['title']}]\n{h['snippet']}" for h in hits) or "(no relevant article found)"
    reply = await build_model().ainvoke([
        ("system", DRAFT_PROMPT),
        ("user", f"REQUEST (example): {rep['subject']}. {rep['body']}\n\nARTICLES:\n{articles}"),
    ])
    return {"reply_text": str(reply.content).strip(), "unsourced": not hits,
            "sources": [{"id": str(h["id"]), "title": h["title"], "snippet": h["snippet"]} for h in hits]}


@router.post("/send")
@limiter.limit("6/minute")
async def send(body: BulkSend, request: Request, user: dict = Depends(get_current_user)):
    tickets = await run_in_threadpool(_tickets, body.ticket_ids)
    problem = greeting_problem(body.reply_text, [t["customer_name"] for t in tickets])
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    open_ones = [t for t in tickets if t["status"] == "open"]          # never re-send to a ticket someone already answered
    if len(open_ones) < 1:
        raise HTTPException(status_code=409, detail="None of these tickets are open any more.")

    # The client names the articles the draft was based on: keep only ones that really exist.
    source_ids = list(await run_in_threadpool(autonomy.document_ids, body.source_ids))

    # Audit trail first: one decision per ticket, recording an edit if the reviewer changed the draft.
    original = body.original_text if body.original_text is not None else body.reply_text
    rows = []
    for t in open_ones:
        action = {"name": "draft_reply", "args": {"ticket_id": str(t["id"]), "reply_text": original, "sources": source_ids}}
        changed = body.reply_text.strip() != original.strip()
        rows.append(("edit" if changed else "approve", action,
                     {**action["args"], "reply_text": body.reply_text} if changed else None))
    await run_in_threadpool(audit.record_decisions, f"bulk-{uuid.uuid4()}", user, rows)

    gate = asyncio.Semaphore(5)

    async def one(t: dict) -> dict:
        async with gate:
            payload, _ = await send_reply(str(t["id"]), personalize(body.reply_text, t["customer_name"]), source_ids)
            return {"ticket_id": str(t["id"]), "delivery": payload["delivery"]}

    results = await asyncio.gather(*(one(t) for t in open_ones))
    return {"sent": len(results), "skipped": len(tickets) - len(open_ones), "results": results}
