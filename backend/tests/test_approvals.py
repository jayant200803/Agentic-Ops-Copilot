import pytest

from app.core.approvals import MAX_TEXT, resolve_decisions

REPLY = {"name": "draft_reply", "args": {"ticket_id": "t-1", "reply_text": "Hi Wes, we will refund you."}}
FOLLOWUP = {"name": "create_followup", "args": {"ticket_id": "t-1", "note": "Check the invoice"}}


def test_edit_changes_only_the_text_field():
    agent, audit = resolve_decisions([REPLY], [{"type": "edit", "edited_text": "Hi Wes, refund is on its way."}])
    edited = agent[0]["edited_action"]
    assert agent[0]["type"] == "edit" and edited["name"] == "draft_reply"
    assert edited["args"] == {"ticket_id": "t-1", "reply_text": "Hi Wes, refund is on its way."}   # same ticket
    assert audit == [("edit", REPLY, edited["args"])]


def test_an_unchanged_edit_counts_as_a_plain_approval():
    agent, audit = resolve_decisions([REPLY], [{"type": "edit", "edited_text": "  Hi Wes, we will refund you.  "}])
    assert agent == [{"type": "approve"}] and audit[0][0] == "approve"


def test_each_pending_action_gets_its_own_decision():
    agent, audit = resolve_decisions([REPLY, FOLLOWUP], [{"type": "approve"}, {"type": "reject"}])
    assert [a["type"] for a in agent] == ["approve", "reject"] and [a[0] for a in audit] == ["approve", "reject"]
    with pytest.raises(ValueError, match="exactly one decision"):
        resolve_decisions([REPLY, FOLLOWUP], [{"type": "approve"}])


@pytest.mark.parametrize("text", [None, "", "   ", "x" * (MAX_TEXT + 1)])
def test_bad_edits_are_refused(text):
    with pytest.raises(ValueError):
        resolve_decisions([REPLY], [{"type": "edit", "edited_text": text}])
