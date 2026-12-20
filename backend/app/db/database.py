"""Database access: a single connection pool for the whole app.

We talk to Postgres directly with psycopg using DATABASE_URL. The SAME code
works locally (the compose `db` service) and in production (Supabase gives you
a Postgres connection string) — one code path, nothing to swap.
"""
from psycopg_pool import ConnectionPool
from psycopg.rows import dict_row

from app.core.config import settings

# open=False → the pool is created now but connects lazily on first use.
# This matters on Hugging Face Spaces (scale-to-zero): we don't hit the DB at
# import time, only when a request actually needs it.
pool = ConnectionPool(conninfo=settings.database_url, open=False, min_size=0, max_size=5)


def query(sql: str, params: tuple = ()) -> list[dict]:
    """Run a read query, return rows as dicts."""
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, params)
            return cur.fetchall()


def execute(sql: str, params: tuple = ()) -> dict | None:
    """Run a write query; return the inserted/updated row if RETURNING is used."""
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, params)
            row = cur.fetchone() if cur.description else None
            conn.commit()
            return row
