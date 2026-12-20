"""Storage for shadow-mode runs (see app/services/shadow.py)."""
from app.db import database


def create_run(started_by: str, requested: int) -> str:
    return str(database.execute("insert into shadow_runs (started_by, requested) values (%s, %s) returning id", (started_by, requested))["id"])


def running_run() -> dict | None:
    rows = database.query("select * from shadow_runs where status = 'running' and created_at > now() - interval '3 hours' limit 1")
    return rows[0] if rows else None


def mark_stale_runs() -> None:
    """A run that was in progress when the server stopped can never finish."""
    database.execute("update shadow_runs set status = 'interrupted', finished_at = now() where status = 'running'")


def finish_run(run_id: str, status: str = "done") -> None:
    database.execute("update shadow_runs set status = %s, finished_at = now() where id = %s", (status, run_id))


def add_result(run_id: str, ticket: dict, result: dict, seconds: float) -> None:
    database.execute(
        "insert into shadow_results (run_id, ticket_id, subject, outcome, sourced, correct, detail, seconds) "
        "values (%s, %s, %s, %s, %s, %s, %s, %s)",
        (run_id, ticket["id"], ticket["subject"], result["outcome"], result["sourced"], result["correct"], result["detail"][:300], seconds))


def sample_tickets(count: int) -> list[dict]:
    return database.query("select id, subject from tickets where status = 'open' order by random() limit %s", (count,))


def expected_document(source: str) -> str | None:
    rows = database.query("select coalesce(doc_id, id) as document_id from knowledge_docs where source = %s limit 1", (source,))
    return str(rows[0]["document_id"]) if rows else None


def latest_run() -> dict | None:
    runs = database.query("select * from shadow_runs order by created_at desc limit 1")
    if not runs:
        return None
    run = runs[0]
    results = database.query("select ticket_id, subject, outcome, sourced, correct, detail, seconds from shadow_results where run_id = %s order by created_at", (run["id"],))
    return {"run": run, "results": results}
