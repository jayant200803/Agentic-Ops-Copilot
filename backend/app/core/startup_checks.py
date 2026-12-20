"""Refuse to start with a configuration that would leave a public server open.

The local-development shortcuts (no sign-in, open tool server) are convenient, but a hosting
mistake such as a forgotten variable must not silently turn them on in production.
"""


def config_problems(s) -> list[str]:
    auth_on = bool(s.supabase_jwt_secret or s.supabase_url)
    production = s.app_env.lower() == "production"
    problems = []
    if production and not auth_on:
        problems.append("APP_ENV=production but sign-in is not configured (set SUPABASE_URL): the API would be open to everyone.")
    if (production or auth_on) and not s.mcp_secret:
        problems.append("MCP_SECRET is not set: the tool server would be open to everyone. Set it to a long random string.")
    if production and (not s.cors_origins.strip() or "localhost" in s.cors_origins):
        problems.append("CORS_ORIGINS must be your real frontend address in production (not localhost).")
    return problems
