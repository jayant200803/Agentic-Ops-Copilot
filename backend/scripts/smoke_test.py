"""Check a running deployment from the outside, the way a visitor (or a stranger) would see it.

    python -m scripts.smoke_test --frontend https://your-app.vercel.app --backend https://your-backend.onrender.com --production

Run it right after deploying and any time something seems off. Exit code 0 = every check passed.
Standard library only, so it runs anywhere.
"""
import argparse
import sys
import urllib.error
import urllib.request

PAGES = ["/", "/login", "/app", "/app/activity", "/app/knowledge", "/app/patterns", "/app/shadow", "/privacy"]
PROTECTED = ["/api/tickets", "/api/knowledge", "/api/activity", "/api/autonomy", "/api/clusters", "/api/shadow/latest", "/api/learning"]


def request(url: str, method: str = "GET", headers: dict | None = None, body: bytes | None = None):
    req = urllib.request.Request(url, method=method, headers=headers or {}, data=body)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, dict(r.headers), r.read(300)
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read(300)
    except Exception as e:                  # DNS failure, timeout, TLS problem...
        return 0, {}, str(e).encode()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--frontend", required=True)
    ap.add_argument("--backend", required=True)
    ap.add_argument("--production", action="store_true", help="also expect the API docs to be hidden")
    a = ap.parse_args()
    front, back = a.frontend.rstrip("/"), a.backend.rstrip("/")
    failures = 0

    def check(name: str, ok: bool, detail: str = ""):
        nonlocal failures
        failures += 0 if ok else 1
        print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f"  ({detail})" if detail and not ok else ""))

    for p in PAGES:
        status, _, _ = request(front + p)
        check(f"page {p} opens", status == 200, f"got {status}")

    status, _, body = request(back + "/health")
    check("backend is up (/health)", status == 200, f"got {status}: {body[:80]!r}")
    status, _, body = request(back + "/health/deep")
    check("backend can reach its database (/health/deep)", status == 200, f"got {status}")

    status, headers, _ = request(back + "/api/tickets", "OPTIONS", {
        "Origin": front, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization"})
    allowed = {k.lower(): v for k, v in headers.items()}.get("access-control-allow-origin", "")
    check("CORS allows the frontend's address", status in (200, 204) and allowed in (front, "*"),
          f"status {status}, allow-origin={allowed!r}: set CORS_ORIGINS={front}")

    for p in PROTECTED:
        status, _, _ = request(back + p)
        check(f"{p} requires sign-in", status == 401, f"got {status}")

    init = b'{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"smoke","version":"0"}}}'
    status, _, _ = request(back + "/mcp/", "POST", {"content-type": "application/json", "accept": "application/json, text/event-stream"}, init)
    check("tool server (/mcp) rejects strangers", status == 401, f"got {status}: set MCP_SECRET")

    if a.production:
        status, _, _ = request(back + "/docs")
        check("API docs are hidden", status == 404, f"got {status}: set APP_ENV=production")

    print(f"\n{'ALL CHECKS PASSED' if not failures else f'{failures} CHECK(S) FAILED'}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
