# AI Security (Layer 07)

How each requirement from the brief is met, and where.

| Requirement | How it's implemented |
|---|---|
| Input validation + prompt-injection defense | `app/security/injection.py` — size/empty guard, null-byte strip, injection heuristics; applied before any agent work. Agent system prompt treats tool data as untrusted. |
| Tool guardrails: writes require human approval | `HumanInTheLoopMiddleware` gates `draft_reply` / `create_followup`; the graph pauses (interrupt) before a write runs. |
| Least privilege | Each MCP tool touches only its own scope; read tools never write. |
| Rate limiting (API + LLM) | `app/security/ratelimit.py` (slowapi, per-IP) on `/api/chat` and `/api/chat/resume`. |
| Auth on every route; no unauth data access | `app/security/auth.py` verifies Supabase JWT (HS256). Required whenever `SUPABASE_JWT_SECRET` is set (production). |
| Secrets only server-side | All secrets via env (`pydantic-settings`); never shipped to the client. Frontend uses only `VITE_API_URL`. |
| Structured/validated LLM output | Pydantic models for all tool returns (`app/schemas/models.py`). |
| Minimal PII in traces | Only ids/summaries flow through tools; no card/SSN-type data is stored or logged. |

## Defense-in-depth note
No single prompt-injection heuristic is complete. The real protection is layered:
untrusted tool data is treated as data, tools are least-privilege, every write
needs human approval, and output is structured — so even a successful injection
cannot take an unapproved action.
