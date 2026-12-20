"""Turn an uploaded file into plain text. Only a few safe, common formats."""
import io
from pathlib import PurePath

from docx import Document
from pypdf import PdfReader

ALLOWED = {".pdf", ".docx", ".txt", ".md"}


def extract_text(filename: str, data: bytes) -> str:
    ext = PurePath(filename).suffix.lower()
    if ext not in ALLOWED:
        raise ValueError("Unsupported file type. Upload a PDF, DOCX, TXT or MD file.")
    try:
        if ext == ".pdf":
            text = "\n\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(data)).pages)
        elif ext == ".docx":
            text = "\n\n".join(p.text for p in Document(io.BytesIO(data)).paragraphs)
        else:
            text = data.decode("utf-8", errors="replace")
    except Exception as e:                      # corrupt / encrypted files
        raise ValueError("Could not read this file. Is it corrupt or password-protected?") from e
    text = text.replace("\x00", "").strip()
    if not text:
        raise ValueError("No readable text found (scanned PDFs need OCR, which isn't supported yet).")
    return text
