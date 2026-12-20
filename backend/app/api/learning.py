"""Edit-to-learn: turn reviewers' corrections into suggested article updates.

Nothing changes the knowledge base until a person reads the suggestion and clicks Apply.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.agent.llm import build_model
from app.repositories import learning
from app.security.auth import get_current_user
from app.security.ratelimit import limiter

router = APIRouter(prefix="/api/learning", tags=["learning"])

SUGGEST_PROMPT = (
    "You maintain one help-center article. Reviewers corrected AI-drafted replies that relied on it. "
    "Rewrite the article so it reflects those corrections. Keep its style and roughly its length. "
    "Add only facts that appear in the reviewers' corrected replies; never invent policy. "
    "Reply with the article text only."
)


class ArticleRef(BaseModel):
    article_id: uuid.UUID
    decision_ids: list[uuid.UUID] = Field(min_length=1, max_length=50)


class Revision(ArticleRef):
    content: str = Field(min_length=1, max_length=5000)


class Dismissal(BaseModel):
    decision_ids: list[uuid.UUID] = Field(min_length=1, max_length=200)


@router.get("")
def suggestions(user: dict = Depends(get_current_user)):
    o = learning.overview()
    return {"articles": o["articles"], "uncited": len(o["uncited"])}


@router.post("/suggest")
@limiter.limit("10/minute")
async def suggest(ref: ArticleRef, request: Request, user: dict = Depends(get_current_user)):
    group = next((g for g in learning.overview()["articles"] if g["article_id"] == str(ref.article_id)), None)
    if not group:
        raise HTTPException(status_code=404, detail="No pending corrections for this article.")
    wanted = {str(i) for i in ref.decision_ids}
    corrections = "\n\n".join(f"Draft: {e['original']}\nCorrected: {e['edited']}" for e in group["edits"] if e["decision_id"] in wanted)
    reply = await build_model().ainvoke([
        ("system", SUGGEST_PROMPT),
        ("user", f"ARTICLE:\n{group['content']}\n\nCORRECTIONS:\n{corrections}"),
    ])
    return {"revised": str(reply.content).strip()[:5000]}


@router.post("/apply")
def apply(rev: Revision, user: dict = Depends(get_current_user)):
    if not learning.apply_revision(str(rev.article_id), rev.content.strip(), [str(i) for i in rev.decision_ids]):
        raise HTTPException(status_code=404, detail="Article not found.")
    return {"ok": True}


@router.post("/dismiss")
def dismiss(d: Dismissal, user: dict = Depends(get_current_user)):
    learning.dismiss([str(i) for i in d.decision_ids])
    return {"ok": True}
