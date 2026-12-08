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
from starlette.datastructures import MutableHeaders
from starlette.responses import JSONResponse

MAX_BODY_BYTES = 32 * 1024
MAX_BODY_CHUNKS = 1024
BODY_READ_TIMEOUT = 10.0


class BodyLimitExceeded(Exception):
    pass


class BodyLimitMiddleware:
    """Bound streamed bytes, fragment count and read time, without trusting Content-Length."""

    def __init__(self, app, limit: int = MAX_BODY_BYTES, max_chunks: int = MAX_BODY_CHUNKS,
                 timeout: float = BODY_READ_TIMEOUT):
        self.app, self.limit, self.max_chunks, self.timeout = app, limit, max_chunks, timeout

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope.get("path", "").startswith("/api/"):
            return await self.app(scope, receive, send)

        async def read_body():
            body = bytearray()
            for _ in range(self.max_chunks):
                message = await receive()
                if message["type"] == "http.disconnect":
                    return None
                if message["type"] != "http.request":
                    continue
                chunk = message.get("body", b"")
                if len(body) + len(chunk) > self.limit:
                    raise BodyLimitExceeded()
                body.extend(chunk)
                if not message.get("more_body", False):
                    return bytes(body)
            # A flood of tiny or empty fragments is also bounded.
            raise BodyLimitExceeded()

        try:
            body = await asyncio.wait_for(read_body(), timeout=self.timeout)
        except BodyLimitExceeded:
            return await JSONResponse({"detail": "Badan permintaan terlalu besar atau terfragmentasi."}, status_code=413)(scope, receive, send)
        except asyncio.TimeoutError:
            return await JSONResponse({"detail": "Waktu membaca permintaan habis."}, status_code=408)(scope, receive, send)
        if body is None:  # Client disconnected.
            return
        replayed = False

        async def replay():
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": body, "more_body": False}
            return await receive()

        await self.app(scope, replay, send)


class SecurityHeadersMiddleware:
    """Protect authenticated API responses from caches; add basic browser headers."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path = scope.get("path", "")

        async def guarded_send(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "no-referrer"
                if path.startswith("/api/"):
                    headers["Cache-Control"] = "private, no-store"
                if path == "/demo" or path.startswith("/demo/"):
                    # Scripts, handlers and styles live in same-origin files, so
                    # neither inline code nor style attributes are allowed. This
                    # is defense in depth, not an XSS audit. The local preview
                    # intentionally embeds the demo in an iframe, so
                    # frame-ancestors is left to the hosting gateway.
                    headers["Content-Security-Policy"] = (
                        "default-src 'self'; script-src 'self'; style-src 'self'; "
                        "style-src-attr 'none'; img-src 'self' data:; "
                        "media-src 'self' blob:; connect-src 'self' https://*.supabase.co; "
                        "object-src 'none'; base-uri 'none'; form-action 'self'"
                    )
                    headers["Permissions-Policy"] = (
                        "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
                    )
                if path in ("/demo/auth-callback.html", "/demo/auth-callback.js"):
                    # This page handles one-time Auth tokens. Unlike the demo,
                    # it needs no inline code and should never be framed/cached.
                    headers["Cache-Control"] = "private, no-store"
                    if path.endswith(".html"):
                        headers["Content-Security-Policy"] = (
                            "default-src 'none'; script-src 'self'; style-src 'self'; "
                            "connect-src https://*.supabase.co; object-src 'none'; "
                            "base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
                        )
                if path == "/studio" or path.startswith("/studio/"):
                    # The Studio has no inline scripts or styles. Preview embedding
                    # remains possible; configure frame-ancestors at a real gateway.
                    headers["Content-Security-Policy"] = (
                        "default-src 'self'; script-src 'self'; style-src 'self'; "
                        "img-src 'self' data:; connect-src 'self' https://*.supabase.co; "
                        "object-src 'none'; base-uri 'none'; form-action 'self'"
                    )
                if path in ("/studio-status", "/published/materials"):
                    headers["Cache-Control"] = "no-store"
                if path == "/demo/sw.js":
                    # A cached worker script would keep an old cache policy alive.
                    headers["Cache-Control"] = "no-store"
            await send(message)

        await self.app(scope, receive, guarded_send)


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
# Bound concurrent remote Auth checks as well as model work. These limits are
# per process, so a shared gateway is still required before public exposure.
AUTH_TIMEOUT = 6.0
auth_slots = asyncio.Semaphore(10)
# One API request can execute several model calls; this bounds requests, not
# provider-wide spend. Keep one worker unless a shared gateway enforces quotas.
slots = asyncio.Semaphore(3)


def auth_config() -> tuple[str, str] | None:
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    try:
        parsed = urlsplit(url)
        host = parsed.hostname or ""
        if (parsed.scheme != "https" or not re.fullmatch(r"[a-z0-9-]+\.supabase\.co", host) or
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
    # Body reading is inside the auth/IP gate: unauthenticated clients are
    # rejected before they can hold an unbounded body reader or model slot.
    app.add_middleware(BodyLimitMiddleware)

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
        if auth_slots.locked():
            return JSONResponse({"detail": "Verifikasi akun sedang sibuk. Coba lagi nanti."}, status_code=429)
        await auth_slots.acquire()
        try:
            user_id = await asyncio.wait_for(verify_access_token(token), timeout=AUTH_TIMEOUT)
        except (AuthUnavailable, asyncio.TimeoutError):
            return JSONResponse({"detail": "Verifikasi akun belum tersedia."}, status_code=503)
        finally:
            auth_slots.release()
        if not user_id:
            return JSONResponse({"detail": "Sesi akun tidak valid."}, status_code=401)
        # Editorial CRUD needs more requests than generative calls. The AI
        # assistant still shares the tighter model budget with the tutor.
        editorial = request.url.path.startswith("/api/studio/") and request.url.path != "/api/studio/assist"
        bucket = ("studio:" if editorial else "user:") + user_id
        if not limiter.allow(bucket, 30 if editorial else 6, 300 if editorial else 60) or slots.locked():
            return JSONResponse({"detail": "Batas permintaan tercapai. Coba lagi nanti."}, status_code=429)
        # Set only after verification; handlers must never accept actor IDs from the client.
        request.state.user_id = user_id
        await slots.acquire()
        try:
            return await asyncio.wait_for(call_next(request), timeout=27.0)
        except asyncio.TimeoutError:
            return JSONResponse({"detail": "Permintaan memakan waktu terlalu lama."}, status_code=504)
        finally:
            slots.release()

    # The outermost layer also covers auth, timeout and size-limit failures.
    app.add_middleware(SecurityHeadersMiddleware)
