import asyncio
import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import httpx

import agents
import security


USER_ID = "11111111-1111-4111-8111-111111111111"
HEADERS = {"Authorization": "Bearer token-test", "Content-Type": "application/json"}
BODY = {"question": "Jelaskan soal ini", "history": [], "preference": "campuran",
        "active_question": None, "practice": {"attempts": 0, "correct": 0}}


class ConfigTests(unittest.TestCase):
    def test_auth_configuration_accepts_only_hosted_supabase_publishable_key(self):
        with patch.dict(os.environ, {"SUPABASE_URL": "https://project.supabase.co", "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_public123"}, clear=True):
            self.assertEqual(security.auth_config(), ("https://project.supabase.co", "sb_publishable_public123"))
            for url in ("http://project.supabase.co", "https://other.example", "https://nested.project.supabase.co", "https://project.supabase.co.evil.test", "https://project.supabase.co/path", "https://user@project.supabase.co", "https://project.supabase.co:abc"):
                with patch.dict(os.environ, {"SUPABASE_URL": url}):
                    self.assertIsNone(security.auth_config())
            with patch.dict(os.environ, {"SUPABASE_PUBLISHABLE_KEY": "sb_secret_never"}):
                self.assertIsNone(security.auth_config())

    def test_router_is_bounded_and_does_not_claim_an_internet_search(self):
        self.assertEqual(agents.tutor_specialists("Riset literasi dan perkembangan belajar"), ["progress", "literacy"])
        self.assertEqual(agents.tutor_specialists("Cari referensi persamaan"), ["research"])
        self.assertEqual(agents.tutor_specialists("Jelaskan persamaan"), [])
        self.assertIn("Tidak ada akses pencarian web", agents.AGENTS["research"].instructions)


class VerificationTests(unittest.IsolatedAsyncioTestCase):
    async def test_verification_contacts_only_configured_auth_service(self):
        calls = []

        class FakeClient:
            def __init__(self, **kwargs):
                self.kwargs = kwargs
            async def __aenter__(self):
                return self
            async def __aexit__(self, *args):
                pass
            async def get(self, url, headers):
                calls.append((url, headers, self.kwargs))
                return httpx.Response(200, json={"id": USER_ID, "is_anonymous": False})

        env = {"SUPABASE_URL": "https://project.supabase.co", "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_public123"}
        with patch.dict(os.environ, env, clear=True), patch.object(security.httpx, "AsyncClient", FakeClient):
            self.assertEqual(await security.verify_access_token("access-test"), USER_ID)
        self.assertEqual(calls[0][0], "https://project.supabase.co/auth/v1/user")
        self.assertEqual(calls[0][1]["Authorization"], "Bearer access-test")
        self.assertFalse(calls[0][2]["follow_redirects"])
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(security.AuthUnavailable):
                await security.verify_access_token("access-test")


class ApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        security.limiter = security.RollingLimiter()
        security.auth_slots = asyncio.Semaphore(10)
        security.slots = asyncio.Semaphore(3)
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=agents.app), base_url="http://testserver")

    async def asyncTearDown(self):
        await self.client.aclose()

    async def test_authentication_fails_closed_and_static_demo_is_available(self):
        health = await self.client.get("/health")
        self.assertTrue(health.json()["ok"])
        self.assertEqual((await self.client.get("/demo/")).status_code, 200)
        self.assertEqual((await self.client.post("/api/tutor", json=BODY)).status_code, 401)
        with patch.object(security, "verify_access_token", AsyncMock(return_value=None)):
            self.assertEqual((await self.client.post("/api/tutor", json=BODY, headers=HEADERS)).status_code, 401)
        with patch.object(security, "verify_access_token", AsyncMock(side_effect=security.AuthUnavailable())):
            self.assertEqual((await self.client.post("/api/tutor", json=BODY, headers=HEADERS)).status_code, 503)
        # Legacy endpoints are behind the same gate, not a bypass around Nara.
        self.assertEqual((await self.client.post("/api/ask", json={"question": "halo"})).status_code, 401)

    async def test_private_response_headers_and_public_static_allowlist(self):
        for url in ("/demo/", "/demo/index.html", "/demo/app.js", "/demo/design.css", "/demo/base.css", "/demo/sw.js", "/demo/offline.js", "/demo/manifest.webmanifest", "/demo/assets/icons/icon-96.png"):
            response = await self.client.get(url)
            self.assertEqual(response.status_code, 200, url)
            self.assertEqual(response.headers["x-content-type-options"], "nosniff")
            self.assertEqual(response.headers["referrer-policy"], "no-referrer")
            csp = response.headers["content-security-policy"]
            self.assertIn("object-src 'none'", csp)
            self.assertIn("connect-src 'self' https://*.supabase.co", csp)
            script_directive = next(part for part in csp.split(';') if part.strip().startswith('script-src '))
            self.assertEqual(script_directive.strip(), "script-src 'self'")
            style_directive = next(part for part in csp.split(';') if part.strip().startswith('style-src '))
            self.assertEqual(style_directive.strip(), "style-src 'self'")
            self.assertNotIn("unsafe-inline", csp, "the demo page has no inline scripts, styles or handlers")
            self.assertIn("style-src-attr 'none'", csp)
            self.assertNotIn("frame-ancestors", csp, "local preview must remain embeddable")
            self.assertIn("camera=()", response.headers["permissions-policy"])
        for url in ("/demo/test/demo.test.cjs", "/demo/scripts/generate-bank.cjs", "/demo/package-lock.json",
                    "/demo/node_modules/jsdom/package.json", "/demo/.env", "/demo/assets/.env.png"):
            self.assertEqual((await self.client.get(url)).status_code, 404, url)
        self.assertIn("application/manifest+json", (await self.client.get("/demo/manifest.webmanifest")).headers["content-type"])
        worker = await self.client.get("/demo/sw.js")
        self.assertIn("javascript", worker.headers["content-type"])
        self.assertEqual(worker.headers["cache-control"], "no-store", "a stale worker script would pin an old cache policy")
        for url in ("/demo/auth-callback.html", "/demo/auth-callback.js", "/demo/auth-callback.css"):
            response = await self.client.get(url)
            self.assertEqual(response.status_code, 200, url)
        callback = await self.client.get("/demo/auth-callback.html")
        self.assertEqual(callback.headers["cache-control"], "private, no-store")
        self.assertEqual(callback.headers["referrer-policy"], "no-referrer")
        self.assertIn("frame-ancestors 'none'", callback.headers["content-security-policy"])
        self.assertNotIn("unsafe-inline", callback.headers["content-security-policy"])
        self.assertEqual((await self.client.get("/demo/auth-callback.js")).headers["cache-control"], "private, no-store")
        auth_error = await self.client.post("/api/tutor", json=BODY)
        self.assertEqual(auth_error.status_code, 401)
        self.assertEqual(auth_error.headers["cache-control"], "private, no-store")
        with patch.object(security, "verify_access_token", AsyncMock(return_value=USER_ID)), patch.object(agents, "client", None):
            success = await self.client.post("/api/tutor", json=BODY, headers=HEADERS)
            invalid = await self.client.post("/api/tutor", json={**BODY, "user_id": USER_ID}, headers=HEADERS)
            large = await self.client.post("/api/tutor", content=b"x" * (security.MAX_BODY_BYTES + 1), headers=HEADERS)
        for response, status in ((success, 200), (invalid, 422), (large, 413)):
            self.assertEqual(response.status_code, status)
            self.assertEqual(response.headers["cache-control"], "private, no-store")

    async def test_unauthenticated_requests_are_rejected_before_streaming_body(self):
        async def must_not_read():
            raise AssertionError("unauthenticated body was read")
            yield b"unused"
        with patch.object(security, "verify_access_token", AsyncMock(return_value=None)) as verify:
            missing = await self.client.post("/api/tutor", content=must_not_read(), headers={"Content-Type": "application/json"})
            invalid = await self.client.post("/api/tutor", content=must_not_read(), headers=HEADERS)
        self.assertEqual(missing.status_code, 401)
        self.assertEqual(invalid.status_code, 401)
        self.assertEqual(verify.await_count, 1)

    async def test_auth_verification_concurrency_and_timeout_fail_closed(self):
        security.auth_slots = asyncio.Semaphore(0)
        with patch.object(security, "verify_access_token", AsyncMock(return_value=USER_ID)) as verify:
            response = await self.client.post("/api/tutor", json=BODY, headers=HEADERS)
            self.assertEqual(response.status_code, 429)
            verify.assert_not_awaited()
        security.auth_slots = asyncio.Semaphore(1)
        async def slow_auth(_token):
            await asyncio.sleep(1)
            return USER_ID
        with patch.object(security, "AUTH_TIMEOUT", 0.01), patch.object(security, "verify_access_token", side_effect=slow_auth):
            response = await self.client.post("/api/tutor", json=BODY, headers=HEADERS)
            self.assertEqual(response.status_code, 503)
        self.assertFalse(security.auth_slots.locked(), "a timed-out auth check releases its slot")
        with patch.object(security, "verify_access_token", AsyncMock(return_value=USER_ID)), patch.object(agents, "client", None):
            self.assertEqual((await self.client.post("/api/tutor", json=BODY, headers=HEADERS)).status_code, 200)

    async def test_origin_body_and_validation_are_bounded(self):
        with patch.object(security, "verify_access_token", AsyncMock(return_value=USER_ID)):
            response = await self.client.post("/api/tutor", json=BODY, headers={**HEADERS, "Origin": "https://untrusted.example"})
            self.assertEqual(response.status_code, 403)
            response = await self.client.post("/api/tutor", content="x", headers={"Authorization": "Bearer token-test", "Content-Type": "text/plain"})
            self.assertEqual(response.status_code, 415)

            async def oversized():
                yield b"x" * 20000
                yield b"x" * 20000

            response = await self.client.post("/api/tutor", content=oversized(), headers=HEADERS)
            self.assertEqual(response.status_code, 413, "streamed body must be limited without Content-Length")
            bad = {**BODY, "practice": {"attempts": 2, "correct": 3}}
            self.assertEqual((await self.client.post("/api/tutor", json=bad, headers=HEADERS)).status_code, 422)
            bad = {**BODY, "user_id": USER_ID}
            self.assertEqual((await self.client.post("/api/tutor", json=bad, headers=HEADERS)).status_code, 422)
            bad = {**BODY, "history": [{"role": "system", "content": "malicious"}]}
            self.assertEqual((await self.client.post("/api/tutor", json=bad, headers=HEADERS)).status_code, 422)

    async def test_rate_limits_and_model_free_fallback_are_honest(self):
        with patch.object(security, "verify_access_token", AsyncMock(return_value=USER_ID)), patch.object(agents, "client", None):
            for _ in range(6):
                response = await self.client.post("/api/tutor", json=BODY, headers=HEADERS)
                self.assertEqual(response.status_code, 200)
                self.assertFalse(response.json()["model_used"])
                self.assertEqual(response.json()["agents"], [])
                self.assertIn("belum dikonfigurasi", response.json()["answer"])
            self.assertEqual((await self.client.post("/api/tutor", json=BODY, headers=HEADERS)).status_code, 429)

    async def test_specialists_are_invoked_and_tutor_integrates_bounded_context(self):
        calls = []

        async def fake_agent(name, prompt, query, history=None, **kwargs):
            calls.append((name, prompt, query, history, kwargs))
            return (f"Hasil {name}", True)

        active = {"subject": "Fisika", "topic": "Gerak", "prompt": "Benda jatuh?", "general": ["h = ½gt²"], "quick": ["t = √(2h/g)"], "condition": "dari diam"}
        body = {"question": "Tolong riset dan analisis progres belajar", "preference": "latihan", "active_question": active,
                "history": [{"role": "user", "content": "Pesan terdahulu"}], "practice": {"attempts": 4, "correct": 2}}
        with patch.object(security, "verify_access_token", AsyncMock(return_value=USER_ID)), patch.object(agents, "client", object()), patch.object(agents, "run_agent", side_effect=fake_agent):
            response = await self.client.post("/api/tutor", json=body, headers=HEADERS)
        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertTrue(result["model_used"])
        self.assertEqual(result["agents"], ["tutor", "progress", "research"])
        self.assertEqual([call[0] for call in calls], ["progress", "research", "tutor"])
        progress_data = json.loads(calls[0][1].split("\n", 1)[1])
        self.assertEqual(progress_data["ringkasan_contoh_tidak_resmi"], {"attempts": 4, "correct": 2})
        tutor_prompt = calls[-1][1]
        tutor_data = json.loads(tutor_prompt.split("\n", 1)[1])
        self.assertIsNone(tutor_data["soal_yang_dirujuk"], "an unrelated prompt must not inherit the selected exercise")
        self.assertEqual(set(tutor_data["catatan_spesialis_draf"]), {"progress", "research"})
        self.assertIn("mengingat", tutor_data["pilihan_format_saat_ini"])
        self.assertEqual(calls[-1][3][0].content, "Pesan terdahulu")
        self.assertNotIn(USER_ID, tutor_prompt)

    async def test_explicit_context_and_failed_specialist(self):
        calls = []
        async def fake_agent(name, prompt, query, history=None, **kwargs):
            calls.append((name, prompt, kwargs))
            return ("not available", False) if name == "trick" else ("Jawaban tutor", True)
        body = {**BODY, "question": "Trik cepat untuk soal ini?", "active_question": {
            "subject": "Fisika", "topic": "Jatuh bebas", "prompt": "Benda jatuh", "general": ["langkah"], "quick": ["trik"], "condition": "diam"}}
        with patch.object(security, "verify_access_token", AsyncMock(return_value=USER_ID)), patch.object(agents, "client", object()), patch.object(agents, "run_agent", side_effect=fake_agent):
            result = (await self.client.post("/api/tutor", json=body, headers=HEADERS)).json()
        self.assertEqual(result["agents"], ["tutor"])
        self.assertIn("Jatuh bebas", calls[-1][1])
        self.assertEqual(calls[0][2]["max_tokens"], 320)
        self.assertEqual(calls[-1][2]["max_tokens"], 650)


