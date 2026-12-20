-- ============================================================================
-- Agentic Ops Copilot — database schema (Postgres + pgvector)
-- Runs automatically on first boot in local Docker; paste into the Supabase
-- SQL editor for the managed/prod database.
-- ============================================================================

-- pgvector gives Postgres a `vector` column type + similarity search operators.
-- This is what powers RAG (semantic search over policy docs).
create extension if not exists vector;

-- ---------------------------------------------------------------------------
-- customers: who we support
-- ---------------------------------------------------------------------------
create table if not exists customers (
    id          uuid primary key default gen_random_uuid(),
    name        text not null,
    email       text unique not null,
    notes       text,
    created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- tickets: a support request belonging to a customer
-- ---------------------------------------------------------------------------
create table if not exists tickets (
    id          uuid primary key default gen_random_uuid(),
    customer_id uuid not null references customers(id) on delete cascade,
    subject     text not null,
    body        text not null,
    status      text not null default 'open',   -- open | pending | resolved
    created_at  timestamptz not null default now()
);
create index if not exists idx_tickets_customer on tickets(customer_id);
create index if not exists idx_tickets_status   on tickets(status);

-- ---------------------------------------------------------------------------
-- interactions: the agent's memory — a running summary of what happened
-- ---------------------------------------------------------------------------
create table if not exists interactions (
    id          uuid primary key default gen_random_uuid(),
    customer_id uuid references customers(id) on delete cascade,
    ticket_id   uuid references tickets(id)   on delete cascade,
    summary     text not null,
    created_at  timestamptz not null default now()
);
create index if not exists idx_interactions_ticket on interactions(ticket_id);

-- ---------------------------------------------------------------------------
-- knowledge_docs: policy / knowledge base, searched by RAG
-- embedding dimension MUST match your embedding model.
-- 384 = sentence-transformers all-MiniLM-L6-v2 (free, runs locally).
-- Change the number if you switch models (e.g. 768, 1536).
-- ---------------------------------------------------------------------------
create table if not exists knowledge_docs (
    id          uuid primary key default gen_random_uuid(),
    title       text not null,
    content     text not null,
    embedding   vector(384),
    doc_id      uuid,           -- groups the chunks of one uploaded document (null = single-row doc)
    source      text,           -- original file name
    uploaded_by text,
    created_at  timestamptz not null default now()
);

-- HNSW, not ivfflat: ivfflat built on an empty table has poor recall, HNSW needs no training.
create index if not exists idx_knowledge_embedding
    on knowledge_docs using hnsw (embedding vector_cosine_ops);
create index if not exists idx_knowledge_doc on knowledge_docs(doc_id);

-- ---------------------------------------------------------------------------
-- actions_log: audit trail. EVERY write action the agent proposes is recorded,
-- with whether a human approved it. This is the backbone of human-in-the-loop
-- and of the AI-security "audit everything" requirement.
-- ---------------------------------------------------------------------------
create table if not exists actions_log (
    id          uuid primary key default gen_random_uuid(),
    ticket_id   uuid references tickets(id) on delete cascade,
    action      text not null,                  -- e.g. draft_reply | create_followup
    payload     jsonb not null default '{}'::jsonb,
    approved    boolean not null default false,
    created_at  timestamptz not null default now()
);
create index if not exists idx_actions_ticket on actions_log(ticket_id);

-- ---------------------------------------------------------------------------
-- contact_messages: submissions from the marketing site's contact form
-- ---------------------------------------------------------------------------
create table if not exists contact_messages (
    id          uuid primary key default gen_random_uuid(),
    name        text not null,
    email       text not null,
    message     text not null,
    created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- thread_owners: who started each conversation, so only they can approve its actions.
-- decisions: the human audit trail. One row per approve/reject, with who decided.
-- (actions_log above records what the agent executed; this records who decided.)
-- ---------------------------------------------------------------------------
create table if not exists thread_owners (
    thread_id  text primary key,
    user_id    text not null,
    created_at timestamptz not null default now()
);

create table if not exists decisions (
    id         uuid primary key default gen_random_uuid(),
    thread_id  text not null,
    user_id    text not null,
    user_email text,
    decision   text not null check (decision in ('approve', 'reject')),
    action     text not null,
    ticket_id  uuid references tickets(id) on delete set null,
    payload    jsonb not null default '{}',
    created_at timestamptz not null default now()
);
create index if not exists idx_decisions_created on decisions(created_at desc);

-- A reviewer may edit a draft before approving it: keep both the original and the edit.
alter table decisions drop constraint if exists decisions_decision_check;
alter table decisions add constraint decisions_decision_check check (decision in ('approve', 'edit', 'reject'));
alter table decisions add column if not exists edited_payload jsonb;

-- Edit-to-learn: has a reviewer's correction been turned into an article update (or dismissed)?
alter table decisions add column if not exists learning text check (learning in ('applied', 'dismissed'));

-- ---------------------------------------------------------------------------
-- Earned autonomy. A rule lets ONE action type, based on ONE knowledge document, skip the
-- approval click. Rules are created by a person, off by default, and every use is a row in
-- `decisions` with auto = true. autonomy_events records who turned a rule on or off.
-- ---------------------------------------------------------------------------
alter table decisions add column if not exists article_id uuid;   -- the knowledge document the reply cited first
alter table decisions add column if not exists auto boolean not null default false;

create table if not exists autonomy_rules (
    action      text not null,
    article_id  uuid not null,
    enabled_by  text not null,
    enabled_at  timestamptz not null default now(),
    primary key (action, article_id)
);
create table if not exists autonomy_events (
    id         uuid primary key default gen_random_uuid(),
    action     text not null,
    article_id uuid not null,
    event      text not null check (event in ('enabled', 'disabled')),
    user_id    text not null,
    created_at timestamptz not null default now()
);

-- Retention must never delete a conversation that is still waiting for a human decision.
alter table thread_owners add column if not exists awaiting boolean not null default false;

-- ---------------------------------------------------------------------------
-- Shadow mode: run the copilot over existing tickets WITHOUT sending, resuming or changing anything,
-- and record what it would have done. `correct` is only set where a ground truth exists (demo data).
-- ---------------------------------------------------------------------------
create table if not exists shadow_runs (
    id          uuid primary key default gen_random_uuid(),
    started_by  text not null,
    requested   int  not null,
    status      text not null default 'running' check (status in ('running', 'done', 'interrupted')),
    created_at  timestamptz not null default now(),
    finished_at timestamptz
);
create table if not exists shadow_results (
    id        uuid primary key default gen_random_uuid(),
    run_id    uuid not null references shadow_runs(id) on delete cascade,
    ticket_id uuid references tickets(id) on delete set null,
    subject   text,
    outcome   text not null check (outcome in ('proposed_reply', 'proposed_followup', 'no_action', 'error')),
    sourced   boolean not null default false,
    correct   boolean,
    detail    text,
    seconds   real,
    created_at timestamptz not null default now()
);
create index if not exists idx_shadow_results_run on shadow_results(run_id);

-- ---------------------------------------------------------------------------
-- Lock the public Data API. Supabase serves the `public` schema over REST and its publishable key ships in
-- the browser, so without row level security anyone could read or edit every table. The backend connects as
-- the table owner (RLS does not apply to it), so with no policies this closes the REST door and costs nothing.
-- (The backend also runs this at every startup, which covers tables created later, e.g. by the agent memory.)
-- ---------------------------------------------------------------------------
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on all tables in schema public from authenticated;
  end if;
end $$;
