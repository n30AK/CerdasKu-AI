"""Single-server editorial pilot. Not a production or multi-tenant service.

Staff are authenticated by the API and roles are provisioned out of band by a
trusted operator. No student records or certificate issuance are stored here.
"""
from __future__ import annotations

import argparse
import json
import os
import sqlite3
import uuid
from contextlib import closing, contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

ROLES = frozenset({"editor", "reviewer", "publisher", "analyst", "admin"})
CHECKS = frozenset({"accuracy", "curriculum", "source_rights", "child_safety"})
SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS staff_roles (
  user_id TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (user_id, role)
);
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY, status TEXT NOT NULL, revision INTEGER NOT NULL,
  created_by TEXT NOT NULL, approved_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS revisions (
  item_id TEXT NOT NULL REFERENCES items(id), revision INTEGER NOT NULL,
  author_id TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY (item_id, revision)
);
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY, item_id TEXT NOT NULL, revision INTEGER NOT NULL,
  reviewer_id TEXT NOT NULL, decision TEXT NOT NULL, checks TEXT NOT NULL,
  note TEXT NOT NULL, created_at TEXT NOT NULL,
  FOREIGN KEY (item_id, revision) REFERENCES revisions(item_id, revision)
);
CREATE TABLE IF NOT EXISTS publications (
  item_id TEXT PRIMARY KEY REFERENCES items(id), revision INTEGER NOT NULL,
  payload TEXT NOT NULL, published_by TEXT NOT NULL, published_at TEXT NOT NULL,
  next_review TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS review_tasks (
  id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES items(id), revision INTEGER NOT NULL,
  due_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL,
  UNIQUE (item_id, revision, due_date)
);
CREATE TABLE IF NOT EXISTS audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT NOT NULL, action TEXT NOT NULL,
  object_id TEXT NOT NULL, details TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
);
"""


class StudioError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def today_utc() -> date:
    return datetime.now(timezone.utc).date()


def valid_uuid(value: str) -> str:
    try:
        return str(uuid.UUID(str(value)))
    except (TypeError, ValueError, AttributeError):
        raise StudioError("ID tidak valid.") from None


def bounded_text(value, label: str, maximum: int, minimum: int = 0) -> str:
    if not isinstance(value, str):
        raise StudioError(f"{label} tidak valid.")
    value = value.strip()
    if len(value) < minimum or len(value) > maximum:
        raise StudioError(f"{label} harus berisi {minimum}–{maximum} karakter.")
    return value


def validate_content(value, *, complete: bool = False) -> dict:
    """Validate structure, not truth or rights. All clients render text as text."""
    if not isinstance(value, dict):
        raise StudioError("Isi draf tidak valid.")
    allowed = {"kind", "title", "subject", "level", "body", "source_kind", "source_name", "source_url", "rights", "review_days", "options", "answer", "explanation", "origin"}
    if set(value) - allowed:
        raise StudioError("Ada bidang draf yang tidak dikenal.")
    kind = value.get("kind")
    if not isinstance(kind, str) or kind not in {"materi", "soal"}:
        raise StudioError("Jenis draf tidak valid.")
    source_kind = value.get("source_kind")
    if not isinstance(source_kind, str) or source_kind not in {"original", "licensed"}:
        raise StudioError("Jenis sumber tidak valid.")
    origin = value.get("origin", "manual")
    if not isinstance(origin, str) or origin not in {"manual", "ai"}:
        raise StudioError("Asal draf tidak valid.")
    days = value.get("review_days", 90)
    if type(days) is not int or not 7 <= days <= 365:
        raise StudioError("Interval peninjauan harus 7–365 hari.")
    source_url = bounded_text(value.get("source_url", ""), "URL sumber", 500)
    if source_url:
        try:
            parsed = urlsplit(source_url)
            if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
                raise ValueError()
            _ = parsed.port  # Reject malformed ports.
        except ValueError:
            raise StudioError("URL sumber harus HTTPS dan tidak mengandung kredensial.") from None
    if complete and source_kind == "licensed" and not source_url:
        raise StudioError("Cantumkan URL HTTPS untuk sumber berlisensi sebelum mengirim review.")
    options = value.get("options", [])
    if not isinstance(options, list) or len(options) > 5:
        raise StudioError("Opsi soal tidak valid.")
    options = [bounded_text(x, "Opsi", 400) for x in options]
    answer = bounded_text(value.get("answer", ""), "Kunci", 1)
    explanation = bounded_text(value.get("explanation", ""), "Pembahasan", 3000)
    if complete and kind == "soal":
        if len(options) < 4 or any(not x for x in options) or len(set(x.casefold() for x in options)) != len(options):
            raise StudioError("Soal memerlukan 4–5 opsi berbeda dan tidak kosong.")
        if not answer or answer not in "ABCDE" or ord(answer) - ord("A") >= len(options):
            raise StudioError("Kunci harus cocok dengan salah satu opsi.")
        if len(explanation) < 10:
            raise StudioError("Pembahasan minimal 10 karakter sebelum dikirim untuk review.")
    return {
        "kind": kind,
        "title": bounded_text(value.get("title", ""), "Judul", 180, 3),
        "subject": bounded_text(value.get("subject", ""), "Mata pelajaran", 80, 2),
        "level": bounded_text(value.get("level", ""), "Jenjang", 80, 1),
        "body": bounded_text(value.get("body", ""), "Isi", 8000, 10),
        "source_kind": source_kind,
        "source_name": bounded_text(value.get("source_name", ""), "Nama sumber", 200, 3 if complete else 0),
        "source_url": source_url,
        "rights": bounded_text(value.get("rights", ""), "Keterangan hak pakai", 500, 10 if complete else 0),
        "review_days": days, "options": options, "answer": answer, "explanation": explanation, "origin": origin,
    }


class StudioStore:
    def __init__(self, db_path: str):
        path = Path(db_path).expanduser().resolve()
        if not path.parent.is_dir():
            raise StudioError("Direktori database Studio belum tersedia.", 503)
        try:
            # Existence is operator-controlled; restrict permissions for new files.
            fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.close(fd)
        except FileExistsError:
            pass
        if not path.is_file():
            raise StudioError("Lokasi database Studio tidak valid.", 503)
        self.path = str(path)
        with closing(self.connect()) as con:
            con.executescript(SCHEMA)

    def connect(self):
        con = sqlite3.connect(self.path, timeout=10, isolation_level=None)
        con.row_factory = sqlite3.Row
        con.execute("PRAGMA foreign_keys = ON")
        return con

    @contextmanager
    def transaction(self):
        con = self.connect()
        try:
            con.execute("BEGIN IMMEDIATE")
            yield con
            con.commit()
        except BaseException:
            con.rollback()
            raise
        finally:
            con.close()

    @staticmethod
    def _roles(con, actor: str) -> set[str]:
        return {row[0] for row in con.execute("SELECT role FROM staff_roles WHERE user_id = ?", (actor,))}

    @classmethod
    def _require(cls, con, actor: str, *roles: str):
        if not cls._roles(con, actor).intersection(roles):
            raise StudioError("Akun ini tidak memiliki izin untuk tindakan tersebut.", 403)

    # Only a trusted operator running the local CLI can grant/revoke roles.
    def grant_role(self, user_id: str, role: str):
        actor = valid_uuid(user_id)
        if role not in ROLES:
            raise StudioError("Peran tidak dikenal.")
        with self.transaction() as con:
            con.execute("INSERT OR IGNORE INTO staff_roles(user_id, role) VALUES (?, ?)", (actor, role))
            self._audit(con, "operator", "grant_role", actor, {"role": role})

    def revoke_role(self, user_id: str, role: str):
        actor = valid_uuid(user_id)
        if role not in ROLES:
            raise StudioError("Peran tidak dikenal.")
        with self.transaction() as con:
            con.execute("DELETE FROM staff_roles WHERE user_id = ? AND role = ?", (actor, role))
            self._audit(con, "operator", "revoke_role", actor, {"role": role})

    def roles(self, actor: str) -> set[str]:
        actor = valid_uuid(actor)
        with closing(self.connect()) as con:
            return self._roles(con, actor)

    def require(self, actor: str, *roles: str):
        actor = valid_uuid(actor)
        with closing(self.connect()) as con:
            self._require(con, actor, *roles)

    @staticmethod
    def _audit(con, actor, action, item_id, details=None):
        con.execute("INSERT INTO audit_events(actor_id, action, object_id, details, created_at) VALUES (?, ?, ?, ?, ?)",
                    (actor, action, item_id, json.dumps(details or {}, ensure_ascii=False), timestamp()))

    @staticmethod
    def _item(con, item_id, version):
        item_id = valid_uuid(item_id)
        if type(version) is not int or version < 1:
            raise StudioError("Versi draf tidak valid.")
        row = con.execute("SELECT * FROM items WHERE id = ?", (item_id,)).fetchone()
        if not row:
            raise StudioError("Draf tidak ditemukan.", 404)
        if row["revision"] != version:
            raise StudioError("Draf telah berubah; muat ulang sebelum melanjutkan.", 409)
        return row

    def state(self, actor: str) -> dict:
        actor = valid_uuid(actor)
        with closing(self.connect()) as con:
            # Read one consistent snapshot, including roles, while another operator
            # may be updating the database. Mutations re-check roles under a write lock.
            con.execute("BEGIN")
            roles = self._roles(con, actor)
            if not roles:
                raise StudioError("Akun belum diberi peran Studio oleh operator.", 403)
            items, tasks = [], []
            if roles & {"editor", "reviewer", "publisher", "admin"}:
                rows = con.execute("""SELECT i.*, r.author_id, r.payload, p.active AS published,
                           p.revision AS published_revision, p.next_review, p.published_at
                    FROM items i JOIN revisions r ON r.item_id=i.id AND r.revision=i.revision
                    LEFT JOIN publications p ON p.item_id=i.id ORDER BY i.updated_at DESC, i.id LIMIT 500""").fetchall()
                for row in rows:
                    item = dict(row)
                    item["payload"] = json.loads(item["payload"])
                    review = con.execute("SELECT revision, reviewer_id, decision, checks, note, created_at FROM reviews WHERE item_id=? ORDER BY rowid DESC LIMIT 1", (row["id"],)).fetchone()
                    item["latest_review"] = dict(review) if review else None
                    if review:
                        item["latest_review"]["checks"] = json.loads(review["checks"])
                    items.append(item)
                tasks = [dict(row) for row in con.execute("SELECT * FROM review_tasks WHERE status='open' ORDER BY due_date LIMIT 500")]
            audit = [dict(row) for row in con.execute("SELECT actor_id, action, object_id, details, created_at FROM audit_events ORDER BY id DESC LIMIT 80")] if "admin" in roles else []
        return {"actor": actor, "roles": sorted(roles), "items": items, "tasks": tasks, "audit": audit}

    def history(self, actor: str, item_id: str) -> dict:
        actor, item_id = valid_uuid(actor), valid_uuid(item_id)
        with closing(self.connect()) as con:
            con.execute("BEGIN")
            self._require(con, actor, "editor", "reviewer", "publisher", "admin")
            if not con.execute("SELECT 1 FROM items WHERE id=?", (item_id,)).fetchone():
                raise StudioError("Draf tidak ditemukan.", 404)
            versions = [dict(row) for row in con.execute(
                "SELECT revision, author_id, payload, created_at FROM revisions WHERE item_id=? ORDER BY revision DESC LIMIT 50", (item_id,))]
            reviews = [dict(row) for row in con.execute(
                "SELECT revision, reviewer_id, decision, checks, note, created_at FROM reviews WHERE item_id=? ORDER BY rowid DESC LIMIT 50", (item_id,))]
            for version in versions:
                version["payload"] = json.loads(version["payload"])
            for review in reviews:
                review["checks"] = json.loads(review["checks"])
            return {"revisions": versions, "reviews": reviews}

    def create(self, actor: str, content):
        actor, content, item_id, now = valid_uuid(actor), validate_content(content), str(uuid.uuid4()), timestamp()
        with self.transaction() as con:
            self._require(con, actor, "editor")
            con.execute("INSERT INTO items VALUES (?, 'draft', 1, ?, NULL, ?, ?)", (item_id, actor, now, now))
            con.execute("INSERT INTO revisions VALUES (?, 1, ?, ?, ?)", (item_id, actor, json.dumps(content, ensure_ascii=False), now))
            self._audit(con, actor, "create_draft", item_id, {"revision": 1})
        return {"id": item_id, "revision": 1}

    def edit(self, actor: str, item_id: str, version: int, content):
        actor, content = valid_uuid(actor), validate_content(content)
        with self.transaction() as con:
            self._require(con, actor, "editor")
            row = self._item(con, item_id, version)
            if row["status"] == "review":
                raise StudioError("Draf sedang ditinjau; tunggu keputusan peninjau.", 409)
            next_version, now = version + 1, timestamp()
            con.execute("INSERT INTO revisions VALUES (?, ?, ?, ?, ?)", (row["id"], next_version, actor, json.dumps(content, ensure_ascii=False), now))
            con.execute("UPDATE items SET revision=?, status='draft', approved_by=NULL, updated_at=? WHERE id=?", (next_version, now, row["id"]))
            self._audit(con, actor, "revise", row["id"], {"revision": next_version})
        return {"id": row["id"], "revision": next_version}

    def submit(self, actor: str, item_id: str, version: int):
        actor = valid_uuid(actor)
        with self.transaction() as con:
            self._require(con, actor, "editor")
            row = self._item(con, item_id, version)
            if row["status"] not in {"draft", "changes"}:
                raise StudioError("Status draf tidak dapat dikirim untuk review.", 409)
            content = json.loads(con.execute("SELECT payload FROM revisions WHERE item_id=? AND revision=?", (row["id"], version)).fetchone()[0])
            validate_content(content, complete=True)
            con.execute("UPDATE items SET status='review', updated_at=? WHERE id=?", (timestamp(), row["id"]))
            self._audit(con, actor, "submit_review", row["id"], {"revision": version})
        return {"ok": True}

    def review(self, actor: str, item_id: str, version: int, decision: str, checks, note: str):
        actor, note = valid_uuid(actor), bounded_text(note, "Catatan peninjau", 1000, 10)
        if decision not in {"approve", "changes"} or not isinstance(checks, dict) or set(checks) != CHECKS or any(type(v) is not bool for v in checks.values()):
            raise StudioError("Keputusan atau daftar pemeriksaan tidak valid.")
        if decision == "approve" and not all(checks.values()):
            raise StudioError("Semua pemeriksaan wajib diselesaikan sebelum persetujuan.")
        with self.transaction() as con:
            self._require(con, actor, "reviewer")
            row = self._item(con, item_id, version)
            if row["status"] != "review":
                raise StudioError("Draf tidak sedang dalam antrean review.", 409)
            if con.execute("SELECT 1 FROM revisions WHERE item_id=? AND author_id=? LIMIT 1", (row["id"], actor)).fetchone():
                raise StudioError("Penulis item tidak boleh meninjau itemnya sendiri.", 403)
            con.execute("INSERT INTO reviews VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                        (str(uuid.uuid4()), row["id"], version, actor, decision, json.dumps(checks), note, timestamp()))
            con.execute("UPDATE items SET status=?, approved_by=?, updated_at=? WHERE id=?",
                        ("approved" if decision == "approve" else "changes", actor if decision == "approve" else None, timestamp(), row["id"]))
            self._audit(con, actor, "review_" + decision, row["id"], {"revision": version})
        return {"ok": True}

    def publish(self, actor: str, item_id: str, version: int, *, today: date | None = None):
        actor, today = valid_uuid(actor), today or today_utc()
        with self.transaction() as con:
            self._require(con, actor, "publisher")
            row = self._item(con, item_id, version)
            if row["status"] != "approved" or not row["approved_by"]:
                raise StudioError("Hanya revisi yang disetujui peninjau dapat diterbitkan.", 409)
            author = con.execute("SELECT 1 FROM revisions WHERE item_id=? AND author_id=? LIMIT 1", (row["id"], actor)).fetchone()
            reviewer = con.execute("SELECT 1 FROM reviews WHERE item_id=? AND reviewer_id=? LIMIT 1", (row["id"], actor)).fetchone()
            if author or reviewer:
                raise StudioError("Penerbit harus berbeda dari penulis dan peninjau item ini.", 403)
            payload = con.execute("SELECT payload FROM revisions WHERE item_id=? AND revision=?", (row["id"], version)).fetchone()[0]
            content = validate_content(json.loads(payload), complete=True)
            next_review = (today + timedelta(days=content["review_days"])).isoformat()
            now = timestamp()
            con.execute("""INSERT INTO publications VALUES (?, ?, ?, ?, ?, ?, 1)
                ON CONFLICT(item_id) DO UPDATE SET revision=excluded.revision, payload=excluded.payload,
                published_by=excluded.published_by, published_at=excluded.published_at,
                next_review=excluded.next_review, active=1""", (row["id"], version, payload, actor, now, next_review))
            con.execute("UPDATE items SET status='published', updated_at=? WHERE id=?", (now, row["id"]))
            con.execute("UPDATE review_tasks SET status='completed' WHERE item_id=? AND status='open'", (row["id"],))
            self._audit(con, actor, "publish", row["id"], {"revision": version, "next_review": next_review})
        return {"ok": True, "next_review": next_review}

    def withdraw(self, actor: str, item_id: str, reason: str):
        actor, item_id, reason = valid_uuid(actor), valid_uuid(item_id), bounded_text(reason, "Alasan penarikan", 500, 10)
        with self.transaction() as con:
            self._require(con, actor, "publisher")
            row = con.execute("SELECT active, revision FROM publications WHERE item_id=?", (item_id,)).fetchone()
            if not row or not row["active"]:
                raise StudioError("Materi terbit tidak ditemukan.", 404)
            con.execute("UPDATE publications SET active=0 WHERE item_id=?", (item_id,))
            con.execute("UPDATE items SET status=CASE WHEN status='published' THEN 'withdrawn' ELSE status END, updated_at=? WHERE id=?", (timestamp(), item_id))
            con.execute("UPDATE review_tasks SET status='cancelled' WHERE item_id=? AND status='open'", (item_id,))
            self._audit(con, actor, "withdraw", item_id, {"revision": row["revision"], "reason": reason})
        return {"ok": True}

    def scan_due(self, actor: str, *, today: date | None = None, system: bool = False):
        actor = "operator" if system else valid_uuid(actor)
        today, created = today or today_utc(), 0
        with self.transaction() as con:
            if not system:
                self._require(con, actor, "editor", "publisher", "admin")
            rows = con.execute("SELECT item_id, revision, next_review FROM publications WHERE active=1 AND next_review<=?", (today.isoformat(),)).fetchall()
            for row in rows:
                cursor = con.execute("INSERT OR IGNORE INTO review_tasks(id,item_id,revision,due_date,status,created_at) VALUES(?,?,?,?, 'open', ?)",
                                     (str(uuid.uuid4()), row["item_id"], row["revision"], row["next_review"], timestamp()))
                if cursor.rowcount:
                    created += 1
                    self._audit(con, actor, "review_due", row["item_id"], {"revision": row["revision"], "due": row["next_review"]})
        return {"created": created}

    def public_materials(self) -> list[dict]:
        with closing(self.connect()) as con:
            rows = con.execute("SELECT item_id, revision, payload, published_at, next_review FROM publications WHERE active=1 AND json_extract(payload, '$.kind')='materi' ORDER BY published_at DESC, item_id LIMIT 100").fetchall()
        result = []
        for row in rows:
            content = json.loads(row["payload"])
            if content["kind"] != "materi":
                continue  # Questions and their answer keys are never returned by this feed.
            result.append({"id": row["item_id"], "revision": row["revision"], "published_at": row["published_at"],
                           "next_review": row["next_review"], **{key: content[key] for key in
                           ("title", "subject", "level", "body", "source_kind", "source_name", "source_url", "rights")}})
        return result


def main():
    parser = argparse.ArgumentParser(description="Kelola peran dan peninjauan Studio oleh operator tepercaya.")
    parser.add_argument("--db", required=True, help="Path database Studio lokal (di luar web root).")
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("grant", "revoke"):
        sub = commands.add_parser(name)
        sub.add_argument("--user", required=True, help="UUID user Supabase yang diverifikasi operator")
        sub.add_argument("--role", required=True, choices=sorted(ROLES))
    commands.add_parser("scan-due", help="Buat tugas peninjauan yang jatuh tempo secara idempoten")
    args = parser.parse_args()
    try:
        store = StudioStore(args.db)
        if args.command == "grant":
            store.grant_role(args.user, args.role)
            print("Peran diberikan. Pastikan identitas dan kewenangan akun telah diverifikasi.")
        elif args.command == "revoke":
            store.revoke_role(args.user, args.role)
            print("Peran dicabut.")
        else:
            print(json.dumps(store.scan_due("operator", system=True), ensure_ascii=False))
    except (StudioError, OSError, sqlite3.Error) as exc:
        parser.exit(1, f"Studio tidak dapat dipakai: {exc}\n")


if __name__ == "__main__":
    main()
