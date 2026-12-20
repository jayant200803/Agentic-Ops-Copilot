import pytest
from fastapi.testclient import TestClient

from app.core.csv_import import MAX_ROWS, parse_tickets_csv
from app.main import app
from app.security.auth import get_current_user

app.dependency_overrides[get_current_user] = lambda: {"sub": "tester"}   # tests must not depend on .env auth
client = TestClient(app)    # no `with`: lifespan (DB, MCP) isn't started; these requests never reach the database


def test_csv_accepts_common_header_names_and_defaults_the_name():
    rows, errors = parse_tickets_csv(b"Title,Description,Email\nPrinter broken,It jams,ana@acme.com\n")
    assert errors == []
    assert rows == [{"subject": "Printer broken", "body": "It jams", "customer_email": "ana@acme.com", "customer_name": "ana"}]


def test_csv_reports_bad_rows_but_keeps_good_ones():
    raw = b"subject,body,customer_email\nOK,fine,a@b.co\n,no subject,a@b.co\nBad email,x,not-an-email\n"
    rows, errors = parse_tickets_csv(raw)
    assert len(rows) == 1
    assert [e["row"] for e in errors] == [3, 4]


def test_csv_rejects_missing_columns_empty_and_oversized_files():
    with pytest.raises(ValueError, match="Missing column"): parse_tickets_csv(b"subject,body\nx,y\n")
    with pytest.raises(ValueError): parse_tickets_csv(b"")
    big = b"subject,body,customer_email\n" + b"s,b,a@b.co\n" * (MAX_ROWS + 1)
    with pytest.raises(ValueError, match="Too many rows"): parse_tickets_csv(big)


def test_create_ticket_validates_input():
    ok = {"subject": "Hi", "body": "Help", "customer_email": "a@b.co"}
    assert client.post("/api/tickets", json={**ok, "customer_email": "nope"}).status_code == 422
    assert client.post("/api/tickets", json={**ok, "subject": ""}).status_code == 422
    assert client.post("/api/tickets", json={**ok, "body": "x" * 5001}).status_code == 422


def test_import_endpoint_rejects_bad_files():
    post = lambda data: client.post("/api/tickets/import", files={"file": ("t.csv", data, "text/csv")})
    assert post(b"subject,body\nx,y\n").status_code == 422                    # missing customer_email column
    assert post(b"subject,body,customer_email\n,,bad\n").status_code == 422   # no valid rows
    assert post(b"a" * (2 * 1024 * 1024 + 1)).status_code == 413
