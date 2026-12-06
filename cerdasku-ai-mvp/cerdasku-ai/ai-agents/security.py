"""Fail-closed, single-process safeguards for the prototype API.

They are a development baseline, not a substitute for a production gateway,
distributed quotas, moderation, child-privacy review, or security testing.
"""
from __future__ import annotations

import asyncio
import os
import re
import time
import uuid
from collections import deque
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, Request
from starlette.responses import JSONResponse

MAX_BODY_BYTES = 32 * 1024


class BodyLimitMiddleware:
    """Limit the actual streamed body, even if Content-Length is absent or false."""

    def __init__(self, app, limit: int = MAX_BODY_BYTES):
        self.app, self.limit = app, limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope.get("path", "").startswith("/api/"):
            return await self.app(scope, receive, send)
        chunks, total = [], 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            if message["type"] != "http.request":
                continue
            total += len(message.get("body", b""))
            if total > self.limit:
                response = JSONResponse({"detail": "Badan permintaan terlalu besar."}, status_code=413)
                return await response(scope, receive, send)
            chunks.append(message)
            if not message.get("more_body", False):
                break
        iterator = iter(chunks)

        async def replay():
            try:
                return next(iterator)
            except StopIteration:
                return await receive()

        await self.app(scope, replay, send)


class RollingLimiter:
    """Bounded in-process windows; production needs a shared atomic limiter."""

    def __init__(self, capacity: int = 4096):
        self.values: dict[str, deque[float]] = {}
        self.capacity = capacity

    def allow(self, key: str, per_minute: int, per_hour: int) -> bool:
        now = time.monotonic()
        if key not in self.values and len(self.values) >= self.capacity:
            for item, values in list(self.values.items()):
                if not values or values[-1] <= now - 3600:
                    del self.values[item]
            if len(self.values) >= self.capacity:
                return False
        values = self.values.setdefault(key, deque())
        while values and values[0] <= now - 3600:
            values.popleft()
        if len(values) >= per_hour or sum(value > now - 60 for value in values) >= per_minute:
            return False
        values.append(now)
        return True


limiter = RollingLimiter()
# One API request can execute several model calls; this bounds requests, not
# provider-wide spend. Keep one worker unless a shared gateway enforces quotas.
slots = asyncio.Semaphore(3)


def auth_config() -> tuple[str, str] | None:
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    try:
        parsed = urlsplit(url)
        host = parsed.hostname or ""
        if (parsed.scheme != "https" or not host.endswith(".supabase.co") or
                parsed.username or parsed.password or parsed.port not in (None, 443) or
                parsed.path or parsed.query or parsed.fragment or
                not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]{1,256}", key)):
            return None
    except ValueError:
        return None
    return url, key


class AuthUnavailable(Exception):
    pass


async def verify_access_token(token: str) -> str | None:
    """Ask the configured Supabase Auth server, never trust a client-supplied ID."""
    config = auth_config()
    if not config:
        raise AuthUnavailable()
    url, key = config
    try:
        async with httpx.AsyncClient(timeout=5.0, follow_redirects=False) as client:
            response = await client.get(f"{url}/auth/v1/user", headers={"apikey": key, "Authorization": f"Bearer {token}"})
        if response.status_code in (401, 403):
            return None
        if response.status_code != 200:
            raise AuthUnavailable()
        data = response.json()
        if not isinstance(data, dict) or data.get("is_anonymous") is True:
            return None
        return str(uuid.UUID(str(data.get("id", ""))))
    except (httpx.HTTPError, ValueError, TypeError):
        raise AuthUnavailable() from None


def install_security(app: FastAPI) -> None:
    @app.middleware("http")
    async def protect_api(request: Request, call_next):
        if not request.url.path.startswith("/api/"):
            return await call_next(request)
        if request.method != "POST":
            return JSONResponse({"detail": "Metode tidak diizinkan."}, status_code=405)
        origin = request.headers.get("origin")
        allowed = {part.strip() for part in os.getenv("NARA_ALLOWED_ORIGINS", "http://localhost:8000,http://127.0.0.1:8000").split(",") if part.strip()}
        if origin and origin not in allowed:
            return JSONResponse({"detail": "Origin tidak diizinkan."}, status_code=403)
        if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
            return JSONResponse({"detail": "Gunakan JSON."}, status_code=415)
        # Do not trust X-Forwarded-For unless a separately configured gateway
        # overwrites it. A proxy may make this one shared bucket; see README.
        host = request.client.host if request.client else "unknown"
        if not limiter.allow("ip:" + host, 60, 600):
            return JSONResponse({"detail": "Terlalu banyak permintaan."}, status_code=429)
        authorization = request.headers.get("authorization", "")
        scheme, separator, token = authorization.partition(" ")
        if not separator or scheme.lower() != "bearer" or not token or len(token) > 8192 or " " in token:
            return JSONResponse({"detail": "Masuk akun terlebih dahulu."}, status_code=401)
        try:
            user_id = await verify_access_token(token)
        except AuthUnavailable:
            return JSONResponse({"detail": "Verifikasi akun belum tersedia."}, status_code=503)
        if not user_id:
            return JSONResponse({"detail": "Sesi akun tidak valid."}, status_code=401)
        if not limiter.allow("user:" + user_id, 6, 60) or slots.locked():
            return JSONResponse({"detail": "Batas permintaan tercapai. Coba lagi nanti."}, status_code=429)
        await slots.acquire()
        try:
            return await asyncio.wait_for(call_next(request), timeout=27.0)
        except asyncio.TimeoutError:
            return JSONResponse({"detail": "Permintaan memakan waktu terlalu lama."}, status_code=504)
        finally:
            slots.release()

    # Registered last so body limiting occurs outside the request middleware.
    app.add_middleware(BodyLimitMiddleware)
