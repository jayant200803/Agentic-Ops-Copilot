"""Check which knowledge-base articles a drafted reply really relied on.

The model names the article ids it used (`sources` on draft_reply). We only believe an id that
search_knowledge actually returned during this run, so a made-up citation is shown as "no source".
"""
import json

SEPARATOR = "\n---\n"      # chat._tool_output joins one block per search hit with this


def parse_hits(tool_text: str) -> dict[str, dict]:
    """search_knowledge output -> {article id: {title, snippet}}."""
    hits = {}
    for block in tool_text.split(SEPARATOR):
        try:
            hit = json.loads(block)
        except ValueError:
            continue
        if isinstance(hit, dict) and "id" in hit and "title" in hit:
            hits[str(hit["id"])] = {"title": hit["title"], "snippet": hit.get("snippet", "")}
    return hits


def attach_sources(actions: list[dict], retrieved: dict[str, dict]) -> list[dict]:
    """Add `sources` (verified citations) and `unsourced` to each reply that is waiting for approval."""
    for action in actions:
        if action["name"] != "draft_reply":
            continue
        cited = (action.get("args") or {}).get("sources") or []
        action["sources"] = [{"id": i, **retrieved[i]} for i in dict.fromkeys(map(str, cited)) if i in retrieved]
        action["unsourced"] = not action["sources"]
    return actions


def retrieved_from_messages(messages) -> dict[str, dict]:
    """Every article search_knowledge returned in a finished run's message history."""
    found: dict[str, dict] = {}
    for m in messages:
        if getattr(m, "name", None) == "search_knowledge":
            blocks = m.content if isinstance(m.content, list) else [{"text": str(m.content)}]
            found.update(parse_hits(SEPARATOR.join(b.get("text", "") for b in blocks if isinstance(b, dict))))
    return found
