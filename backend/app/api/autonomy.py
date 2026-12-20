"""Earned autonomy: see which kinds of reply a reviewer approves reliably, and opt in per kind."""
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.repositories import autonomy
from app.security.auth import get_current_user

router = APIRouter(prefix="/api/autonomy", tags=["autonomy"])


class RuleChange(BaseModel):
    action: str
    article_id: uuid.UUID
    enabled: bool


@router.get("")
def overview(user: dict = Depends(get_current_user)):
    return {"min_streak": autonomy.MIN_STREAK, "items": autonomy.overview()}


@router.post("")
def change_rule(change: RuleChange, user: dict = Depends(get_current_user)):
    email = user.get("email") or user["sub"]
    if not autonomy.set_rule(change.action, str(change.article_id), change.enabled, email):
        raise HTTPException(status_code=409, detail=f"Not enough clean approvals yet: {autonomy.MIN_STREAK} in a row are needed.")
    return {"ok": True}
