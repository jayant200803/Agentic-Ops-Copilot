"""Local text embeddings (fastembed / ONNX: free, no API key, no torch)."""
from functools import lru_cache

from fastembed import TextEmbedding

MODEL = "sentence-transformers/all-MiniLM-L6-v2"   # 384 dims, must match schema.sql


@lru_cache(maxsize=1)
def _model() -> TextEmbedding:
    return TextEmbedding(MODEL)


def embed(texts: list[str]) -> list[list[float]]:
    return [v.tolist() for v in _model().embed(texts)]


def vector_literals(texts: list[str]) -> list[str]:
    """Embed texts as pgvector literals ('[0.1,0.2,...]'), ready for `%s::vector`."""
    return ["[" + ",".join(f"{x:.6f}" for x in v) + "]" for v in embed(texts)]
