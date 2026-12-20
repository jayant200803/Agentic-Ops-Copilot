import pytest
from fastapi.testclient import TestClient

from app.core.extract import extract_text
from app.main import app
from app.security.auth import get_current_user
from app.repositories.knowledge import chunk_text

app.dependency_overrides[get_current_user] = lambda: {"sub": "tester"}   # tests must not depend on .env auth
client = TestClient(app)    # no `with`: lifespan (DB, MCP) isn't started, these requests never reach them


def test_chunks_stay_near_target_size_and_keep_all_text():
    text = "\n\n".join(f"Paragraph {i}. " + "word " * 60 for i in range(20)) + "\n\n" + "x" * 2000
    chunks = chunk_text(text, size=800)
    assert all(len(c) <= 800 + 2 for c in chunks)
    assert "Paragraph 19" in " ".join(chunks) and "x" * 800 in chunks


def test_extract_rejects_unsupported_and_empty_files():
    with pytest.raises(ValueError): extract_text("malware.exe", b"MZ")
    with pytest.raises(ValueError): extract_text("empty.txt", b"   \n ")
    with pytest.raises(ValueError): extract_text("broken.pdf", b"not a pdf")
    assert extract_text("policy.md", "# Refunds\nAlways refund duplicates.".encode()).startswith("# Refunds")


def test_upload_rejects_wrong_type_and_oversized_file():
    r = client.post("/api/knowledge", files={"file": ("x.exe", b"MZ", "application/octet-stream")})
    assert r.status_code == 422
    r = client.post("/api/knowledge", files={"file": ("big.txt", b"a" * (10 * 1024 * 1024 + 1), "text/plain")})
    assert r.status_code == 413
