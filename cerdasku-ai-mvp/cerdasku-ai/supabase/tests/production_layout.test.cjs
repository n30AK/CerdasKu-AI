'use strict';

// Reproduces the *actual* grant layout observed read-only on the CerdasKu
// project (audit 2026-12-08) and applies the real migration on top of it.
//
// isolation.test.cjs approximates Supabase's defaults with DEFAULT PRIVILEGES,
// which gives every table the same privileges. Production does not look like
// that: `profiles`, `attempts`, `topic_progress` held only
// REFERENCES/SELECT/TRIGGER/TRUNCATE, `catalog_practice_events` held only
// INSERT/SELECT, and content tables held everything. This test closes that gap:
// if the migration or its verification depends on the uniform layout, it fails
// here instead of during the production window.
//
// PGlite is not the connected PostgreSQL service: no PostgREST, JWT or real
// role setup is exercised. This is the schema/privilege rehearsal only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');

const migrations = path.resolve(__dirname, '../migrations');

// Grants exactly as observed on the live project, per table family.
const readOnlyish = ['REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE'];
const contentType = ['DELETE', 'INSERT', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE'];

const productionGrants = {
  anon: {
    agent_logs: contentType, attempts: readOnlyish, badges: contentType,
    leaderboard_snapshots: contentType, materials: contentType, profiles: readOnlyish,
    questions: readOnlyish, quiz_questions: contentType, quizzes: contentType,
    student_badges: contentType, subjects: contentType, topic_progress: readOnlyish,
    topics: contentType, tricks: contentType,
  },
  authenticated: {
    agent_logs: contentType, attempts: readOnlyish, badges: contentType,
    catalog_practice_events: ['INSERT', 'SELECT'], leaderboard_snapshots: contentType,
    materials: contentType, profiles: readOnlyish, questions: contentType,
    quiz_questions: contentType, quizzes: contentType, student_badges: contentType,
    subjects: contentType, topic_progress: readOnlyish, topics: contentType, tricks: contentType,
  },
};

async function productionLikeFixture() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create role supabase_auth_admin nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
    grant usage on schema auth to supabase_auth_admin;
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.role() returns text language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated;
  `);

  const files = (await fs.readdir(migrations)).filter(name => name.endsWith('.sql')).sort();
  const hardeningName = files.find(name => name.endsWith('_limit_student_data_access.sql'));
  assert.ok(hardeningName, 'hardening migration must exist');
  for (const file of files.slice(0, files.indexOf(hardeningName))) {
    await db.exec(await fs.readFile(path.join(migrations, file), 'utf8'));
  }

  // Replace whatever the migrations granted with the observed production layout,
  // so the starting point matches the live project instead of a guess.
  const tables = (await db.query(`
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' order by 1`)).rows.map(row => row.relname);
  for (const role of ['anon', 'authenticated']) {
    for (const table of tables) {
      await db.exec(`revoke all on table public.${table} from ${role}`);
      const privileges = productionGrants[role][table];
      if (privileges) await db.exec(`grant ${privileges.join(', ')} on table public.${table} to ${role}`);
    }
  }
  // Sanity: the fixture must really look like production, otherwise the test is
  // just a slower copy of isolation.test.cjs.
  const granted = await db.query(`
    select table_name, string_agg(distinct privilege_type, ',' order by privilege_type) as privileges
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated' and table_name = 'profiles'
    group by 1`);
  assert.equal(granted.rows[0].privileges, 'REFERENCES,SELECT,TRIGGER,TRUNCATE');

  const ids = { alice: randomUUID(), bob: randomUUID(), teacher: randomUUID() };
  for (const [label, id] of Object.entries(ids)) {
    await db.query('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3::jsonb)',
      [id, `${label}@example.invalid`, JSON.stringify({ full_name: label })]);
  }
  await db.query("update public.profiles set role = 'guru' where id = $1", [ids.teacher]);

  return { db, ids, hardening: await fs.readFile(path.join(migrations, hardeningName), 'utf8') };
}

async function as(db, role, id, fn) {
  await db.query("select set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claim.role',$2,false)", [id || '', role]);
  await db.exec(`set role ${role}`);
  try { return await fn(); }
  finally { await db.exec('reset role'); }
}

test('the real migration applies cleanly on the production grant layout', async t => {
  const { db, ids, hardening } = await productionLikeFixture();
  t.after(async () => db.close());

  // Before: staff can read every profile, which is the whole point of the change.
  const before = await as(db, 'authenticated', ids.teacher, () =>
    db.query('select id from public.profiles'));
  assert.equal(before.rows.length, 3, 'old staff-wide read must exist in the fixture');

  await db.exec(hardening);

  // After: the fail-closed verification inside the migration passed, personal
  // rows are owner-only, and the Android catalogue read still works.
  await as(db, 'authenticated', ids.teacher, async () => {
    const own = await db.query('select id from public.profiles');
    assert.deepEqual(own.rows.map(row => row.id), [ids.teacher]);
    const subjects = await db.query('select id from public.subjects');
    assert.ok(subjects.rows.length > 0, 'Android GET /rest/v1/subjects must keep working');
  });
  for (const role of ['anon', 'authenticated']) {
    for (const privilege of ['TRUNCATE', 'TRIGGER', 'REFERENCES']) {
      const allowed = (await db.query('select has_table_privilege($1,$2,$3) as allowed',
        [role, 'public.subjects', privilege])).rows[0].allowed;
      assert.equal(allowed, false, `${role} must lose ${privilege} on subjects`);
    }
  }
  const anonRead = (await db.query("select has_any_column_privilege('anon','public.subjects','SELECT') as allowed")).rows[0].allowed;
  assert.equal(anonRead, false, 'anon must lose every content column');
});

test('post-deployment metadata checks pass on the production layout', async t => {
  const { db, hardening } = await productionLikeFixture();
  t.after(async () => db.close());
  await db.exec(hardening);
  await db.exec(await fs.readFile(path.join(__dirname, 'post_hardening_security_checks.sql'), 'utf8'));
});

test('the rollback snapshot taken from the production layout replays cleanly', async t => {
  const { db, hardening } = await productionLikeFixture();
  t.after(async () => db.close());

  // Read the snapshot while the production layout is still in place.
  const snapshot = (await db.query(`
    select format('grant %s on table public.%I to %I;',
                  string_agg(distinct privilege_type, ', ' order by privilege_type), table_name, grantee) as restore
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon','authenticated')
    group by grantee, table_schema, table_name`)).rows.map(row => row.restore);
  assert.ok(snapshot.length >= 25, 'snapshot must cover the broad production layout');
  assert.ok(snapshot.some(line => line.includes('on table public.subjects to authenticated')),
    'the snapshot must be able to restore subjects');

  await db.exec(hardening);
  // Applying the migration must not make the captured restore statements invalid.
  await db.exec(snapshot.join('\n'));
  assert.equal((await db.query("select has_table_privilege('authenticated','public.subjects','UPDATE') as allowed")).rows[0].allowed,
    true, 'replayed rollback grants restore the previous privileges');
});
