import asyncio
from types import SimpleNamespace

from app.services import shadow
from app.services.shadow import classify, expected_source, summarize

RETRIEVED = {"a1": {"title": "Order: track order", "snippet": "."}}


def reply(sources):
    return {"name": "draft_reply", "args": {"ticket_id": "t", "reply_text": "x", "sources": sources}}


def test_demo_ticket_subjects_map_to_the_article_that_should_answer_them():
    assert expected_source("Track order") == "bitext:track_order"
    assert expected_source("  Check refund policy ") == "bitext:check_refund_policy"


def test_a_reply_citing_the_expected_article_is_correct():
    r = classify([reply(["a1"])], RETRIEVED, {"doc-1"}, "doc-1")
    assert r == {"outcome": "proposed_reply", "sourced": True, "correct": True, "detail": "Cited: Order: track order"}
    assert classify([reply(["a1"])], RETRIEVED, {"doc-2"}, "doc-1")["correct"] is False


def test_correctness_is_unknown_without_ground_truth_and_never_guessed():
    assert classify([reply(["a1"])], RETRIEVED, {"doc-1"}, None)["correct"] is None


def test_an_invented_citation_is_not_a_source():
    r = classify([reply(["made-up"])], RETRIEVED, set(), "doc-1")
    assert r["sourced"] is False and r["correct"] is False


def test_other_outcomes():
    assert classify([], {}, set(), None)["outcome"] == "no_action"
    assert classify([{"name": "create_followup", "args": {}}], {}, set(), None)["outcome"] == "proposed_followup"


def test_summary_counts_are_exact_and_ground_truth_is_counted_separately():
    results = [
        {"outcome": "proposed_reply", "sourced": True, "correct": True},
        {"outcome": "proposed_reply", "sourced": True, "correct": False},
        {"outcome": "proposed_reply", "sourced": False, "correct": None},     # an imported ticket: no ground truth
        {"outcome": "no_action", "sourced": False, "correct": None},
        {"outcome": "error", "sourced": False, "correct": None},
    ]
    s = summarize(results)
    assert (s["total"], s["proposed_reply"], s["sourced"]) == (5, 3, 2)
    assert (s["with_ground_truth"], s["matched_expected_article"]) == (2, 1)
    assert (s["no_action"], s["errors"], s["needs_attention"]) == (1, 1, 3)


class FakeAgent:
    """Stands in for the compiled agent: pauses at a reply proposal, and records that it was cleaned up."""
    def __init__(self):
        self.deleted, self.resumed = [], False
        self.checkpointer = SimpleNamespace(adelete_thread=self._delete)

    async def _delete(self, thread): self.deleted.append(thread)

    async def ainvoke(self, inputs, config):
        content = [{"text": '{"id": "a1", "title": "Order: track order", "snippet": "."}'}]
        return {"messages": [SimpleNamespace(name="search_knowledge", content=content)]}

    async def aget_state(self, config):
        action = {"name": "draft_reply", "args": {"ticket_id": "t", "reply_text": "x", "sources": ["a1"]}}
        return SimpleNamespace(interrupts=[SimpleNamespace(value={"action_requests": [action]})])


def test_a_shadow_run_never_resumes_and_always_deletes_its_conversation(monkeypatch):
    monkeypatch.setattr(shadow.autonomy, "document_ids", lambda ids: {"a1": "doc-1"})
    monkeypatch.setattr(shadow.shadow_repo, "expected_document", lambda source: "doc-1")
    agent = FakeAgent()
    result = asyncio.run(shadow._run_one(agent, {"id": "t-1", "subject": "Track order"}))
    assert result["outcome"] == "proposed_reply" and result["correct"] is True
    assert len(agent.deleted) == 1 and agent.deleted[0].startswith("shadow-")        # no conversation left behind
    assert agent.resumed is False


def test_a_failing_ticket_is_recorded_as_an_error_and_the_run_continues(monkeypatch):
    saved = []
    monkeypatch.setattr(shadow.shadow_repo, "add_result", lambda run, t, r, s: saved.append((t["id"], r["outcome"])))
    monkeypatch.setattr(shadow.shadow_repo, "finish_run", lambda run, status="done": saved.append(("finished", status)))

    async def flaky(agent, ticket):
        if ticket["id"] == "bad":
            raise RuntimeError("boom")
        return {"outcome": "proposed_reply", "sourced": True, "correct": None, "detail": "ok"}
    monkeypatch.setattr(shadow, "_run_one", flaky)
    asyncio.run(shadow.execute(None, "run-1", [{"id": "bad", "subject": "x"}, {"id": "good", "subject": "y"}]))
    assert saved == [("bad", "error"), ("good", "proposed_reply"), ("finished", "done")]


def test_a_daily_limit_stops_the_run_instead_of_failing_every_ticket(monkeypatch):
    saved = []
    monkeypatch.setattr(shadow.shadow_repo, "add_result", lambda run, t, r, s: saved.append((t["id"], r["detail"][:20])))
    monkeypatch.setattr(shadow.shadow_repo, "finish_run", lambda run, status="done": saved.append(("finished", status)))

    async def capped(agent, ticket):
        raise RuntimeError("Error code: 429 - Rate limit reached ... on requests per day (RPD): Limit 100, Used 100")
    monkeypatch.setattr(shadow, "_run_one", capped)
    asyncio.run(shadow.execute(None, "run-1", [{"id": str(i), "subject": "x"} for i in range(5)]))
    assert saved == [("0", "Daily AI request lim"), ("finished", "interrupted")]       # one failure recorded, the rest not attempted
    assert shadow.is_daily_limit(RuntimeError("429 on requests per day (RPD)")) and not shadow.is_daily_limit(RuntimeError("429 slow down"))
