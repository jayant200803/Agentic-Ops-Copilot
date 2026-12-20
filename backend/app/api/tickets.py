"""Ticket queue for the app sidebar: list, create one, import many from CSV."""
from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, EmailStr, Field

from app.core.csv_import import parse_tickets_csv
from app.repositories import tickets as tickets_repo
from app.security.auth import get_current_user
from app.security.ratelimit import limiter

router = APIRouter(prefix="/api", tags=["tickets"])

MAX_CSV_BYTES = 2 * 1024 * 1024


class NewTicket(BaseModel):
    subject: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=5000)
    customer_email: EmailStr
    customer_name: str = Field(default="", max_length=120)


def _out(t: dict) -> dict:
    return {"id": str(t["id"]), "subject": t["subject"], "status": t["status"],
            "customer": t["customer_name"], "created_at": t["created_at"].isoformat()}


@router.get("/tickets")
def list_tickets(user: dict = Depends(get_current_user)):
    return [_out(t) for t in tickets_repo.list_tickets()]


@router.post("/tickets", status_code=201)
@limiter.limit("30/minute")
def create_ticket(req: NewTicket, request: Request, user: dict = Depends(get_current_user)):
    name = req.customer_name.strip() or str(req.customer_email).split("@")[0]
    t = tickets_repo.create_ticket(req.subject.strip(), req.body.strip(), str(req.customer_email), name)
    return _out({**t, "customer_name": name})


@router.post("/tickets/import", status_code=201)
@limiter.limit("6/minute")
async def import_tickets(request: Request, file: UploadFile, user: dict = Depends(get_current_user)):
    raw = await file.read(MAX_CSV_BYTES + 1)
    if len(raw) > MAX_CSV_BYTES:
        raise HTTPException(status_code=413, detail="File is larger than 2 MB.")
    try:
        rows, errors = parse_tickets_csv(raw)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    if not rows:
        raise HTTPException(status_code=422, detail="No valid rows to import." + (f" First problem: row {errors[0]['row']}, {errors[0]['message']}." if errors else ""))
    imported = await run_in_threadpool(tickets_repo.create_tickets, rows)
    return {"imported": imported, "skipped": len(errors), "errors": errors[:20]}
