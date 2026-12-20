"""Langfuse tracing — optional, env-driven.

WHY tracing/observability: an agent is a black box otherwise. When a run gives a
weird answer, you need to see every step — which tools it called, with what args,
what each returned, the exact prompt sent to the LLM, how many tokens it burned,
and how long each step took. Langfuse records all of that as a nested 'trace' you
inspect in a dashboard. That's how you debug, measure cost, and later score runs.

How it plugs in: LangChain/LangGraph expose a callback interface. Langfuse ships a
CallbackHandler; we pass it in the run config and it captures the whole tree
automatically — no changes to the agent itself.

Keys come from the environment. If they're absent, we return None and the app
runs exactly as before (free-tier friendly: tracing is opt-in).
"""
import os

from app.core.config import settings


def build_langfuse_handler():
    if not (settings.langfuse_public_key and settings.langfuse_secret_key):
        return None
    # The SDK reads keys from the environment, so make sure they're set.
    os.environ.setdefault("LANGFUSE_PUBLIC_KEY", settings.langfuse_public_key)
    os.environ.setdefault("LANGFUSE_SECRET_KEY", settings.langfuse_secret_key)
    os.environ.setdefault("LANGFUSE_HOST", settings.langfuse_host)
    from langfuse.langchain import CallbackHandler
    return CallbackHandler()
