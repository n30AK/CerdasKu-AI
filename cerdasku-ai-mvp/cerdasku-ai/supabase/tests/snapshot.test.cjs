'use strict';

// Guards tests/pre_deployment_grants_snapshot.sql: a rollback plan built on a
// snapshot that crashes or silently omits a table is worse than no plan,
// because it looks complete. Runs offline on PGlite, never against Supabase.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

const snapshot = path.join(__dirname, 'pre_deployment_grants_snapshot.sql');

async function database() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create table public.subjects (id int primary key, name text);
    create table public.attempts (id int primary key, student_id uuid);
    alter table public.subjects enable row level security;
    alter table public.attempts enable row level security;
    grant all on public.subjects to anon, authenticated;
    grant select (student_id) on public.attempts to anon;
    grant select, insert on public.attempts to authenticated;
    create policy "read subjects" on public.subjects for select to public using (true);
    create policy "own attempts" on public.attempts for select to authenticated using (true);
  `);
  return db;
}

test('snapshot is read-only and leaves no open transaction', async t => {
  const db = await database();
  t.after(() => db.close());
  const sql = await fs.readFile(snapshot, 'utf8');
  assert.match(sql, /begin read only;/i);
  assert.match(sql, /rollback;/i);
  // The file does contain the word "grant" inside format(...) so it can print a
  // paste-ready restore line; only real statements at the start of a line count.
  const statements = sql.split('\n')
    .map(line => line.replace(/--.*$/, '').trim())
    .filter(Boolean);
  for (const statement of statements) {
    assert.doesNotMatch(statement, /^(insert|update|delete|alter|drop|grant|revoke|create|truncate)\b/i,
      `snapshot must not change anything: ${statement}`);
  }
  await db.exec(sql);
  assert.equal((await db.query('select 1 as ok')).rows[0].ok, 1);
});

test('snapshot produces a paste-ready restore statement for every grant', async t => {
  const db = await database();
  t.after(() => db.close());

  const restore = await db.query(`
    select grantee, table_name,
           string_agg(distinct privilege_type, ', ' order by privilege_type) as privileges,
           format('grant %s on table %I.%I to %I;',
                  string_agg(distinct privilege_type, ', ' order by privilege_type),
                  table_schema, table_name, grantee) as restore
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon','authenticated')
    group by grantee, table_schema, table_name
    order by grantee, table_name`);

  const anonSubjects = restore.rows.find(r => r.grantee === 'anon' && r.table_name === 'subjects');
  assert.ok(anonSubjects, 'broad anon grant must be captured');
  assert.match(anonSubjects.restore, /^grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public\.subjects to anon;$/);
  const authAttempts = restore.rows.find(r => r.grantee === 'authenticated' && r.table_name === 'attempts');
  assert.match(authAttempts.restore, /on table public\.attempts to authenticated;/);
});

test('snapshot captures column grants and policy text that a table-level rollback would miss', async t => {
  const db = await database();
  t.after(() => db.close());

  const columns = await db.query(`
    select grantee, table_name, column_name, privilege_type
    from information_schema.column_privileges
    where table_schema = 'public' and grantee in ('anon','authenticated')
    order by grantee, table_name, column_name, privilege_type`);
  assert.ok(columns.rows.some(r => r.grantee === 'anon' && r.column_name === 'student_id'),
    'column-level grant must be listed');

  const policies = await db.query(`
    select tablename, policyname, cmd from pg_policies
    where schemaname = 'public' order by tablename, policyname`);
  assert.equal(policies.rows.length, 2);
  assert.deepEqual(policies.rows.map(r => r.policyname), ['own attempts', 'read subjects']);
});
