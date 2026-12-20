"""Parse and validate a CSV of tickets. Pure functions: no database, easy to test."""
import csv
import io
import re

MAX_ROWS = 1000
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
# Header names we accept for each field (case-insensitive), so exports from other tools mostly just work.
ALIASES = {
    "subject": {"subject", "title", "summary"},
    "body": {"body", "description", "message", "content"},
    "customer_email": {"customer_email", "email", "requester_email", "from"},
    "customer_name": {"customer_name", "name", "requester", "requester_name"},
}


def parse_tickets_csv(raw: bytes) -> tuple[list[dict], list[dict]]:
    """Return (valid rows, errors). Raises ValueError for an unusable file."""
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig", errors="replace")))
    if not reader.fieldnames:
        raise ValueError("The file is empty.")
    column = {}
    for field, names in ALIASES.items():
        column[field] = next((h for h in reader.fieldnames if h.strip().lower() in names), None)
    missing = [f for f in ("subject", "body", "customer_email") if not column[f]]
    if missing:
        raise ValueError(f"Missing column(s): {', '.join(missing)}. Expected: subject, body, customer_email (and optionally customer_name).")

    rows, errors = [], []
    for n, rec in enumerate(reader, start=2):             # row 1 is the header
        if n - 1 > MAX_ROWS:
            raise ValueError(f"Too many rows (limit {MAX_ROWS}). Split the file.")
        get = lambda f: (rec.get(column[f]) or "").strip() if column[f] else ""
        row = {f: get(f) for f in column}
        if not row["subject"] or not row["body"]:
            errors.append({"row": n, "message": "subject and body are required"})
        elif not EMAIL.match(row["customer_email"]):
            errors.append({"row": n, "message": "customer_email is not a valid email"})
        elif len(row["subject"]) > 200 or len(row["body"]) > 5000:
            errors.append({"row": n, "message": "subject (200) or body (5000) is too long"})
        else:
            row["customer_name"] = row["customer_name"][:120] or row["customer_email"].split("@")[0]
            rows.append(row)
    return rows, errors
