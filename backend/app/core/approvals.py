"""Turn a reviewer's decisions into (1) what the agent resumes with and (2) audit rows.

The server, not the client, builds the edited action: only the text field of the pending
action can change, so an edit can never retarget a reply at a different ticket.
"""
TEXT_KEY = {"draft_reply": "reply_text", "create_followup": "note"}   # the one field a reviewer may edit
MAX_TEXT = 5000


def resolve_decisions(pending: list[dict], decisions: list[dict]) -> tuple[list[dict], list[tuple[str, dict, dict | None]]]:
    """pending: [{name, args}], decisions: [{type, edited_text?, message?}], one per pending action, in order.

    Returns (decisions for the agent, [(verdict, pending action, edited args or None)]).
    Raises ValueError with a message that is safe to show the user.
    """
    if len(decisions) != len(pending):
        raise ValueError(f"Send exactly one decision for each of the {len(pending)} proposed actions.")
    for_agent, for_audit = [], []
    for action, d in zip(pending, decisions):
        kind = d["type"]
        if kind == "edit":
            key, text = TEXT_KEY.get(action["name"]), (d.get("edited_text") or "").strip()
            if not key or not text or len(text) > MAX_TEXT:
                raise ValueError(f"The edited text must be between 1 and {MAX_TEXT} characters.")
            if text == (action.get("args") or {}).get(key):
                kind = "approve"                                    # nothing actually changed
            else:
                edited = {**(action.get("args") or {}), key: text}
                for_agent.append({"type": "edit", "edited_action": {"name": action["name"], "args": edited}})
                for_audit.append(("edit", action, edited))
                continue
        if kind == "approve":
            for_agent.append({"type": "approve"})
        else:
            for_agent.append({"type": "reject", "message": d.get("message") or "Rejected by reviewer. Do not propose it again."})
        for_audit.append((kind, action, None))
    return for_agent, for_audit


def pending_actions(state) -> list[dict]:
    """The write actions a paused run is waiting for the human to approve."""
    actions = []
    for intr in state.interrupts:
        val = intr.value or {}
        for ar in (val.get("action_requests", []) if isinstance(val, dict) else []):
            actions.append({"name": ar.get("name"), "args": ar.get("args"), "description": ar.get("description")})
    return actions
