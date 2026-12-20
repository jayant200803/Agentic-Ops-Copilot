"""Knowledge base: list, upload and delete the documents the agent searches.

shortcut: one knowledge base shared by every signed-in user. Fine while sign-in is
limited to test users; add per-organization ownership before selling to several customers.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from pathlib import PurePath

from app.core.extract import extract_text
from app.repositories import knowledge as knowledge_repo
from app.security.auth import get_current_user
from app.security.ratelimit import limiter

router = APIRouter(prefix="/api", tags=["knowledge"])

MAX_BYTES = 10 * 1024 * 1024


def _ingest(filename: str, data: bytes, uploaded_by: str) -> dict:
    text = extract_text(filename, data)
    title = PurePath(filename).stem[:200] or "Untitled"
    return knowledge_repo.add_document(title, text, filename[:200], uploaded_by)


@router.get("/knowledge")
def list_documents(user: dict = Depends(get_current_user)):
    return [
        {"id": str(d["doc_id"]), "title": d["title"], "source": d["source"],
         "chunks": d["chunks"], "created_at": d["created_at"].isoformat()}
        for d in knowledge_repo.list_documents()
    ]


@router.post("/knowledge", status_code=201)
@limiter.limit("10/minute")
async def upload_document(request: Request, file: UploadFile, user: dict = Depends(get_current_user)):
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="File is larger than 10 MB.")
    try:
        return await run_in_threadpool(_ingest, file.filename or "document", data, user["sub"])
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.delete("/knowledge/{doc_id}", status_code=204)
def delete_document(doc_id: uuid.UUID, user: dict = Depends(get_current_user)):
    if not knowledge_repo.delete_document(doc_id):
        raise HTTPException(status_code=404, detail="Document not found.")
