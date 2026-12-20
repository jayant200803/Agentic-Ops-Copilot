from datetime import datetime, timezone

from app.repositories.learning import group_edits

ARTICLES = {"a1": {"title": "Refund policy", "content": "Refunds take 5-7 days."}}


def edit(id_, sources, original="old", edited="new"):
    return {"id": id_, "user_id": "u", "user_email": "r@x.co", "ticket_subject": "Charged twice",
            "payload": {"reply_text": original, "sources": sources},
            "edited_payload": {"reply_text": edited}, "created_at": datetime(2026, 12, 14, tzinfo=timezone.utc)}


def test_edits_are_grouped_by_the_article_they_cited():
    groups, uncited = group_edits([edit("e1", ["a1"]), edit("e2", ["a1"]), edit("e3", [])], ARTICLES)
    assert uncited == ["e3"]
    [g] = groups
    assert g["title"] == "Refund policy" and [e["decision_id"] for e in g["edits"]] == ["e1", "e2"]
    assert g["edits"][0]["original"] == "old" and g["edits"][0]["edited"] == "new"


def test_a_citation_of_a_deleted_article_counts_as_uncited():
    groups, uncited = group_edits([edit("e1", ["gone"])], ARTICLES)
    assert groups == [] and uncited == ["e1"]


def test_the_most_corrected_article_comes_first():
    arts = {**ARTICLES, "b2": {"title": "Billing", "content": "."}}
    groups, _ = group_edits([edit("e1", ["b2"]), edit("e2", ["a1"]), edit("e3", ["a1"])], arts)
    assert [g["article_id"] for g in groups] == ["a1", "b2"]
