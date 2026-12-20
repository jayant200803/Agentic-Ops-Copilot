"""Who owns a conversation, and the human audit trail of approve/reject decisions."""
import json
import uuid

from app.db import database


def thread_owner(thread_id: str) -> str | None:
    rows = database.query("select user_id from thread_owners where thread_id = %s", (thread_id,))
    return rows[0]["user_id"] if rows else None


def claim_thread(thread_id: str, user_id: str) -> str:
    """Record the owner on first sight and return the owner (someone else's id if they got there first)."""
    database.execute("insert into thread_owners (thread_id, user_id) values (%s, %s) on conflict (thread_id) do nothing",
                     (thread_id, user_id))
    return thread_owner(thread_id)


def _uuid_or_none(value) -> str | None:
    try:
        return str(uuid.UUID(str(value)))
    except ValueError:
        return None


def _first_source(action: dict) -> str | None:
    sources = (action.get("args") or {}).get("sources") or []
    return _uuid_or_none(sources[0]) if sources else None


def set_awaiting(thread_id: str, awaiting: bool) -> None:
    database.execute("update thread_owners set awaiting = %s where thread_id = %s", (awaiting, thread_id))


def record_decisions(thread_id: str, user: dict, decisions: list[tuple[str, dict, dict | None]], auto: bool = False) -> None:
    """decisions: (approve|edit|reject, {name, args}, edited args or None), one per pending action.
    auto=True marks decisions made by an autonomy rule rather than a person."""
    with database.pool.connection() as conn:
        with conn.cursor() as cur:
            cur.executemany(
                "insert into decisions (thread_id, user_id, user_email, decision, action, ticket_id, payload, edited_payload, auto, article_id) "
                "values (%s, %s, %s, %s, %s, (select id from tickets where id = %s::uuid), %s, %s, %s, "
                "(select coalesce(doc_id, id) from knowledge_docs where id = %s::uuid))",
                [(thread_id, user["sub"], user.get("email"), verdict, action["name"],
                  _uuid_or_none((action.get("args") or {}).get("ticket_id")), json.dumps(action.get("args") or {}),
                  json.dumps(edited) if edited else None, auto, _first_source(action))
                 for verdict, action, edited in decisions],
            )
        conn.commit()


def list_activity(limit: int = 200) -> list[dict]:
    return database.query(
        """
        select d.id, d.decision, d.action, d.user_email, d.user_id, d.payload, d.edited_payload, d.auto, d.created_at,
               d.ticket_id, t.subject as ticket_subject
        from decisions d left join tickets t on t.id = d.ticket_id
        order by d.created_at desc
        limit %s
        """,
        (limit,),
    )
