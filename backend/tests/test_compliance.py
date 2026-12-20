import asyncio
import csv
import io

from app.core import config
from app.core.csv_export import HEADER, activity_csv, safe_cell
from app.services import replies


def test_cells_that_look_like_formulas_are_defused():
    for evil in ("=HYPERLINK(\"http://evil\")", "+1+1", "-2+3", "@SUM(A1)", "\tcmd"):
        assert safe_cell(evil).startswith("'")
    assert safe_cell("Refund policy") == "Refund policy" and safe_cell(None) == "" and safe_cell(42) == "42"


def test_export_has_every_column_and_no_live_formulas():
    entry = {"created_at": "2026-12-14T10:00:00+00:00", "decision": "edit", "action": "draft_reply", "by": "boss@x.co", "auto": False,
             "ticket_id": "t-1", "ticket_subject": "=1+1", "text": "Hello, \"world\"", "edited_text": "@all"}
    rows = list(csv.reader(io.StringIO(activity_csv([entry]))))
    assert rows[0] == HEADER and len(rows[1]) == len(HEADER)
    assert rows[1][6] == "'=1+1" and rows[1][8] == "'@all" and rows[1][7] == 'Hello, "world"'    # quotes survive, formulas don't


def _patch_send(monkeypatch, sent):
    monkeypatch.setattr(replies.tickets_repo, "get_ticket", lambda t: {"customer_id": "c", "subject": "Printer"})
    monkeypatch.setattr(replies.tickets_repo, "get_customer", lambda c: {"email": "a@b.co"})
    monkeypatch.setattr(replies.tickets_repo, "set_status", lambda *a: None)
    monkeypatch.setattr(replies.actions_repo, "log_action", lambda t, a, p: {"approved": True, "payload": p})
    monkeypatch.setattr(replies.mailer, "send_email", lambda to, subject, body: sent.append(body) or "sent")


def test_every_outgoing_email_carries_the_ai_disclosure_added_by_the_server(monkeypatch):
    sent = []
    _patch_send(monkeypatch, sent)
    monkeypatch.setattr(config.settings, "ai_disclosure", "Prepared with the help of an AI assistant.")
    payload, _ = asyncio.run(replies.send_reply("t-1", "Hi, we fixed it.", []))
    assert sent[0].endswith("Prepared with the help of an AI assistant.") and sent[0].startswith("Hi, we fixed it.")
    assert payload["reply_text"] == "Hi, we fixed it." and payload["disclosed"] is True       # the stored reply is the clean text


def test_disclosure_can_be_switched_off_explicitly_and_is_recorded(monkeypatch):
    sent = []
    _patch_send(monkeypatch, sent)
    monkeypatch.setattr(config.settings, "ai_disclosure", "")
    payload, _ = asyncio.run(replies.send_reply("t-1", "Hi.", []))
    assert sent == ["Hi."] and payload["disclosed"] is False
