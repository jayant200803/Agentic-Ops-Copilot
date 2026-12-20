"""Close the database's public Data API.

Supabase exposes the `public` schema over REST, and its publishable key ships in the browser. Without row
level security, anyone holding that key could read or edit every table. This backend connects as the table
owner (which bypasses row level security), so enabling it with no policies shuts the REST door and costs
this app nothing. Idempotent; on a plain Postgres without Supabase's roles it only enables RLS.
"""
import logging

from app.db import database

log = logging.getLogger(__name__)

LOCKDOWN_SQL = """
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%%I enable row level security', t.tablename);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on all tables in schema public from authenticated;
  end if;
end $$;
"""


def lock_down() -> None:
    try:
        database.execute(LOCKDOWN_SQL)
    except Exception:           # a hosting quirk must not stop the app from starting
        log.exception("could not lock down the public schema")
