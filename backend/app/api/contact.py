"""Public contact endpoint for the marketing site.

Stores the message in Postgres (the brief's 'contact form that actually
sends/stores'). Rate-limited to deter spam; input validated by Pydantic.
No auth — it's a public form — but it only ever writes to its own table.
"""
import re

from fastapi import APIRouter, Request
from pydantic import BaseModel, EmailStr, Field
from slowapi.util import get_remote_address

from app.repositories import contact as contact_repo
from app.security.ratelimit import limiter

router = APIRouter(prefix="/api", tags=["contact"])


class ContactRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    message: str = Field(min_length=1, max_length=4000)


@router.post("/contact")
@limiter.limit("5/minute")
async def contact(req: ContactRequest, request: Request):
    row = contact_repo.save_message(req.name.strip(), str(req.email), req.message.strip())
    return {"ok": True, "id": str(row["id"])}
