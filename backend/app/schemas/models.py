"""Pydantic models. Every tool returns one of these, so the data shape is
validated and typed — the model (and the frontend) can't receive junk.
This is the 'structured/validated output' security requirement.
"""
from datetime import datetime
from pydantic import BaseModel


class Customer(BaseModel):
    id: str
    name: str
    email: str
    notes: str | None = None


class Ticket(BaseModel):
    id: str
    customer_id: str
    subject: str
    body: str
    status: str


class KnowledgeHit(BaseModel):
    id: str
    title: str
    snippet: str


class ProposedAction(BaseModel):
    """A write action the agent WANTS to take. Recorded with approved=False.
    The human-in-the-loop gate (Phase 2) flips `approved` before it executes.
    """
    action: str
    ticket_id: str
    payload: dict
    approved: bool = False
