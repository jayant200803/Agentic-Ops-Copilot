"""Send an approved reply: the ONE place that emails the customer, logs the action and moves the ticket.

Used by the agent's draft_reply tool and by the bulk reply endpoint, so both behave identically.
"""
from starlette.concurrency import run_in_threadpool

from app.core import mailer
from app.core.config import settings
from app.repositories import actions as actions_repo
from app.repositories import tickets as tickets_repo


async def send_reply(ticket_id: str, reply_text: str, sources: list[str] | None = None) -> tuple[dict, dict]:
    """Returns (payload, logged action row). payload.delivery is sent | not_configured | failed | no_recipient."""
    ticket = tickets_repo.get_ticket(ticket_id)
    customer = tickets_repo.get_customer(str(ticket["customer_id"])) if ticket else None
    to = customer["email"] if customer else None
    body = f"{reply_text}\n\n--\n{settings.ai_disclosure}" if settings.ai_disclosure else reply_text   # added here, so the model can't omit it
    delivery = await run_in_threadpool(mailer.send_email, to, f"Re: {ticket['subject']}", body) if to else "no_recipient"
    payload = {"reply_text": reply_text, "delivery": delivery, "to": to, "sources": sources or [], "disclosed": bool(settings.ai_disclosure)}
    row = actions_repo.log_action(ticket_id, "draft_reply", payload)
    if delivery in ("sent", "not_configured"):          # reply is out (or recorded): now waiting on the customer
        tickets_repo.set_status(ticket_id, "pending")
    return payload, row