class BodyLimitTests(unittest.IsolatedAsyncioTestCase):
    async def test_stream_is_coalesced_and_bounded_by_fragments_and_time(self):
        calls, sent = [], []

        async def app(scope, receive, send):
            calls.append(await receive())
            await send({"type": "http.response.start", "status": 200, "headers": []})
            await send({"type": "http.response.body", "body": b"ok"})

        async def send(message):
            sent.append(message)

        scope = {"type": "http", "path": "/api/tutor"}
        chunks = iter([{"type": "http.request", "body": b"ab", "more_body": True},
                       {"type": "http.request", "body": b"cd", "more_body": False}])
        async def receive_chunks():
            return next(chunks)
        await security.BodyLimitMiddleware(app, limit=4, max_chunks=4, timeout=1)(scope, receive_chunks, send)
        self.assertEqual(calls, [{"type": "http.request", "body": b"abcd", "more_body": False}])
        self.assertEqual(sent[0]["status"], 200)

        calls.clear(); sent.clear()
        async def empty_fragments():
            return {"type": "http.request", "body": b"", "more_body": True}
        await security.BodyLimitMiddleware(app, limit=4, max_chunks=3, timeout=1)(scope, empty_fragments, send)
        self.assertFalse(calls)
        self.assertEqual(sent[0]["status"], 413)

        calls.clear(); sent.clear()
        async def slow_body():
            await asyncio.sleep(1)
            return {"type": "http.request", "body": b"{}", "more_body": False}
        await security.BodyLimitMiddleware(app, timeout=0.01)(scope, slow_body, send)
        self.assertFalse(calls)
        self.assertEqual(sent[0]["status"], 408)

        calls.clear(); sent.clear()
        async def disconnected():
            return {"type": "http.disconnect"}
        await security.BodyLimitMiddleware(app)(scope, disconnected, send)
        self.assertFalse(calls)
        self.assertFalse(sent)


class ProviderContractTests(unittest.IsolatedAsyncioTestCase):
    async def test_provider_is_called_with_untrusted_context_and_empty_response_is_not_ai(self):
        create = AsyncMock(return_value=SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=""))]))
        fake = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
        with patch.object(agents, "client", fake):
            _, used = await agents.run_agent("tutor", "Pertanyaan", "query", source_chunks=["### Draf\nIsi"], max_tokens=123)
        self.assertFalse(used)
        arguments = create.await_args.kwargs
        self.assertEqual(arguments["max_tokens"], 123)
        self.assertIn("data tak tepercaya", arguments["messages"][0]["content"])
        self.assertIn("### Draf", arguments["messages"][0]["content"])


if __name__ == "__main__":
    unittest.main()
