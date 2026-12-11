'use strict';

// Guards migrations/20261210140000_account_deletion_foreign_keys.sql.
//
// The bug this prevents is not theoretical: on the live project an auth-user
// deletion fails with a foreign-key error as soon as the user has an agent log,
// a material or a quiz. Students cannot be deleted at all, which quietly breaks
// every privacy promise in the release checklist.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');

const migrations = path.resolve(__dirname, '../migrations');

async function fixture() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create role supabase_auth_admin nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
    grant usage on schema auth to supabase_auth_admin;
    grant insert on auth.users to supabase_auth_admin;
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.role() returns text language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated;
  `);
  const files = (await fs.readdir(migrations)).filter(name => name.endsWith('.sql')).sort();
  assert.ok(files.some(name => name.includes('account_deletion_foreign_keys')),
    'the deletion migration must exist');
  for (const file of files) await db.exec(await fs.readFile(path.join(migrations, file), 'utf8'));

  const student = randomUUID();
  const teacher = randomUUID();
  await db.query('insert into auth.users (id,email) values ($1,$2),($3,$4)',
    [student, 'student@example.invalid', teacher, 'teacher@example.invalid']);
  await db.query("update public.profiles set role='guru' where id=$1", [teacher]);
  return { db, student, teacher };
}

test('every profile foreign key can survive a deletion', async t => {
  const db = new PGlite({ extensions: { pgcrypto } });
  t.after(() => db.close());
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create role supabase_auth_admin nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create function auth.role() returns text language sql stable as $$ select null::text $$;
    grant usage on schema auth to anon, authenticated, service_role, supabase_auth_admin;
    grant usage on schema public to anon, authenticated;
  `);
  for (const file of (await fs.readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(await fs.readFile(path.join(migrations, file), 'utf8'));
  }

  const blockers = await db.query(`
    select conrelid::regclass::text as tbl, conname, confdeltype
    from pg_constraint
    where contype = 'f' and confrelid = 'public.profiles'::regclass
      and confdeltype in ('a', 'r')
    order by 1`);
  assert.deepEqual(blockers.rows, [],
    'no foreign key may use NO ACTION/RESTRICT against profiles after this migration');

  const kinds = await db.query(`
    select conrelid::regclass::text as tbl, confdeltype::text as confdeltype
    from pg_constraint
    where contype = 'f' and confrelid = 'public.profiles'::regclass
    order by 1`);
  // `::regclass` deparses with or without the schema depending on search_path.
  const byTable = Object.fromEntries(kinds.rows.map(row => [
    String(row.tbl).replace(/^public\./, ''), row.confdeltype,
  ]));
  assert.equal(byTable.agent_logs, 'n',
    'logs survive as unlinked audit evidence, not as personal data');
  assert.equal(byTable.materials, 'n', 'staff content survives with its author removed');
  assert.equal(byTable.quizzes, 'n');
  assert.equal(Object.keys(byTable).length, 7, JSON.stringify(byTable));
});

test('deleting a student removes their private rows and keeps shared content', async t => {
  const { db, student, teacher } = await fixture();
  t.after(() => db.close());

  // Give the student everything that used to block deletion.
  await db.query(
    "insert into public.agent_logs (student_id, agent_name, input, output, tokens_used) values ($1,'nara',$2,$3,12)",
    [student, 'Saya kelas 9 di SMPN 1, jelaskan pecahan', 'Ada tiga cara membandingkan pecahan...']);
  await db.query("insert into public.materials (title, created_by) values ('Materi siswa', $1)", [student]);
  await db.query("insert into public.quizzes (title, created_by) values ('Kuis siswa', $1)", [student]);
  // And staff content that must survive a teacher deletion.
  await db.query("insert into public.materials (title, created_by) values ('Materi guru', $1)", [teacher]);

  await db.query('delete from auth.users where id = $1', [student]);

  assert.equal((await db.query('select 1 from public.profiles where id=$1', [student])).rows.length, 0,
    'profile cascades from auth.users');
  const logs = await db.query('select student_id, input, output, tokens_used from public.agent_logs');
  assert.equal(logs.rows.length, 1, 'the transcript stays as evidence for safety review');
  assert.equal(logs.rows[0].student_id, null, 'the row no longer points at the deleted student');
  assert.equal(logs.rows[0].input, null, "the student's own words are removed");
  assert.ok((logs.rows[0].output || '').includes('membandingkan pecahan'),
    "the model's answer is kept so a harmful reply can still be reviewed");
  assert.equal(logs.rows[0].tokens_used, 12, 'impersonal cost data is untouched');
  const materials = await db.query('select title, created_by from public.materials order by title');
  assert.equal(materials.rows.length, 2, 'content rows are kept, not deleted');
  const mine = materials.rows.find(row => row.title === 'Materi siswa');
  assert.equal(mine.created_by, null,
    'the deleted author is nulled so the row no longer identifies them');
  const staff = materials.rows.find(row => row.title === 'Materi guru');
  assert.equal(staff.created_by, teacher, 'someone else\'s authorship is untouched');

  // A teacher leaving must not delete the school's content.
  await db.query('delete from auth.users where id = $1', [teacher]);
  const afterTeacher = await db.query('select count(*)::int as n from public.materials');
  assert.equal(afterTeacher.rows[0].n, 2, 'staff deletion still keeps every material');
});

test('the migration is re-runnable without leaving the old constraint behind', async t => {
  const { db } = await fixture();
  t.after(() => db.close());
  const sql = await fs.readFile(
    path.join(migrations, '20261210140000_account_deletion_foreign_keys.sql'), 'utf8');
  await db.exec(sql);
  const rows = await db.query(`
    select conname from pg_constraint
    where contype='f' and confrelid='public.profiles'::regclass
      and conrelid in ('public.agent_logs'::regclass,'public.materials'::regclass,'public.quizzes'::regclass)
    order by 1`);
  assert.equal(rows.rows.length, 3, JSON.stringify(rows.rows));
});

test('anonymising one account leaves other students and staff untouched', async t => {
  const { db, student, teacher } = await fixture();
  t.after(() => db.close());

  const other = randomUUID();
  await db.query('insert into auth.users (id,email) values ($1,$2)', [other, 'other@example.invalid']);
  const log = "insert into public.agent_logs (student_id, agent_name, input, output) values ($1,'nara',$2,$3)";
  await db.query(log, [student, 'hapus saya', 'jawaban A']);
  await db.query(log, [other, 'pertanyaan lain', 'jawaban B']);
  await db.query(log, [teacher, 'pertanyaan guru', 'jawaban C']);

  await db.query('delete from auth.users where id = $1', [student]);

  const rows = await db.query('select student_id, input, output from public.agent_logs order by output');
  assert.equal(rows.rows.length, 3, 'no log row is deleted by the anonymisation');
  const byOutput = Object.fromEntries(rows.rows.map(r => [r.output, r]));
  assert.equal(byOutput['jawaban A'].input, null, 'the deleted student\'s prompt is gone');
  assert.equal(byOutput['jawaban B'].input, 'pertanyaan lain', 'another student keeps their record');
  assert.equal(byOutput['jawaban B'].student_id, other);
  assert.equal(byOutput['jawaban C'].input, 'pertanyaan guru', 'staff logs are unaffected');
});
