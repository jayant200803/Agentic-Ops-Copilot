"""The MCP server and its 5 tools.

MCP (Model Context Protocol) is a standard way to expose *tools* (functions an
AI can call) over a well-defined protocol. Because it's a standard, the exact
same server works for (a) our own LangGraph agent and (b) any other MCP client later —
we write the tools once.

Design rule — least privilege: each tool touches only its own data scope.
Read tools (get_ticket, get_customer, search_knowledge) never write. Write tools
(draft_reply, create_followup) never execute silently — they record a PROPOSED
action with approved=False, which the human-in-the-loop gate approves in Phase 2.

streamable_http_path="/" so, mounted at /mcp in FastAPI, the endpoint is exactly
/mcp (not /mcp/mcp).
"""
from mcp.server.fastmcp import FastMCP

from app.repositories import tickets as tickets_repo
from app.repositories import knowledge as knowledge_repo
from app.repositories import actions as actions_repo
from app.services.replies import send_reply
from app.schemas.models import Customer, Ticket, KnowledgeHit, ProposedAction

mcp = FastMCP("agentic-ops-copilot", streamable_http_path="/")


# ---------------- READ tools ----------------
@mcp.tool()
def get_ticket(ticket_id: str) -> Ticket | None:
    """Read a single support ticket by id."""
    row = tickets_repo.get_ticket(ticket_id)
    if not row:
        return None
    return Ticket(id=str(row["id"]), customer_id=str(row["customer_id"]),
                  subject=row["subject"], body=row["body"], status=row["status"])


@mcp.tool()
def get_customer(customer_id: str) -> Customer | None:
    """Read a customer and their stored notes by id."""
    row = tickets_repo.get_customer(customer_id)
    if not row:
        return None
    return Customer(id=str(row["id"]), name=row["name"],
                    email=row["email"], notes=row.get("notes"))


@mcp.tool()
def search_knowledge(query: str, limit: int = 3) -> list[KnowledgeHit] | str:
    """Search policy / knowledge docs (RAG) by meaning, best matches first."""
    hits = knowledge_repo.search_knowledge(query, limit)
    # An empty list becomes an empty tool message, which Groq rejects with a 400.
    return [KnowledgeHit(id=str(h["id"]), title=h["title"], snippet=h["snippet"]) for h in hits] or "No matching documents."


# ---------------- WRITE tools (require human approval) ----------------
@mcp.tool()
async def draft_reply(ticket_id: str, reply_text: str, sources: list[str] | None = None) -> ProposedAction:
    """Send an approved reply to the customer (emailed when SMTP is configured, otherwise recorded).
    `sources`: ids of the knowledge articles (from search_knowledge) the reply relies on, shown to the reviewer.
    This only runs AFTER the human approved it (gated by the agent's HITL middleware)."""
    payload, row = await send_reply(ticket_id, reply_text, sources)
    return ProposedAction(action="draft_reply", ticket_id=ticket_id, payload=payload, approved=row["approved"])


@mcp.tool()
def create_followup(ticket_id: str, note: str) -> ProposedAction:
    """Record an approved follow-up task. Runs only after human approval."""
    row = actions_repo.log_action(ticket_id, "create_followup", {"note": note})
    return ProposedAction(action="create_followup", ticket_id=ticket_id,
                          payload={"note": note}, approved=row["approved"])
