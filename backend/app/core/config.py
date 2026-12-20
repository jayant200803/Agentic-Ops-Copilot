"""Typed application settings, loaded from environment variables.

pydantic-settings validates and types every config value, and secrets live
only in the environment (never hard-coded, never shipped to the client).
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "local"
    port: int = 7860
    database_url: str = ""

    # LLM — any OpenAI-compatible endpoint (Groq free, or Gemini free)
    llm_api_key: str = ""
    llm_base_url: str = "https://api.groq.com/openai/v1"
    llm_model: str = "openai/gpt-oss-120b"

    # Where the agent reaches the MCP server. In one container it's our own mount.
    # Shared secret the agent presents to the MCP tool server (required whenever sign-in is on).
    mcp_secret: str = ""
    mcp_url: str = "http://localhost:7860/mcp"

    # Comma-separated list of frontend origins allowed to call the API.
    cors_origins: str = "http://localhost:5173"

    # Langfuse tracing (optional). If keys are blank, tracing is simply off.
    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    langfuse_host: str = "https://cloud.langfuse.com"

    # --- Security (Layer 07) ---
    # Supabase JWT secret (Project settings -> API). When set, API routes
    # require a valid bearer token. Unset = local dev (anonymous allowed).
    supabase_jwt_secret: str = ""
    # Project URL, e.g. https://<ref>.supabase.co. Needed to verify tokens signed with
    # asymmetric keys (ES256/RS256) via the project's public JWKS endpoint.
    supabase_url: str = ""
    # Outgoing email for approved replies (optional). Blank host = replies are recorded, not sent.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    # Added to every outgoing email by the server, so the model cannot leave it out. Blank = no disclosure.
    ai_disclosure: str = "This message was prepared with the help of an AI assistant. Our support team oversees how it is used."
    # Opt-in retention: delete conversation memory older than this many days (0 = keep everything).
    retention_days: int = 0
    rate_limit: str = "20/minute"       # per-IP limit on chat endpoints
    max_message_chars: int = 4000       # input-size guard


settings = Settings()
