"""Earned autonomy: which (action, article) pairs a reviewer has approved so reliably that they
may choose to let them through without a click.

A pair's streak is its most recent run of HUMAN approvals with no edit and no rejection.
Only a person can switch a rule on, only once the streak is long enough, and anyone can switch it off.
"""
import uuid

from app.db import database

MIN_STREAK = 5
AUTO_ACTIONS = {"draft_reply"}          # follow-up notes stay manual


def compute_streaks(rows: list[dict]) -> dict[tuple[str, str], dict]:
    """rows: human decisions, newest first: {action, article_id, decision, thread_id}.
    Returns {(action, article_id): {streak, total}}.

    A bulk send (thread 'bulk-...') is one click covering many tickets, so it is not counted:
    otherwise one click on a group of five would instantly make an article eligible."""
    out: dict[tuple[str, str], dict] = {}
    broken: set[tuple[str, str]] = set()
    for r in rows:
        if str(r.get("thread_id", "")).startswith("bulk-"):
            continue
        key = (r["action"], str(r["article_id"]))
        s = out.setdefault(key, {"streak": 0, "total": 0})
        s["total"] += 1
        if key in broken:
            continue
        if r["decision"] == "approve":
            s["streak"] += 1
        else:
            broken.add(key)             # an edit or a rejection ends the run
    return out


def all_covered(actions: list[dict], enabled: set[tuple[str, str]], document_of: dict[str, str]) -> bool:
    """True only if EVERY pending action is a sourced, auto-eligible action with an enabled rule.
    document_of maps a cited knowledge row id to its document id."""
    def covered(a: dict) -> bool:
        sources = a.get("sources") or []
        return (a["name"] in AUTO_ACTIONS and not a.get("unsourced", True) and bool(sources)
                and (a["name"], document_of.get(str(sources[0]["id"]), "")) in enabled)
    return bool(actions) and all(covered(a) for a in actions)


def human_decisions() -> list[dict]:
    return database.query(
        "select action, article_id, decision, thread_id from decisions "
        "where article_id is not null and auto = false order by created_at desc limit 2000"
    )


def enabled_rules() -> dict[tuple[str, str], dict]:
    rows = database.query("select action, article_id, enabled_by, enabled_at from autonomy_rules")
    return {(r["action"], str(r["article_id"])): r for r in rows}


def document_ids(chunk_ids: list[str]) -> dict[str, str]:
    """knowledge row id -> the id of the document it belongs to."""
    valid = []
    for c in chunk_ids:
        try:
            valid.append(str(uuid.UUID(str(c))))
        except ValueError:
            pass
    if not valid:
        return {}
    rows = database.query("select id, coalesce(doc_id, id) as document_id from knowledge_docs where id = any(%s::uuid[])", (valid,))
    return {str(r["id"]): str(r["document_id"]) for r in rows}


def overview() -> list[dict]:
    streaks, rules = compute_streaks(human_decisions()), enabled_rules()
    keys = set(streaks) | set(rules)
    titles = {str(r["document_id"]): r["title"] for r in database.query(
        "select distinct on (coalesce(doc_id, id)) coalesce(doc_id, id) as document_id, title from knowledge_docs "
        "where coalesce(doc_id, id) = any(%s::uuid[])", ([k[1] for k in keys],))} if keys else {}
    items = []
    for action, article in keys:
        s = streaks.get((action, article), {"streak": 0, "total": 0})
        rule = rules.get((action, article))
        items.append({"action": action, "article_id": article, "title": titles.get(article, "(deleted article)"),
                      "streak": s["streak"], "total": s["total"], "enabled": rule is not None,
                      "enabled_by": rule["enabled_by"] if rule else None,
                      "eligible": action in AUTO_ACTIONS and s["streak"] >= MIN_STREAK})
    return sorted(items, key=lambda i: (not i["enabled"], -i["streak"]))


def set_rule(action: str, article_id: str, enabled: bool, user_id: str) -> bool:
    """Enable (only if eligible) or disable a rule. Returns False if enabling was not allowed."""
    if enabled:
        item = next((i for i in overview() if i["action"] == action and i["article_id"] == article_id), None)
        if not item or not item["eligible"]:
            return False
        database.execute("insert into autonomy_rules (action, article_id, enabled_by) values (%s, %s, %s) on conflict do nothing",
                         (action, article_id, user_id))
    else:
        database.execute("delete from autonomy_rules where action = %s and article_id = %s", (action, article_id))
    database.execute("insert into autonomy_events (action, article_id, event, user_id) values (%s, %s, %s, %s)",
                     (action, article_id, "enabled" if enabled else "disabled", user_id))
    return True
