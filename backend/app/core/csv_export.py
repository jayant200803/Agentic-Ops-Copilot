"""Audit export as CSV. The text comes from customers and the AI, so cells are made safe for spreadsheets."""
import csv
import io

DANGEROUS_START = ("=", "+", "-", "@", "\t", "\r")


def safe_cell(value) -> str:
    """A cell starting with = + - @ would be run as a formula by Excel or Sheets (CSV injection): defuse it."""
    text = "" if value is None else str(value)
    return "'" + text if text.startswith(DANGEROUS_START) else text


HEADER = ["time_utc", "decision", "action", "decided_by", "automatic", "ticket_id", "ticket_subject", "draft", "edited_to"]


def activity_csv(entries: list[dict]) -> str:
    """entries: rows shaped like /api/activity items plus ticket_id and auto."""
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(HEADER)
    for e in entries:
        writer.writerow([safe_cell(x) for x in (
            e["created_at"], e["decision"], e["action"], e["by"], "yes" if e.get("auto") else "no",
            e["ticket_id"], e["ticket_subject"], e["text"], e["edited_text"])])
    return out.getvalue()
