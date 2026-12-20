---
title: Agentic Ops Copilot API
emoji: 🤖
colorFrom: indigo
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
---

# Agentic Ops Copilot — Backend (FastAPI + MCP)

This Space runs the FastAPI backend with the MCP server mounted at `/mcp` and the
LangGraph agent. Deploy as a **Docker** Space.

## Setup
1. Create a new Space → SDK: **Docker**.
2. Push this `backend/` folder as the Space repo (Dockerfile at its root).
3. In Space **Settings → Variables and secrets**, set:
   - `DATABASE_URL`   — your Supabase Postgres connection string
   - `LLM_API_KEY`    — Groq API key
   - `SUPABASE_JWT_SECRET` — to enforce auth in production
   - `CORS_ORIGINS`   — your Vercel URL, e.g. https://your-app.vercel.app
   - `MCP_URL`        — https://<your-space>.hf.space/mcp
   - (optional) `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`

Health check: `GET /health`. The container listens on 7860 (HF default).
