"""Knowledge-base storage and semantic search (pgvector).

Documents are split into ~800-character chunks; each chunk gets an embedding, and
search returns the chunks nearest to the question by cosine distance. A row's
doc_id groups its chunks (null for the original single-row seed docs, which
use their own id).
"""
import logging
import uuid

from app.core.embeddings import vector_literals
from app.db import database

log = logging.getLogger(__name__)
CHUNK_CHARS = 800
MAX_CHARS = 300_000        # guards memory + embedding time on huge uploads


def chunk_text(text: str, size: int = CHUNK_CHARS) -> list[str]:
    """Pack paragraphs into chunks of about `size` characters; hard-split oversized ones."""
    chunks, cur = [], ""
    for para in (p.strip() for p in text[:MAX_CHARS].split("\n\n")):
        if not para:
            continue
        while len(para) > size:                 # one giant paragraph
            if cur:
                chunks.append(cur); cur = ""
            chunks.append(para[:size]); para = para[size:]
        if cur and len(cur) + len(para) + 2 > size:
            chunks.append(cur); cur = ""
        cur = f"{cur}\n\n{para}" if cur else para
    if cur:
        chunks.append(cur)
    return chunks


def add_document(title: str, text: str, source: str | None, uploaded_by: str | None) -> dict:
    chunks = chunk_text(text)
    vectors = vector_literals([f"{title}\n\n{c}" for c in chunks])   # title gives each chunk its context
    doc_id = uuid.uuid4()
    with database.pool.connection() as conn:
        with conn.cursor() as cur:
            cur.executemany(
                "insert into knowledge_docs (doc_id, title, content, embedding, source, uploaded_by) "
                "values (%s, %s, %s, %s::vector, %s, %s)",
                [(doc_id, title, c, v, source, uploaded_by) for c, v in zip(chunks, vectors)],
            )
        conn.commit()
    return {"doc_id": str(doc_id), "chunks": len(chunks)}


def search_knowledge(query_text: str, limit: int = 3, min_score: float = 0.25) -> list[dict]:
    vec = vector_literals([query_text])[0]
    return database.query(
        """
        select id, title, left(content, 700) as snippet, 1 - (embedding <=> %s::vector) as score
        from knowledge_docs
        where embedding is not null and 1 - (embedding <=> %s::vector) >= %s
        order by embedding <=> %s::vector
        limit %s
        """,
        (vec, vec, min_score, vec, limit),
    )


def list_documents() -> list[dict]:
    return database.query(
        """
        select coalesce(doc_id, id) as doc_id, min(title) as title, min(source) as source,
               min(uploaded_by) as uploaded_by, count(*) as chunks, min(created_at) as created_at
        from knowledge_docs
        group by coalesce(doc_id, id)
        order by min(created_at) desc
        """
    )


def delete_document(doc_id: uuid.UUID) -> bool:
    row = database.execute(
        "with d as (delete from knowledge_docs where coalesce(doc_id, id) = %s returning 1) "
        "select count(*) as n from d",
        (doc_id,),
    )
    return bool(row and row["n"])


def backfill_embeddings() -> int:
    """Embed any rows that have no embedding yet (e.g. the original seed docs),
    so a missing embedding never makes search silently skip a document."""
    rows = database.query("select id, title, content from knowledge_docs where embedding is null")
    if rows:
        vectors = vector_literals([f'{r["title"]}\n\n{r["content"]}' for r in rows])
        with database.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.executemany("update knowledge_docs set embedding = %s::vector where id = %s",
                                [(v, r["id"]) for v, r in zip(vectors, rows)])
            conn.commit()
        log.info("embedded %d knowledge rows", len(rows))
    return len(rows)
