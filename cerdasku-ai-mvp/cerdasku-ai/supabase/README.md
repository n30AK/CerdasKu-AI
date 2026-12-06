# CerdasKu AI — Supabase

Connected project: **CerdasKu AI** (`fjofliedfngkipqotbhn`, `ap-northeast-1`). The existing initial schema and example seed are followed by student practice RPC/streak migrations and `20261206015029_catalog_practice_sync`. All seven remote migration versions have corresponding files under `migrations/`. For a fresh project apply those files **once in order**. `schema.sql` and `seed.sql` are readable snapshots of the initial migrations, not a current all-in-one schema; don't apply them in addition to the versioned initial migrations.

## Example-catalogue sync

`catalog_practice_events` is separate from server-graded `attempts`, `topic_progress` and `profiles.xp`. It stores user ID, immutable event ID, question slug, correct/incorrect, local date and client timestamp; optional one-time guest imports contain aggregate counts and activity. Chosen options, tutor messages and passwords are not stored. The client evaluates the offline catalogue and can modify its results: these events and derived XP/accuracy are **not authoritative grades**.

RLS is enabled. Authenticated users can `SELECT` and `INSERT` only rows whose `user_id` is their own `auth.uid()`; anon has no access and clients cannot update or delete rows. A primary key on `(user_id,event_id)` plus `ON CONFLICT DO NOTHING` makes retry idempotent. Attempt IDs are random UUIDs; an import uses the user's UUID as its event ID, permitting at most one import per account. Concurrent imports choose the first received; local guest data is not deleted. Events are merged across devices; client clocks affect ordering and review dates. Deleting an auth user cascades to their event data, but the prototype has no self-service account deletion UI: establish deletion, retention, support and backup policies before production.

The migration was deployed to the connected project. A rolled-back SQL test using synthetic, transaction-local auth users checked owner read, duplicate insertion, denial of cross-user reads/writes, and left no test events behind. This tests database policies, **not** the complete browser/Android signup and HTTP flow. Use isolated real test accounts, exercise tokens, expiration, cross-device/offline behavior and all privileged roles before collecting real student data.

## Auth and deployment

The project currently has email auth and signup enabled, email confirmation required, `site_url` set to `http://localhost:3000`, and no custom SMTP configured. The inspected Auth configuration has a six-character server password minimum and CAPTCHA disabled; the eight-character signup minimum in the client is not a server-side control. Review abuse protections and whether signup should remain enabled before a pilot. Configure a real HTTPS site URL, allowed redirects and SMTP before using signup generally; test actual delivery, confirmation, sign-in and recovery. A verification link may currently redirect to localhost after confirmation, requiring the user to return to the app. The sandbox cannot verify email delivery or real-user login end-to-end.

The web `demo/supabase-config.js` and Android build defaults contain only the project's **publishable** key, which is public by design. The service-role/secret key and LLM keys must never be placed in browser code, APKs, Git or logs. The web stores tokens in tab-scoped `sessionStorage`; Android keeps them in memory only. Both retain a separate local event cache per account by default; an explicit logout option clears the active account’s local cache and Nara memory, not cloud data, guest data, or other devices. Unsent changes can be lost. Web sessions are bound to the project origin; legacy unbound sessions require a fresh login. Logging out while offline may remove the local session without revoking the server session. Use HTTPS, harden against XSS, monitor abuse and rate limits, and test production session/recovery behavior.

## Read-only regression checks

Run `tests/read_only_security_checks.sql` as a trusted project operator against the intended project. It opens a read-only transaction and asserts RLS flags and selected effective grants, including denial of direct role/XP updates; it passed against the connected project during development. It does not inspect learner records and is **not** a substitute for HTTP/RLS tests as different users. No live database settings or schema were changed by this check.

## Server-graded flow and remaining safeguards

The original safe RPCs (`get_practice_questions_for_student`, `get_question_for_student`, `submit_answer`) omit the answer key before grading and record server-assessed attempts separately; the offline catalogue UI does not use them. Staff roles must be granted only by a trusted operator, never through signup. Review the existing staff access and school-level boundaries, RLS, data retention, backups, deletion, privacy, consent and protections for minors before real deployment. The AI API scaffold and admin dashboard are not secured or connected production services.

## Studio editorial terpisah

Studio baru memakai Supabase hanya untuk memverifikasi identitas Auth, lalu memeriksa peran Studio di database SQLite privat yang diprovisikan operator; tidak ada migrasi atau perubahan role Supabase untuk fitur ini. Ini **tidak** memperbaiki RLS lama: peran `guru`/`admin` di Supabase masih global, dan belum ada isolasi sekolah/tenant. Jangan menggunakan data pelajar nyata sebelum desain hak akses end-to-end dan audit independen. Lihat `../admin-dashboard/README.md`.
