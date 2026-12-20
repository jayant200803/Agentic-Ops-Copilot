"""Protect the MCP tool server with a shared secret.

The agent (inside this same server) calls the tools over HTTP at /mcp. On a public server that endpoint
would otherwise answer anyone, letting a stranger read customers or send replies without signing in or
being approved. Callers must send `Authorization: Bearer <MCP_SECRET>`.
"""
import hmac

from starlette.responses import PlainTextResponse


class RequireSecret:
    """Pure ASGI wrapper: lets the lifespan and non-HTTP scopes through, checks every HTTP request."""

    def __init__(self, app, secret: str):
        self.app, self.secret = app, secret

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and self.secret:
            given = dict(scope["headers"]).get(b"authorization", b"")
            if not hmac.compare_digest(given, f"Bearer {self.secret}".encode()):
                await PlainTextResponse("Unauthorized", status_code=401)(scope, receive, send)
                return
        await self.app(scope, receive, send)
