# Agentic Ops Copilot

An AI assistant that **does** support/ops work — it looks up a ticket, reads
customer history, checks policy docs (RAG), plans a multi-step fix, **waits for a human
decision** before any write action, then executes and logs everything. Not a chatbot.

> Investigates tickets · cites its sources · proposes a fix — and you decide what runs.

## What makes it different
1. **Multi-step actions**, not Q&A — a stateful LangGraph agent.
2. **Human-in-the-loop** — approve, **edit** or reject every write action; edits are recorded.
3. **Sourced replies** — each draft shows the articles it relied on; the server rejects invented citations.
4. **Shadow mode** — backtest the copilot on your own tickets without sending anything.
5. **Earned autonomy** — opt-in rules per (action, article), only after 5 clean approvals; all logged.
6. **Edit-to-learn** — your corrections become suggested article updates (applied only on click).
7. **One approval, many tickets** — look-alike tickets get one reviewed, per-customer-personalized reply.
8. **Audit and controls** — Activity log with CSV export, AI disclosure on every email, opt-in retention
   (details and limits: [docs/TRUST.md](docs/TRUST.md)).
9. The tool layer is a **real MCP server** that other MCP clients can use too.
10. Built on **free tiers** (note: the free LLM tier has daily request caps).

## The 8 layers (all covered)
| # | Layer | Where |
|---|---|---|
| 01 | Backend (FastAPI, REST, SSE) | `backend/app/api`, `main.py` |
| 02 | LLM (Groq/Gemini, structured output) | `backend/app/agent/llm.py`, `schemas/` |
| 03 | RAG (pgvector) | `supabase/schema.sql`, `repositories/knowledge.py` |
| 04 | AI agents (LangGraph + HITL) | `backend/app/agent/graph.py` |
| 05 | Evals + tracing (Langfuse) | `backend/evals/`, `observability/` |
| 06 | AI system design | `docs/SYSTEM_DESIGN.md` |
| 07 | AI security | `backend/app/security/`, `docs/SECURITY.md` |
| 08 | Deployment + SEO | `docs/DEPLOYMENT.md`, `frontend/` |

## Tech stack (free tier)
MCP (FastMCP) · LangGraph · Groq (OpenAI-compatible) · FastAPI + SSE ·
Supabase (Postgres/pgvector/Auth) · Langfuse · React + Vite + Tailwind +
shadcn/ui + vite-react-ssg · Vercel + Hugging Face Spaces.

## Repo layout
```
backend/     FastAPI + MCP server + LangGraph agent + evals + security
frontend/    React: SSG marketing site (/) + the app (/app)
supabase/    schema.sql + seed.sql (Postgres + pgvector)
docs/        SYSTEM_DESIGN · SECURITY · DEPLOYMENT · MCP_CLIENTS · VOICE
docker-compose.yml   local: backend + pgvector Postgres
```

## Quick start (local)
```bash
# 1. backend + database
cp backend/.env.example backend/.env     # add LLM_API_KEY (Groq, free)
docker compose up --build                # http://localhost:8000/health

# 2. frontend
cd frontend && cp .env.example .env
npm install && npm run dev               # http://localhost:5173  (app at /app)
```
Open the app, click the sample ticket, and watch it investigate → propose →
wait for your approval.

## Demo data and your own documents
```bash
cd backend && python -m scripts.load_demo_data   # 36 customers, 81 tickets, 27 help articles (idempotent)
```
Sample content comes from the Bitext support dataset (CDLA-Sharing-1.0; see `backend/data/NOTICE.md`) and is
machine-generated, not real customer data. To use your own policies, open **Knowledge base** in the app and
upload PDF / Word / text / Markdown files: they are chunked, embedded locally (fastembed) and searched by meaning.

## Approvals, email and the audit trail

- Every approve/reject is recorded with who decided (**Activity** page, `decisions` table). A paused approval is
  stored in Postgres, so it survives a server restart.
- Approving a reply emails the customer when `SMTP_HOST` (and the other `SMTP_*` values in `backend/.env`) is set.
  Without it the reply is only recorded and the UI says so. The ticket moves to *pending* once a reply is approved.
- Add tickets in the app (**Add tickets**): one at a time, or a CSV with `subject, body, customer_email`.

## Testing
```bash
cd backend && pytest            # unit tests (scoring, security, health)
python -m evals.run_evals       # task-resolution eval suite (needs LLM key)
```

## Deploy
See `docs/DEPLOYMENT.md` — Vercel (frontend) + Hugging Face Spaces (backend) +
Supabase (DB) + Langfuse (tracing), all free tier, with scale-to-zero hardening.

## Status
- **Phase 1–3: complete** — core app, approvals, tracing, evals, security,
  marketing site + SEO, deployment config, system design.
- **Phase 4 (bonus):** connecting other MCP clients documented (`docs/MCP_CLIENTS.md`);
  voice mode designed (`docs/VOICE.md`), not yet implemented.
- **Trust layer (Phase 5):** edit-before-approve, sourced replies, shadow mode, earned autonomy,
  edit-to-learn, bulk replies, audit export, AI disclosure, opt-in retention. See `docs/TRUST.md`.
- **Remaining manual steps:** point `SITE.url`/env to your real domain, submit the
  sitemap to Search Console, set production secrets.
