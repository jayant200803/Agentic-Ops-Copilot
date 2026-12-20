"""Opt-in retention: delete conversation memory older than N days.

Scope: the agent's saved conversations (LangGraph checkpoint tables, which hold message text) and the
ownership rows. Conversations still waiting for a human decision are never deleted. The audit trail
(decisions, actions_log) is deliberately kept: it is the record of who approved what.
"""
from app.db import database

CHECKPOINT_TABLES = ("checkpoint_writes", "checkpoint_blobs", "checkpoints")


def purge(days: int) -> dict[str, int]:
    if days <= 0:
        return {}
    old = [r["thread_id"] for r in database.query(
        "select thread_id from thread_owners where created_at < now() - make_interval(days => %s) and not awaiting", (days,))]
    if not old:
        return {"threads": 0}
    deleted = {}
    with database.pool.connection() as conn:
        with conn.cursor() as cur:
            for table in CHECKPOINT_TABLES:
                cur.execute(f"delete from {table} where thread_id = any(%s)", (old,))     # fixed table names, not user input
                deleted[table] = cur.rowcount
            cur.execute("delete from thread_owners where thread_id = any(%s)", (old,))
            deleted["threads"] = cur.rowcount
        conn.commit()
    return deleted
