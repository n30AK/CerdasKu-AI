import asyncio
import json
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from unittest.mock import AsyncMock, patch

import httpx

import agents
import security
import studio
import studio_api

EDITOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
REVIEWER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
PUBLISHER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
ADMIN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"
ANALYST = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"
UNASSIGNED = "ffffffff-ffff-4fff-8fff-ffffffffffff"
IDENTITIES = {"editor": EDITOR, "reviewer": REVIEWER, "publisher": PUBLISHER,
              "admin": ADMIN, "analyst": ANALYST, "unknown": UNASSIGNED}


def material(**updates):
    return {"kind": "materi", "title": "Peluang dasar", "subject": "Matematika", "level": "SMA X",
            "body": "Peluang merupakan ukuran kemungkinan suatu kejadian.", "source_kind": "original",
            "source_name": "Tim contoh", "source_url": "", "rights": "Draf tim contoh untuk pengujian internal.",
            "review_days": 30, "options": [], "answer": "", "explanation": "", "origin": "manual", **updates}


def question(**updates):
    payload = material(kind="soal", title="Satu tambah satu", body="Berapa hasil satu tambah satu?",
                       options=["1", "2", "3", "4"], answer="B", explanation="Satu ditambah satu sama dengan dua.")
    return {**payload, **updates}


CHECKS = {"accuracy": True, "curriculum": True, "source_rights": True, "child_safety": True}


class ValidationTests(unittest.TestCase):
    def test_completeness_and_input_types_do_not_establish_truth_or_licence(self):
        self.assertEqual(studio.validate_content(material(), complete=True)["title"], "Peluang dasar")
        invalid = [
            material(kind=[]), material(source_kind={}), material(origin=[]), material(review_days=True),
            material(source_url="http://example.org/a"), material(source_url="https://user:password@example.org/"),
            material(source_url="https://example.org:bad/"), material(source_kind="licensed", source_url=""),
            material(source_name=""), material(rights=""),
            question(options=["1", "2", "2", "4"]), question(options=["1", "2", "3"]),
            question(answer="E"), question(explanation="singkat"),
        ]
        for payload in invalid:
            with self.subTest(payload=payload), self.assertRaises(studio.StudioError):
                studio.validate_content(payload, complete=True)
        # Drafts can be incomplete, but submission cannot.
        studio.validate_content(material(source_name="", rights=""))
        with self.assertRaises(studio.StudioError):
            studio.validate_content({**material(), "unknown": "extra"})

    def test_sqlite_creation_is_private_and_optimistic_revision_prevents_lost_updates(self):
        with tempfile.TemporaryDirectory() as directory:
            path = str(Path(directory) / "studio.sqlite3")
            store = studio.StudioStore(path)
            self.assertEqual(os.stat(path).st_mode & 0o777, 0o600)
            store.grant_role(EDITOR, "editor")
            item_id = store.create(EDITOR, material())["id"]
            def write(value):
                try:
                    return store.edit(EDITOR, item_id, 1, material(body=f"Isi revisi yang cukup panjang {value}"))
                except studio.StudioError as exc:
                    return exc.status
            with ThreadPoolExecutor(max_workers=2) as pool:
                outcomes = list(pool.map(write, ["satu", "dua"]))
            self.assertEqual(sum(isinstance(value, dict) for value in outcomes), 1)
            self.assertIn(409, outcomes)
            self.assertEqual(store.state(EDITOR)["items"][0]["revision"], 2)

    def test_a_prior_reviewer_cannot_publish_even_if_another_reviewer_approves(self):
        with tempfile.TemporaryDirectory() as directory:
            store = studio.StudioStore(str(Path(directory) / "studio.sqlite3"))
            for user, role in ((EDITOR,"editor"), (REVIEWER,"reviewer"), (REVIEWER,"publisher"),
                               (ADMIN,"reviewer"), (PUBLISHER,"publisher")):
                store.grant_role(user, role)
            item_id = store.create(EDITOR, material())["id"]
            store.submit(EDITOR, item_id, 1)
            store.review(REVIEWER, item_id, 1, "changes", {key:False for key in CHECKS}, "Tambahkan contoh yang lebih jelas.")
            store.edit(EDITOR, item_id, 1, material(body="Isi baru yang sudah diperbaiki secara manusia."))
            store.submit(EDITOR, item_id, 2)
            store.review(ADMIN, item_id, 2, "approve", CHECKS, "Revisi baru telah diperiksa.")
            with self.assertRaises(studio.StudioError) as denied:
                store.publish(REVIEWER, item_id, 2)
            self.assertEqual(denied.exception.status, 403)
            self.assertTrue(store.publish(PUBLISHER, item_id, 2)["ok"])

    def test_due_scan_is_idempotent_and_withdrawal_cancels_open_tasks(self):
        with tempfile.TemporaryDirectory() as directory:
            store = studio.StudioStore(str(Path(directory) / "studio.sqlite3"))
            for user, role in ((EDITOR,"editor"), (REVIEWER,"reviewer"), (PUBLISHER,"publisher")):
                store.grant_role(user, role)
            item_id = store.create(EDITOR, material())["id"]
            store.submit(EDITOR, item_id, 1)
            store.review(REVIEWER, item_id, 1, "approve", CHECKS, "Telah ditinjau manusia.")
            result = store.publish(PUBLISHER, item_id, 1, today=date(2026, 1, 1))
            self.assertEqual(result["next_review"], "2026-01-31")
            self.assertEqual(store.scan_due(EDITOR, today=date(2026, 1, 30))["created"], 0)
            self.assertEqual(store.scan_due(EDITOR, today=date(2026, 1, 31))["created"], 1)
            self.assertEqual(store.scan_due(EDITOR, today=date(2026, 2, 1))["created"], 0)
            self.assertEqual(len(store.state(EDITOR)["tasks"]), 1)
            store.withdraw(PUBLISHER, item_id, "Ada kekeliruan pada contoh.")
            self.assertEqual(store.state(EDITOR)["tasks"], [])
            self.assertEqual(store.public_materials(), [])
            self.assertEqual(store.state(EDITOR)["items"][0]["status"], "withdrawn")


class StudioHttpTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = str(Path(self.temp.name) / "studio.sqlite3")
        self.env = patch.dict(os.environ, {"STUDIO_DB_PATH": self.path, "SUPABASE_URL": "https://project.supabase.co",
                                          "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_public123"}, clear=True)
        self.env.start()
        studio_api._cached = None
        self.store = studio.StudioStore(self.path)
        for role in ("editor", "reviewer", "publisher", "admin", "analyst"):
            self.store.grant_role(IDENTITIES[role], role)
        self.store.grant_role(EDITOR, "reviewer")
        self.store.grant_role(EDITOR, "publisher")
        self.store.grant_role(REVIEWER, "publisher")
        security.limiter = security.RollingLimiter()
        security.auth_slots = asyncio.Semaphore(10)
        security.slots = asyncio.Semaphore(3)
        self.auth = patch.object(security, "verify_access_token", AsyncMock(side_effect=lambda token: IDENTITIES.get(token)))
        self.auth.start()
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=agents.app), base_url="http://testserver")

    async def asyncTearDown(self):
        await self.client.aclose()
        self.auth.stop()
        self.env.stop()
        studio_api._cached = None
        self.temp.cleanup()

    async def call(self, role, action, data=None):
        return await self.client.post("/api/studio/" + action, json=data or {}, headers={"Authorization": "Bearer " + role})

    async def test_static_allowlist_disabled_configuration_and_auth_are_fail_closed(self):
        for url in ("/studio/", "/studio/index.html", "/studio/studio.css", "/studio/studio.js"):
            response = await self.client.get(url)
            self.assertEqual(response.status_code, 200, url)
            self.assertIn("script-src 'self'", response.headers["content-security-policy"])
            self.assertNotIn("unsafe-inline", response.headers["content-security-policy"])
        for url in ("/studio/README.md", "/studio/.env", "/studio/studio.sqlite3", "/studio/../ai-agents/studio.py"):
            self.assertEqual((await self.client.get(url)).status_code, 404, url)
        self.assertEqual((await self.client.post("/api/studio/state", json={})).status_code, 401)
        self.assertEqual((await self.call("unknown", "state")).status_code, 403)
        self.assertEqual((await self.call("editor", "grant", {"user_id":UNASSIGNED,"role":"publisher"})).status_code, 404)
        self.assertEqual((await self.call("editor", "create", {"content":material(),"user_id":PUBLISHER})).status_code, 422)
        self.assertEqual((await self.client.get("/api/studio/state")).status_code, 405)
        with patch.dict(os.environ, {"STUDIO_DB_PATH": ""}):
            self.assertFalse((await self.client.get("/studio-status")).json()["configured"])
            public = await self.client.get("/published/materials")
            self.assertEqual(public.json(), {"enabled": False, "materials": []})
            self.assertEqual(public.headers["cache-control"], "no-store")
            self.assertEqual((await self.call("editor", "state")).status_code, 503)

    async def test_human_separation_revisions_public_projection_and_withdrawal(self):
        # Analyst cannot inspect editorial payloads or write.
        analyst_state = (await self.call("analyst", "state")).json()
        self.assertEqual(analyst_state["items"], [])
        self.assertEqual((await self.call("analyst", "create", {"content":material()})).status_code, 403)
        created = await self.call("editor", "create", {"content":material(source_name="", rights="")})
        self.assertEqual(created.status_code, 200)
        item_id, revision = created.json()["id"], created.json()["revision"]
        version = {"id":item_id, "revision":revision}
        self.assertEqual((await self.call("editor", "submit", version)).status_code, 400)
        self.assertEqual((await self.client.get("/published/materials")).json()["materials"], [])
        edited = await self.call("editor", "edit", {**version,"content":material(body="Isi pertama yang ditinjau oleh manusia.")})
        self.assertEqual(edited.json()["revision"], 2)
        self.assertEqual((await self.call("editor", "submit", version)).status_code, 409)
        version["revision"] = 2
        self.assertEqual((await self.call("editor", "submit", version)).status_code, 200)
        self.assertEqual((await self.call("publisher", "publish", version)).status_code, 409)
        review = {**version,"decision":"approve","checks":CHECKS,"note":"Periksa isi dan hak penggunaan."}
        self.assertEqual((await self.call("editor", "review", review)).status_code, 403, "author cannot self-review even with reviewer role")
        self.assertEqual((await self.call("reviewer", "review", {**review,"checks":{**CHECKS,"child_safety":False}})).status_code, 400)
        self.assertEqual((await self.call("reviewer", "review", review)).status_code, 200)
        self.assertEqual((await self.call("reviewer", "publish", version)).status_code, 403, "reviewer cannot also publish")
        self.assertEqual((await self.call("editor", "publish", version)).status_code, 403, "author cannot also publish")
        published = await self.call("publisher", "publish", version)
        self.assertEqual(published.status_code, 200)
        self.assertTrue(published.json()["next_review"])
        feed = (await self.client.get("/published/materials")).json()["materials"]
        self.assertEqual(len(feed), 1)
        self.assertEqual(feed[0]["body"], "Isi pertama yang ditinjau oleh manusia.")
        self.assertFalse({"options", "answer", "author_id", "reviewer_id", "approved_by"} & set(feed[0]))
        # Editing never changes the already published snapshot; approval is invalidated.
        edited = await self.call("editor", "edit", {**version,"content":material(body="Isi revisi baru yang belum disetujui.")})
        self.assertEqual(edited.json()["revision"], 3)
        history = (await self.call("reviewer", "history", {"id":item_id})).json()
        self.assertEqual([v["revision"] for v in history["revisions"]], [3, 2, 1])
        self.assertEqual(history["revisions"][1]["payload"]["body"], "Isi pertama yang ditinjau oleh manusia.")
        self.assertEqual(history["reviews"][0]["reviewer_id"], REVIEWER)
        self.assertEqual((await self.call("analyst", "history", {"id":item_id})).status_code, 403)
        self.assertEqual((await self.call("publisher", "publish", {"id":item_id,"revision":3})).status_code, 409)
        self.assertEqual((await self.client.get("/published/materials")).json()["materials"][0]["body"], "Isi pertama yang ditinjau oleh manusia.")
        self.assertEqual((await self.call("publisher", "withdraw", {"id":item_id,"reason":"salah"})).status_code, 400)
        self.assertEqual((await self.call("publisher", "withdraw", {"id":item_id,"reason":"Materi perlu koreksi sebelum dibaca."})).status_code, 200)
        self.assertEqual((await self.client.get("/published/materials")).json()["materials"], [])
        state = (await self.call("admin", "state")).json()
        self.assertEqual(state["items"][0]["status"], "draft", "withdrawal must not discard a new draft")
        self.assertTrue(any(a["action"] == "withdraw" and "koreksi" in a["details"] for a in state["audit"]))
        self.store.revoke_role(EDITOR, "editor")
        self.assertEqual((await self.call("editor", "edit", {"id":item_id,"revision":3,"content":material()})).status_code, 403)

    async def test_question_answer_key_is_never_in_public_feed(self):
        created = (await self.call("editor", "create", {"content":question()})).json()
        version = {"id":created["id"],"revision":1}
        self.assertEqual((await self.call("editor", "submit", version)).status_code, 200)
        self.assertEqual((await self.call("reviewer", "review", {**version,"decision":"approve","checks":CHECKS,"note":"Kunci dan soal sudah dicek."})).status_code, 200)
        self.assertEqual((await self.call("publisher", "publish", version)).status_code, 200)
        self.assertEqual((await self.client.get("/published/materials")).json()["materials"], [])

    async def test_assistant_requires_consent_and_editor_and_never_saves_or_publishes(self):
        request = {"kind":"materi","subject":"Fisika","topic":"Gerak lurus","level":"SMA X","consent":True}
        with patch.object(agents, "client", None):
            self.assertEqual((await self.call("editor", "assist", request)).status_code, 503)
        with patch.object(agents, "client", object()):
            self.assertEqual((await self.call("analyst", "assist", request)).status_code, 403)
            self.assertEqual((await self.call("editor", "assist", {**request,"consent":False})).status_code, 422)
            calls = []
            async def fake_agent(name, prompt, query, **kwargs):
                calls.append((name, prompt, kwargs))
                return ("Catatan perlu diperiksa" if name == "research" else "Draf materi untuk editor.", True)
            with patch.object(agents, "run_agent", side_effect=fake_agent):
                response = await self.call("editor", "assist", request)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["agents"], ["research", "tutor"])
        self.assertTrue(response.json()["needs_human_review"])
        self.assertFalse(response.json()["published"])
        self.assertEqual([call[0] for call in calls], ["research", "tutor"])
        self.assertIn("Catatan perlu diperiksa", calls[1][1])
        self.assertNotIn(EDITOR, calls[1][1])
        self.assertEqual((await self.call("admin", "state")).json()["items"], [])
        self.assertEqual((await self.client.get("/published/materials")).json()["materials"], [])


if __name__ == "__main__":
    unittest.main()
