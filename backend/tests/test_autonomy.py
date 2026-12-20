import asyncio
import json

from app.api import chat
from app.repositories import autonomy
from app.repositories.autonomy import all_covered, compute_streaks

DOC = "doc-1"
REPLY = {"name": "draft_reply", "args": {"ticket_id": "t", "reply_text": "x", "sources": ["chunk-1"]},
         "sources": [{"id": "chunk-1", "title": "Refund policy", "snippet": "."}], "unsourced": False}


def human(decision):
    return {"action": "draft_reply", "article_id": DOC, "decision": decision}


def test_streak_counts_recent_clean_approvals_and_stops_at_an_edit_or_reject():
    rows = [human("approve")] * 3 + [human("edit")] + [human("approve")] * 4     # newest first
    assert compute_streaks(rows)[("draft_reply", DOC)] == {"streak": 3, "total": 8}
    assert compute_streaks([human("reject")] + [human("approve")] * 9)[("draft_reply", DOC)]["streak"] == 0


def test_a_rule_covers_only_sourced_replies_of_its_own_article():
    enabled = {("draft_reply", DOC)}
    assert all_covered([REPLY], enabled, {"chunk-1": DOC})
    assert not all_covered([REPLY], set(), {"chunk-1": DOC})                          # rule off: never fires
    assert not all_covered([REPLY], enabled, {"chunk-1": "other-doc"})                # a different article
    assert not all_covered([{**REPLY, "unsourced": True, "sources": []}], enabled, {})   # no verified source
    followup = {"name": "create_followup", "args": {"note": "x"}}
    assert not all_covered([REPLY, followup], enabled, {"chunk-1": DOC})              # one manual action -> a human sees all
    assert not all_covered([], enabled, {})


def _fake_run(*streams):
    calls = iter(streams)

    async def run(agent, inputs, thread_id, handler=None):
        for event in next(calls):
            yield {"data": json.dumps(event)}
    return run


def _collect(inputs="go"):
    async def go():
        return [json.loads(e["data"])["type"] async for e in chat._stream(None, inputs, "t-1")]
    return asyncio.run(go())


def test_stream_auto_approves_only_when_a_rule_covers_the_action(monkeypatch):
    paused = [{"type": "approval_required", "thread_id": "t-1", "actions": [REPLY]}]
    recorded = []
    monkeypatch.setattr(chat.audit, "record_decisions", lambda *a: recorded.append(a))
    waiting = []
    monkeypatch.setattr(chat.audit, "set_awaiting", lambda t, flag: waiting.append((t, flag)))
    monkeypatch.setattr(chat.autonomy, "document_ids", lambda ids: {"chunk-1": DOC})

    # rule ON: auto-approved, run resumes and finishes
    monkeypatch.setattr(chat.autonomy, "enabled_rules", lambda: {("draft_reply", DOC): {"enabled_by": "boss@x.co"}})
    monkeypatch.setattr(chat, "_run", _fake_run(paused, [{"type": "done"}]))
    assert _collect() == ["auto_approved", "done"]
    assert recorded and recorded[0][3] is True and recorded[0][1]["sub"].startswith("rule:")   # logged as automatic

    # rule OFF: the same pause goes to a human, nothing is recorded
    recorded.clear()
    monkeypatch.setattr(chat.autonomy, "enabled_rules", lambda: {})
    monkeypatch.setattr(chat, "_run", _fake_run(paused))
    assert _collect() == ["approval_required"] and recorded == []
    assert waiting == [("t-1", True)]                            # a thread waiting for a human is protected from retention


def test_stream_stops_auto_approving_after_a_few_steps(monkeypatch):
    paused = [{"type": "approval_required", "thread_id": "t-1", "actions": [REPLY]}]
    monkeypatch.setattr(chat.audit, "record_decisions", lambda *a: None)
    monkeypatch.setattr(chat.audit, "set_awaiting", lambda t, flag: None)
    monkeypatch.setattr(chat.autonomy, "document_ids", lambda ids: {"chunk-1": DOC})
    monkeypatch.setattr(chat.autonomy, "enabled_rules", lambda: {("draft_reply", DOC): {"enabled_by": "boss@x.co"}})
    monkeypatch.setattr(chat, "_run", _fake_run(*[paused] * 10))
    assert _collect()[-1] == "approval_required"            # a runaway loop ends with a human decision


def test_a_bulk_send_does_not_advance_a_streak():
    bulk = [{**human("approve"), "thread_id": "bulk-abc"}] * 5          # one click on five tickets
    assert compute_streaks(bulk) == {}
    mixed = bulk + [{**human("approve"), "thread_id": "t-1"}] * 2        # two real, individual approvals
    assert compute_streaks(mixed)[("draft_reply", DOC)] == {"streak": 2, "total": 2}
