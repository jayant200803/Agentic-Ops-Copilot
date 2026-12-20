from types import SimpleNamespace

from starlette.responses import PlainTextResponse
from starlette.testclient import TestClient

from app.core.startup_checks import config_problems
from app.security.mcp_guard import RequireSecret


async def inner(scope, receive, send):
    await PlainTextResponse("tools")(scope, receive, send)


def cfg(**kw):
    base = dict(app_env="local", supabase_url="", supabase_jwt_secret="", mcp_secret="", cors_origins="http://localhost:5173")
    return SimpleNamespace(**{**base, **kw})


def test_tool_server_rejects_callers_without_the_secret():
    c = TestClient(RequireSecret(inner, "s3cret-value"))
    assert c.get("/").status_code == 401
    assert c.get("/", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert c.get("/", headers={"Authorization": "s3cret-value"}).status_code == 401        # must be a Bearer token
    ok = c.get("/", headers={"Authorization": "Bearer s3cret-value"})
    assert ok.status_code == 200 and ok.text == "tools"


def test_local_development_stays_open_when_no_secret_is_configured():
    assert TestClient(RequireSecret(inner, "")).get("/").status_code == 200


def test_a_public_server_refuses_to_start_open():
    assert config_problems(cfg()) == []                                    # plain local dev is fine
    assert any("MCP_SECRET" in p for p in config_problems(cfg(supabase_url="https://x.supabase.co")))
    prod = config_problems(cfg(app_env="production"))
    assert any("sign-in" in p for p in prod) and any("MCP_SECRET" in p for p in prod) and any("CORS" in p for p in prod)


def test_a_correct_production_config_has_no_problems():
    good = cfg(app_env="production", supabase_url="https://x.supabase.co", mcp_secret="long-random", cors_origins="https://app.example.com")
    assert config_problems(good) == []
