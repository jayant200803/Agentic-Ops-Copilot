# AI System Design — Agentic Ops Copilot

## 1. Overview
An agent that *does* support/ops work: it investigates a ticket, grounds a fix in
policy (RAG), and proposes write actions that a human approves before they run.
Not a chatbot — a multi-step actor with a human in the loop.

## 2. Architecture

```mermaid
flowchart LR
  U[User / Browser] -->|HTTPS| FE[React SSG + SPA on Vercel]
  FE -->|POST /api/chat SSE| BE[FastAPI on HF Spaces]
  subgraph BE[FastAPI container]
    API[REST + SSE] --> AG[LangGraph agent]
    AG -->|MCP over HTTP| MCP[FastMCP server /mcp]
    MCP --> REPO[Repositories]
  end
  REPO --> DB[(Supabase Postgres + pgvector)]
  AG -->|OpenAI-compatible| LLM[Groq / Gemini]
  AG -.callbacks.-> LF[Langfuse]
```

The MCP server is mounted *inside* FastAPI — one deployable. The agent is an MCP
client of that same server, which is also how any other MCP client can connect (Phase 4).

## 3. Request flow (a ticket)

```mermaid
sequenceDiagram
  participant U as User
  participant A as Agent
  participant T as Tools (MCP)
  participant H as Human
  U->>A: "Handle ticket #482"
  A->>T: get_ticket / get_customer / search_knowledge
  T-->>A: facts + policy
  A->>A: plan a fix
  A->>H: propose draft_reply (INTERRUPT, state checkpointed)
  H-->>A: approve
  A->>T: draft_reply executes
  A-->>U: done (streamed over SSE)
```

## 4. Key decisions & trade-offs
| Decision | Why | Trade-off |
|---|---|---|
| MCP mounted in FastAPI (one service) | Fits one free web service; reusable by other MCP clients | Agent calls its own HTTP endpoint (tiny local hop) |
| LangGraph ReAct + HITL middleware | Stateful multi-step + approval before side effects | More moving parts than a single LLM call |
| React SSG (vite-react-ssg) for marketing, SPA for app | Full SEO where it matters, simple SPA where it doesn't | Two rendering modes in one codebase |
| psycopg direct + repositories | One code path local & prod; clean layering | No ORM niceties (acceptable at this size) |
| InMemorySaver (dev) | Free, simple | Approvals lost on restart → Postgres checkpointer in prod |
| Groq via OpenAI-compatible API | Free, fast, provider-swappable | Model availability depends on Groq |

## 5. Scaling path (free → real)
- **Stateless API**: the FastAPI container holds no session state except the
  checkpointer. Move the checkpointer to Postgres and you can run **N replicas**
  behind a load balancer.
- **DB**: Supabase scales vertically first; add read replicas for heavy reads.
  pgvector `ivfflat` index is tuned via `lists`; switch to HNSW for larger corpora.
- **LLM**: provider-swappable; add a gateway/router for failover and cost routing.

## 6. Caching
- **RAG embeddings**: embed knowledge docs once at ingest, not per query.
- **Query-embedding cache**: cache embeddings of repeated queries (LRU/Redis).
- **Tool reads**: short-TTL cache for hot `get_ticket`/`get_customer` reads.
- **HTTP/CDN**: the marketing site is static → served from Vercel's CDN edge.

## 7. Queues (when writes get heavy)
Today approved write actions run inline. At volume, push them onto a queue
(e.g. Supabase + a worker, or Redis/RQ) so the API returns fast and a worker
executes + retries with backoff. The `actions_log` table is already the audit
record a worker would drive.

## 8. Observability & quality
- **Tracing**: Langfuse captures every step, prompt, token, and latency per run,
  grouped by `thread_id` (session).
- **Evals**: `evals/` scores task resolution (tool coverage, action correctness,
  grounding) on a dataset — the regression net as prompts/models change.

## 9. Security (summary; full map in SECURITY.md)
Auth on routes, rate limiting, prompt-injection defense, least-privilege tools,
human approval on writes, structured output, server-side secrets.

## 10. Failure modes & handling
- **Cold start** (Space asleep) → lazy clients + SSE avoid timeouts; keep-warm ping optional.
- **LLM error / timeout** → surfaced as an SSE `error` event; stream never hangs.
- **Rejected approval** → the write tool never runs; state recorded.
- **Restart mid-approval** → with Postgres checkpointer, the paused run resumes.
