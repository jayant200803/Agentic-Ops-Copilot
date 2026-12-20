"""Write-action audit log.

With human-in-the-loop, a write tool only EXECUTES after the human approved it
(the approval gate is in the agent, before the tool is called). So when these
tools run and log here, approved is True. Rejected actions never reach the tool.
"""
import json
from app.db import database


def log_action(ticket_id: str, action: str, payload: dict, approved: bool = True) -> dict:
    return database.execute(
        """
        insert into actions_log (ticket_id, action, payload, approved)
        values (%s, %s, %s, %s)
        returning id, ticket_id, action, payload, approved
        """,
        (ticket_id, action, json.dumps(payload), approved),
    )
