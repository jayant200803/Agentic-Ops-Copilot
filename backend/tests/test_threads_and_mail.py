import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.api import chat
from app.core import config, mailer
from app.main import app
from app.security.auth import get_current_user


@pytest.fixture
def owners(monkeypatch):
    table: dict[str, str] = {}
    monkeypatch.setattr(chat.audit, "thread_owner", lambda t: table.get(t))
    monkeypatch.setattr(chat.audit, "claim_thread", lambda t, u: table.setdefault(t, u))
    return table


def test_thread_cannot_be_resumed_by_another_user(owners):
    run = asyncio.run
    run(chat._claim_thread("t-1", {"sub": "alice"}))
    run(chat._claim_thread("t-1", {"sub": "alice"}, must_exist=True))            # the owner may resume
    with pytest.raises(HTTPException) as e: run(chat._claim_thread("t-1", {"sub": "bob"}, must_exist=True))
    assert e.value.status_code == 403
    with pytest.raises(HTTPException) as e: run(chat._claim_thread("t-1", {"sub": "bob"}))   # nor can they start it
    assert e.value.status_code == 403
    with pytest.raises(HTTPException) as e: run(chat._claim_thread("nope", {"sub": "bob"}, must_exist=True))
    assert e.value.status_code == 404


class FakeSMTP:
    sent: list = []

    def __init__(self, host, port, timeout=None): pass
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def starttls(self): pass
    def login(self, user, password): pass
    def send_message(self, msg): FakeSMTP.sent.append(msg)


@pytest.fixture
def smtp(monkeypatch):
    FakeSMTP.sent = []
    monkeypatch.setattr(mailer.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(config.settings, "smtp_host", "smtp.example.com")
    monkeypatch.setattr(config.settings, "smtp_from", "support@example.com")
    return FakeSMTP


def test_email_is_not_sent_without_smtp_configured(monkeypatch):
    monkeypatch.setattr(config.settings, "smtp_host", "")
    assert mailer.send_email("a@b.co", "Re: x", "hi") == "not_configured"


def test_email_is_sent_with_the_right_headers(smtp):
    assert mailer.send_email("customer@b.co", "Re: Printer broken", "We fixed it.") == "sent"
    [msg] = smtp.sent
    assert (msg["To"], msg["From"], msg["Subject"]) == ("customer@b.co", "support@example.com", "Re: Printer broken")
    assert "We fixed it." in msg.get_content()


def test_header_injection_is_refused_and_nothing_is_sent(smtp):
    assert mailer.send_email("a@b.co", "Re: x\nBcc: evil@x.co", "hi") == "failed"     # e.g. a CSV subject with a newline
    assert smtp.sent == []


def test_smtp_errors_are_reported_not_raised(monkeypatch):
    monkeypatch.setattr(config.settings, "smtp_host", "localhost")
    monkeypatch.setattr(config.settings, "smtp_port", 1)             # nothing listens there
    assert mailer.send_email("a@b.co", "Re: x", "hi") == "failed"


def test_resume_needs_one_decision_per_pending_action(owners, monkeypatch):
    owners["t-1"] = "tester"
    pending = [{"name": "draft_reply", "args": {}}, {"name": "create_followup", "args": {}}]
    state = SimpleNamespace(interrupts=[SimpleNamespace(value={"action_requests": pending})])

    class Agent:
        async def aget_state(self, config): return state

    async def fake_agent(request): return Agent()
    recorded = []
    monkeypatch.setattr(chat, "_get_agent", fake_agent)
    monkeypatch.setattr(chat.audit, "record_decisions", lambda *a: recorded.append(a))
    app.state.langfuse = None
    app.dependency_overrides[get_current_user] = lambda: {"sub": "tester"}
    r = TestClient(app).post("/api/chat/resume", json={"thread_id": "t-1", "decisions": [{"type": "approve"}]})
    assert r.status_code == 422
    assert recorded == []                      # nothing is written to the audit trail for a bad request
