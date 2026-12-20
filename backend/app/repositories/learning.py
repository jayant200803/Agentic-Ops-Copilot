"""Edit-to-learn: reviewer corrections, grouped by the knowledge article the draft cited."""
import uuid

from app.core.embeddings import vector_literals
from app.db import database


def group_edits(edits: list[dict], articles: dict[str, dict]) -> tuple[list[dict], list[str]]:
    """edits: rows from pending_edits(); articles: {chunk id: {title, content}} that still exist.

    Returns (one entry per cited article with its edits, ids of edits that cite nothing usable).
    """
    grouped: dict[str, dict] = {}
    uncited = []
    for e in edits:
        cited = [c for c in dict.fromkeys(map(str, (e["payload"] or {}).get("sources") or [])) if c in articles]
        if not cited:
            uncited.append(str(e["id"]))
            continue
        entry = {"decision_id": str(e["id"]), "ticket_subject": e["ticket_subject"], "by": e["user_email"] or e["user_id"],
                 "original": e["payload"].get("reply_text") or e["payload"].get("note") or "",
                 "edited": (e["edited_payload"] or {}).get("reply_text") or (e["edited_payload"] or {}).get("note") or "",
                 "created_at": e["created_at"].isoformat()}
        for c in cited:
            g = grouped.setdefault(c, {"article_id": c, "title": articles[c]["title"], "content": articles[c]["content"], "edits": []})
            g["edits"].append(entry)
    return sorted(grouped.values(), key=lambda g: -len(g["edits"])), uncited


def pending_edits() -> list[dict]:
    return database.query(
        """
        select d.id, d.user_id, d.user_email, d.payload, d.edited_payload, d.created_at, t.subject as ticket_subject
        from decisions d left join tickets t on t.id = d.ticket_id
        where d.decision = 'edit' and d.learning is null
        order by d.created_at desc limit 200
        """
    )


def existing_articles(ids: list[str]) -> dict[str, dict]:
    valid = []
    for i in ids:
        try:
            valid.append(str(uuid.UUID(i)))
        except ValueError:
            pass
    rows = database.query("select id, title, content from knowledge_docs where id = any(%s::uuid[])", (valid,)) if valid else []
    return {str(r["id"]): {"title": r["title"], "content": r["content"]} for r in rows}


def overview() -> dict:
    edits = pending_edits()
    cited_ids = {str(c) for e in edits for c in (e["payload"] or {}).get("sources") or []}
    groups, uncited = group_edits(edits, existing_articles(list(cited_ids)))
    return {"articles": groups, "uncited": uncited}


def apply_revision(article_id: str, content: str, decision_ids: list[str]) -> bool:
    """Replace the article text and re-embed it, then mark the edits as learned. One transaction."""
    article = existing_articles([article_id]).get(article_id)
    if not article:
        return False
    vec = vector_literals([f"{article['title']}\n\n{content}"])[0]
    with database.pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("update knowledge_docs set content = %s, embedding = %s::vector where id = %s", (content, vec, article_id))
            cur.execute("update decisions set learning = 'applied' where id = any(%s::uuid[]) and decision = 'edit' and learning is null",
                        (decision_ids,))
        conn.commit()
    return True


def dismiss(decision_ids: list[str]) -> None:
    database.execute("update decisions set learning = 'dismissed' where id = any(%s::uuid[]) and decision = 'edit' and learning is null",
                     (decision_ids,))
