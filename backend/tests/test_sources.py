import json

from app.core.sources import SEPARATOR, attach_sources, parse_hits

A = {"id": "a1", "title": "Refund policy", "snippet": "Duplicates are refunded."}
B = {"id": "b2", "title": "Billing disputes", "snippet": "Verify the charge first."}
SEARCH_OUTPUT = SEPARATOR.join(json.dumps(h) for h in (A, B))


def test_parse_hits_reads_every_result_block_and_ignores_junk():
    assert set(parse_hits(SEARCH_OUTPUT)) == {"a1", "b2"}
    assert parse_hits("No matching documents.") == {}


def test_only_articles_search_returned_count_as_sources():
    reply = {"name": "draft_reply", "args": {"ticket_id": "t", "reply_text": "x", "sources": ["a1", "made-up", "a1"]}}
    [out] = attach_sources([reply], parse_hits(SEARCH_OUTPUT))
    assert [s["id"] for s in out["sources"]] == ["a1"]          # invented id dropped, duplicate collapsed
    assert out["sources"][0]["title"] == "Refund policy" and out["unsourced"] is False


def test_a_reply_without_valid_sources_is_flagged_unsourced():
    for args in ({"reply_text": "x"}, {"reply_text": "x", "sources": []}, {"reply_text": "x", "sources": ["nope"]}):
        [out] = attach_sources([{"name": "draft_reply", "args": args}], parse_hits(SEARCH_OUTPUT))
        assert out["unsourced"] is True and out["sources"] == []


def test_followups_are_not_flagged():
    [out] = attach_sources([{"name": "create_followup", "args": {"note": "x"}}], {})
    assert "unsourced" not in out
