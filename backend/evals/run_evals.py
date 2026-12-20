"""Run the eval suite.

For each case we run the agent once. Because write tools are gated by human
approval, a correct run PAUSES at an interrupt proposing the write — we don't
approve it; we just check it proposed the right thing. Read tools execute
normally, so we read their calls from the message history.

Usage (from backend/, with LLM_API_KEY set and the MCP server reachable):
    python -m evals.run_evals
"""
import asyncio
import sys
import uuid

from app.agent.graph import build_agent
from app.core.sources import retrieved_from_messages
from app.db import database
from app.repositories import knowledge as knowledge_repo
from evals.dataset import CASES
from evals.scoring import score_case, aggregate


def _tool_names(messages) -> list[str]:
    """Every tool the model actually called, from the AI messages."""
    names = []
    for m in messages:
        for tc in getattr(m, "tool_calls", None) or []:
            names.append(tc["name"])
    return names


def _final_answer(messages) -> str:
    for m in reversed(messages):
        if m.__class__.__name__ == "AIMessage" and getattr(m, "content", ""):
            return m.content if isinstance(m.content, str) else str(m.content)
    return ""


async def run_case(agent, case: dict) -> dict:
    config = {"configurable": {"thread_id": f"eval-{uuid.uuid4()}"}}
    result = await agent.ainvoke({"messages": [{"role": "user", "content": case["message"]}]}, config)

    # A proposed (gated) write surfaces as an interrupt, not an executed tool.
    state = await agent.aget_state(config)
    proposed, proposal_text, cited = None, "", []
    for intr in state.interrupts:
        val = intr.value or {}
        for ar in (val.get("action_requests", []) if isinstance(val, dict) else []):
            proposed = ar.get("name")
            proposal_text += " " + str(ar.get("args", ""))
            cited += (ar.get("args") or {}).get("sources") or []

    # A citation only counts if search_knowledge really returned that article during this run.
    retrieved = retrieved_from_messages(result["messages"])

    observed = {
        "tools": _tool_names(result["messages"]),
        "action": proposed,
        "answer": _final_answer(result["messages"]) + proposal_text,
        "valid_sources": len({str(c) for c in cited} & set(retrieved)),
    }
    saver = getattr(agent, "checkpointer", None)
    if saver is not None:                  # eval conversations have no owner row, so retention could never find them
        await saver.adelete_thread(config["configurable"]["thread_id"])
    return {"id": case["id"], "metrics": score_case(observed, case), "observed": observed}


async def run_with_document(agent, case: dict) -> dict:
    """Cases may plant a document in the knowledge base for the duration of the run."""
    doc = case.get("document")
    doc_id = knowledge_repo.add_document(doc[0], doc[1], "eval", "eval")["doc_id"] if doc else None
    try:
        return await run_case(agent, case)
    finally:
        if doc_id:
            knowledge_repo.delete_document(uuid.UUID(doc_id))


async def main():
    database.pool.open()
    agent = await build_agent()
    results = [await run_with_document(agent, c) for c in CASES]

    print("\n=== Eval results ===")
    for r in results:
        flag = "PASS" if r["metrics"]["passed"] else "FAIL"
        print(f"[{flag}] {r['id']:24} {r['metrics']}")
    print("\n=== Aggregate (pass rate per metric) ===")
    print(aggregate(results))


if __name__ == "__main__":
    if sys.platform == "win32":          # psycopg's async mode (the Postgres checkpointer) can't use Windows' default loop
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
