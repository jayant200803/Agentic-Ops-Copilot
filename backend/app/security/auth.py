"""Authentication: verify Supabase-issued JWTs.

Supabase Auth hands the frontend a JWT after login (e.g. "Continue with Google").
The frontend sends it as `Authorization: Bearer <token>`; we verify it server-side
before any data access.

Supabase projects sign tokens one of two ways, so we support both:
  * HS256 (legacy shared secret)          -> SUPABASE_JWT_SECRET
  * ES256/RS256 (asymmetric signing keys) -> public keys fetched from the project's
                                             JWKS endpoint, built from SUPABASE_URL

Local dev: if neither is configured, we allow an anonymous dev user so you can run
without wiring Auth. In production set one of them, which makes a valid token
mandatory on every protected route. (Fail-safe default documented.)
"""
import jwt
from fastapi import Header, HTTPException

from app.core.config import settings

_jwks: jwt.PyJWKClient | None = None


def _jwks_client() -> jwt.PyJWKClient:
    global _jwks
    if _jwks is None:     # PyJWKClient caches the keys it fetches
        _jwks = jwt.PyJWKClient(f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json")
    return _jwks


def get_current_user(authorization: str | None = Header(default=None)) -> dict:
    if not settings.supabase_jwt_secret and not settings.supabase_url:
        return {"sub": "dev-anonymous", "role": "anon"}   # local dev only

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or malformed Authorization header.")
    token = authorization.split(" ", 1)[1]
    try:
        alg = jwt.get_unverified_header(token).get("alg")
        if alg == "HS256" and settings.supabase_jwt_secret:
            key, algorithms = settings.supabase_jwt_secret, ["HS256"]
        elif alg in ("ES256", "RS256") and settings.supabase_url:
            key, algorithms = _jwks_client().get_signing_key_from_jwt(token).key, ["ES256", "RS256"]
        else:
            raise HTTPException(status_code=401, detail="Unsupported token.")
        return jwt.decode(token, key, algorithms=algorithms, audience="authenticated")  # Supabase default audience
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
