"""The chat model.

We use ChatOpenAI but point it at Groq's OpenAI-compatible endpoint. Because
Groq, Gemini, and OpenAI all speak the same API shape, swapping providers is
just changing base_url + model + key — no code change. That's why we don't
hard-wire a provider-specific client.
"""
from langchain_openai import ChatOpenAI

from app.core.config import settings


def build_model() -> ChatOpenAI:
    return ChatOpenAI(
        model=settings.llm_model,
        api_key=settings.llm_api_key,
        base_url=settings.llm_base_url,
        temperature=0,          # deterministic-ish: this is ops work, not creative writing
    )
