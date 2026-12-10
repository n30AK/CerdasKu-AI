# Deploying the student-data boundary migration

**Status: APPLIED on 2026-12-10.** Both `20261206090000_limit_student_data_access.sql` and `20261210120000_protect_profile_privilege_columns.sql` are deployed to the CerdasKu project; see `DEPLOYMENT_RECORD_20261210.md` for the evidence. This runbook stays as the standing procedure for the next migration (staging project, JWT/HTTP tests, device tests and independent audit are still open).

**Original status note (kept for context):** `migrations/20261206090000_limit_student_data_access.sql` is the only unreleased migration in this repository. It is **not** applied to any connected project from this workspace. Do not merge-and-apply: merging a pull request does not run this migration, and applying it needs owner approval, a backup, and a staging rehearsal.

> Keep the general rule even though it no longer applies literally: copy nothing from this repository into a project you were not asked to change. (The connector previously resolved to another organisation's project; it now resolves to the CerdasKu project only, and the migrations in this directory were applied there on 2026-12-10.)

## What the migration changes

| Area | Before | After |
|---|---|---|
| `guru`/`admin` reads of learner rows | global read of every profile, attempt, progress row and badge | own rows only (staff can still manage shared content) |
| `anon` table access | broad default grants | no table access |
| `anon`/`authenticated` DDL-ish grants | `TRUNCATE`, `TRIGGER`, `REFERENCES` on 14 tables | revoked |
| Roles that can bypass RLS | not checked | deployment fails closed if `anon`/`authenticated` is superuser, `BYPASSRLS`, or has **any** role membership (including `NOINHERIT`) |

It deletes no rows and creates no tenant model. Staff reports, integrations and any client that relied on anonymous table access will break — that is intentional.

## 1 · Pre-flight (read only, on the target project)

```bash
# Trusted operator, target project only. Saves evidence with the change record.
psql "$CERDASKU_DB_URL" -f supabase/tests/pre_deployment_inventory.sql > preflight-$(date +%F).txt
psql "$CERDASKU_DB_URL" -f supabase/tests/read_only_security_checks.sql >> preflight-$(date +%F).txt
```

Stop and escalate if block 1 (API role bypassing RLS) or block 2 (a role that `anon`/`authenticated` can `SET ROLE` into) is non-empty. **Block 2b is context, not a stop sign** — it lists the roles that hold the API roles (`postgres`, `authenticator`, `supabase_realtime_admin`), which every Supabase project has, so it is expected to be non-empty.
 Record block 3 (grants to be revoked) and block 4 (foreign keys that can block auth-user deletion) and hand both to the product owner.

## 2 · Rehearse offline

```bash
cd supabase/tests && npm ci --ignore-scripts && npm test
```

The suite applies the **real ordered migrations** to a disposable PostgreSQL 17 build, then exercises student A/B, `guru`, `admin`, `anon` and a simulated service role, including rollback on inherited privileges. It also runs `preflight.test.cjs`, which proves the inventory above still executes and still reports stop signs.

This is not a Supabase test: no real JWT, PostgREST, Storage, network or concurrency is exercised.

## 3 · Back up before touching the project

```bash
pg_dump --schema-only --no-owner "$CERDASKU_DB_URL" > schema-before-$(date +%F).sql
psql "$CERDASKU_DB_URL" -f supabase/tests/pre_deployment_grants_snapshot.sql \
  > grants-before-$(date +%F).txt
```

`pre_deployment_grants_snapshot.sql` is read-only (`begin read only` … `rollback`) and prints, in order: table grants with a **paste-ready `grant …` restore line** per table and grantee, column-level grants (a table-level `REVOKE` does not remove those, so replaying only the table grants can leave a client *less* privileged than before), the full policy list with both expressions, and RLS flags plus owners. `tests/snapshot.test.cjs` proves it stays read-only, never crashes on a fresh database, and still prints the restore statement.

A `pg_dump` restores tables and data; it does not restore who was allowed to read them. Confirm a **restore** of that backup into a scratch database, not just that the dump file exists. A backup nobody restored is not a rollback plan.

## 4 · Staging first

Apply to a separate staging project with synthetic accounts, then:

1. `psql ... -f supabase/tests/post_hardening_security_checks.sql` (metadata must now pass).
2. Run `node supabase/tests/http-isolation-check.cjs` with the six environment variables described in `README.md`. It is GET-only and needs real tokens — never a service key, never real learner data.
3. Sign in as student A/B on web and **on Android**, answer a question and confirm sync still works. Android specifically must still load the exam catalogue (`GET /rest/v1/subjects`) — that call is the reason `subjects` keeps `select` for `authenticated`. Confirm a `guru` account can no longer read another learner.
4. Rehearse **rollback**: on staging, replay the `grant …` lines from `grants-before-*.txt` and re-create the policies from the same file, then confirm the old behaviour returns. Then decide whether that old behaviour is acceptable — if not, roll back by restoring, not by silently re-granting. Note that the snapshot also lists the *before* grants you may deliberately not want back.

## 5 · Production window

- Announce the outage window; the migration runs atomically.
- Apply through the project's migration manager so history matches the repository, never by pasting into a client.
- Watch for `permission denied` errors from existing clients and staff reports in the first hours.
- Only then consider the migration "deployed". Record commit, date, operator, preflight output, staging results and rollback rehearsal.

## 6 · Still open after this migration

- No self-service account/cloud-data deletion; the FK references listed in preflight block 1 are unresolved.
- No per-school/tenant model; `guru`/`admin` remain global roles with no school boundary.
- `service_role` and `SECURITY DEFINER` functions still bypass RLS by design.
- No independent security audit, no HTTP write tests, no JWT/expiry/concurrency coverage.
- Rate limits are per process and in memory.

These stay on `RELEASE_CHECKLIST.md`; this migration is one P0 step, not a launch gate pass.
