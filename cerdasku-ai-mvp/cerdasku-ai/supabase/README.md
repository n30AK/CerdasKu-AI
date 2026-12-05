# CerdasKu AI — Supabase

Project: `CerdasKu AI` (`fjofliedfngkipqotbhn`, `ap-northeast-1`).

## Deployment status

The connected Supabase project has been provisioned from this workspace on 5 Dec 2026:

- Migration `20261205130623_cerdasku_initial_schema` — database tables, RLS, auth profile trigger, safe question/answer RPCs, and grants.
- Migration `20261205130645_cerdasku_seed_learning_content` — 8 subjects, 16 topics, 7 example tricks, 4 example questions, and 8 badges.

Verified live row counts: **8 subjects · 16 topics · 7 tricks · 4 questions · 8 badges**. The project had no existing `public` tables before deployment. Keep `schema.sql` / `seed.sql` and `migrations/` in sync when changing the database. Run the seed migration only once; it is not a general-purpose repeatable seed.

## Files

- `schema.sql` — readable initial schema and RLS definition.
- `seed.sql` — readable example content. Example material is a starting point, not a complete or officially reviewed curriculum.
- `migrations/` — versioned SQL equivalents corresponding to the remote migration history. Check migration status before deploying subsequent schema changes.

## Important security/operations notes

- Create staff accounts, then grant `guru`/`admin` roles only through a trusted SQL editor or backend. Do not expose role assignment in signup UI.
- The Android client should call `get_question_for_student` for the prompt and `submit_answer` to grade server-side. Never expose `correct_answer` through an ordinary student `SELECT`.
- Service-role keys and model API keys belong only in trusted backend secret storage, never in Android, browser JavaScript, or Git.
- Before real student data is collected, review RLS with student/guru/admin test accounts, school-level access boundaries, data retention, backup, privacy, and legal requirements.
