"""Rate limiting (per-IP) on expensive endpoints.

Each chat call triggers LLM + tool work, so an unthrottled client could rack up
cost or DoS the service. slowapi caps requests per IP. In-memory store is fine
for a single instance (free tier); point it at Redis if you scale horizontally.
"""
from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
