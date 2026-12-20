"""Shadow mode: let the copilot work through real tickets WITHOUT acting, and report what it would have done.

Each ticket runs only up to the approval pause. Nothing is resumed, sent, approved or logged as a decision,
and the temporary conversation is deleted afterwards. A result is "correct" only where we know the right
answer (the demo tickets, whose subject names the article that should be used); otherwise `correct` stays None.
"""
import asyncio
import logging
import time
import uuid

from starlette.concurrency import run_in_threadpool

from app.core.approvals import pending_actions
from app.core.sources import retrieved_from_messages
from app.repositories import autonomy, shadow as shadow_repo

log = logging.getLogger(__name__)
TIMEOUT_SECONDS = 120
RETRIES = 2                 # on a rate limit: wait, then try again


def is_daily_limit(error: Exception) -> bool:
    """True for a provider's per-day cap (e.g. Groq's 'requests per day (RPD)'), which retrying can't fix."""
    text = str(error).lower()
    return "429" in text and ("per day" in text or "(rpd)" in text or "(tpd)" in text)


def expected_source(subject: str) -> str:
    """Demo tickets are named after the intent of the article that answers them: 'Track order' -> bitext:track_order."""
    return "bitext:" + subject.strip().lower().replace(" ", "_")


def classify(pending: list[dict], retrieved: dict[str, dict], cited_documents: set[str], expected_document: str | None) -> dict:
    """What a finished (paused) run amounts to. Pure, so it can be tested without an LLM."""
    reply = next((a for a in pending if a["name"] == "draft_reply"), None)
    if reply is None:
        if pending:
            return {"outcome": "proposed_followup", "sourced": False, "correct": None, "detail": "Proposed a follow-up note instead of a reply."}
        return {"outcome": "no_action", "sourced": False, "correct": None, "detail": "Did not propose an action."}
    cited = [str(c) for c in (reply.get("args") or {}).get("sources") or []]
    sourced = any(c in retrieved for c in cited)
    correct = (expected_document in cited_documents) if expected_document else None
    detail = "Cited: " + ", ".join(retrieved[c]["title"] for c in cited if c in retrieved) if sourced else "Drafted a reply but cited no real article."
    return {"outcome": "proposed_reply", "sourced": sourced, "correct": correct, "detail": detail}


def summarize(results: list[dict]) -> dict:
    """Counts only. Every number is paired with its definition by the caller, never shown bare."""
    replies = [r for r in results if r["outcome"] == "proposed_reply"]
    known = [r for r in results if r["correct"] is not None]
    return {
        "total": len(results),
        "proposed_reply": len(replies),
        "sourced": sum(1 for r in replies if r["sourced"]),
        "with_ground_truth": len(known),
        "matched_expected_article": sum(1 for r in known if r["correct"]),
        "no_action": sum(1 for r in results if r["outcome"] == "no_action"),
        "followups": sum(1 for r in results if r["outcome"] == "proposed_followup"),
        "errors": sum(1 for r in results if r["outcome"] == "error"),
        "needs_attention": sum(1 for r in results if r["outcome"] != "proposed_reply" or not r["sourced"]),
    }


async def _run_one(agent, ticket: dict) -> dict:
    thread = f"shadow-{uuid.uuid4()}"
    config = {"configurable": {"thread_id": thread}}
    try:
        result = await agent.ainvoke({"messages": [{"role": "user", "content": f"Investigate ticket {ticket['id']} and propose a fix."}]}, config)
        pending = pending_actions(await agent.aget_state(config))
        retrieved = retrieved_from_messages(result["messages"])
        cited = [str(c) for a in pending for c in (a.get("args") or {}).get("sources") or [] if str(c) in retrieved]
        documents = set((await run_in_threadpool(autonomy.document_ids, cited)).values()) if cited else set()
        expected = await run_in_threadpool(shadow_repo.expected_document, expected_source(ticket["subject"]))
        return classify(pending, retrieved, documents, expected)
    finally:
        saver = getattr(agent, "checkpointer", None)
        if saver is not None:
            await saver.adelete_thread(thread)          # a shadow conversation must not outlive its run


async def execute(agent, run_id: str, tickets: list[dict]) -> None:
    """One ticket at a time (gentle on rate limits). Each result is saved as it finishes, so a partial run is still a report."""
    status = "done"
    out_of_quota = False
    try:
        for ticket in tickets:
            started = time.monotonic()
            result = {"outcome": "error", "sourced": False, "correct": None, "detail": "Unknown error."}
            for attempt in range(RETRIES + 1):
                try:
                    result = await asyncio.wait_for(_run_one(agent, ticket), TIMEOUT_SECONDS)
                    break
                except Exception as e:
                    if is_daily_limit(e):                      # waiting won't help: stop instead of failing every remaining ticket
                        result = {"outcome": "error", "sourced": False, "correct": None,
                                  "detail": "Daily AI request limit reached. The run stopped here; try again later or on a higher plan."}
                        out_of_quota = True
                        break
                    busy = "429" in str(e) or "rate limit" in str(e).lower()
                    if busy and attempt < RETRIES:
                        await asyncio.sleep(20 * (attempt + 1))
                        continue
                    log.exception("shadow run failed for ticket %s", ticket["id"])
                    result = {"outcome": "error", "sourced": False, "correct": None,
                              "detail": "The AI service was busy." if busy else "The run failed."}
                    break
            await run_in_threadpool(shadow_repo.add_result, run_id, ticket, result, round(time.monotonic() - started, 1))
            if out_of_quota:
                status = "interrupted"
                break
    except asyncio.CancelledError:
        status = "interrupted"
        raise
    except Exception:
        log.exception("shadow run crashed")
        status = "interrupted"
    finally:
        await run_in_threadpool(shadow_repo.finish_run, run_id, status)
