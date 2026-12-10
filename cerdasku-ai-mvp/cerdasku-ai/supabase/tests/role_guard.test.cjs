'use strict';

// Guards migrations/20261210120000_protect_profile_privilege_columns.sql.
//
// The real risk this covers: profile protection currently lives in a column
// grant only. If anyone later grants table-level UPDATE (a very common
// debugging shortcut), a student could promote themselves to admin and, via
// is_staff(), edit the whole catalogue. The trigger must stop that even when
// the grant exists — that is exactly what the "hostile grant" case proves.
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
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.role() returns text language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated;
  `);
  const files = (await fs.readdir(migrations)).filter(name => name.endsWith('.sql')).sort();
  for (const file of files) await db.exec(await fs.readFile(path.join(migrations, file), 'utf8'));

  // Supabase's service_role owns broad access; the migration only tightens the
  // two client roles, so reproduce that here instead of expecting it.
  const tables = (await db.query(`
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'`)).rows.map(row => row.relname);
  for (const table of tables) await db.exec(`grant all on table public.${table} to service_role`);

  const student = randomUUID();
  const other = randomUUID();
  await db.query('insert into auth.users (id,email) values ($1,$2),($3,$4)',
    [student, 'student@example.invalid', other, 'other@example.invalid']);
  return { db, student, other };
}

async function as(db, role, id, fn) {
  await db.query("select set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claim.role',$2,false)", [id || '', role]);
  await db.exec(`set role ${role}`);
  try { return await fn(); }
  finally { await db.exec('reset role'); }
}

test('student cannot change role, xp or streak even with table-level UPDATE', async t => {
  const { db, student } = await fixture();
  t.after(() => db.close());

  // Hostile precondition: hand the student everything the paranoid version of
  // this scenario assumes. Without the trigger all three updates would succeed.
  await db.exec('grant update on public.profiles to authenticated');
  await db.exec('grant select, update on public.profiles to authenticated');

  await as(db, 'authenticated', student, async () => {
    await assert.rejects(db.query("update public.profiles set role='admin' where id=$1", [student]),
      /client roles cannot change privilege columns/, 'role escalation must be blocked');
    await assert.rejects(db.query('update public.profiles set xp=99999 where id=$1', [student]),
      /client roles cannot change privilege columns/, 'xp must stay server-side');
    await assert.rejects(db.query('update public.profiles set streak=365 where id=$1', [student]),
      /client roles cannot change privilege columns/, 'streak must stay server-side');
    // The four harmless profile fields must still work.
    const updated = await db.query("update public.profiles set full_name='Nama Baru', school='SMA 1' where id=$1 returning full_name, school", [student]);
    assert.equal(updated.rows[0].full_name, 'Nama Baru');
    assert.equal(updated.rows[0].school, 'SMA 1');
    // A no-op "update" that leaves the privilege columns untouched is fine.
    await db.query("update public.profiles set full_name='Lagi' where id=$1", [student]);
  });
});

test('the guard does not block owner, service or signup flows', async t => {
  const { db, student, other } = await fixture();
  t.after(() => db.close());

  // No client role claim: migrations and trusted jobs must still work.
  await db.query("update public.profiles set role='guru' where id=$1", [other]);
  assert.equal((await db.query('select role from public.profiles where id=$1', [other])).rows[0].role, 'guru');

  // service_role claim is internal; the guard only watches anon/authenticated.
  await db.query("select set_config('request.jwt.claim.role','service_role',false)");
  await db.exec('set role service_role');
  await db.query("update public.profiles set xp=1234 where id=$1", [student]);
  await db.exec('reset role');
  assert.equal((await db.query('select xp from public.profiles where id=$1', [student])).rows[0].xp, 1234);

  // A brand-new signup still receives its 'siswa' profile through the trigger.
  const fresh = randomUUID();
  await db.query('insert into auth.users (id,email) values ($1,$2)', [fresh, 'fresh@example.invalid']);
  assert.equal((await db.query('select role from public.profiles where id=$1', [fresh])).rows[0].role, 'siswa');
});

test('the guard cannot be called as an RPC by clients', async t => {
  const { db } = await fixture();
  t.after(() => db.close());
  for (const role of ['anon', 'authenticated']) {
    const allowed = (await db.query(
      "select has_function_privilege($1,'public.protect_profile_privilege_columns()','execute') as allowed",
      [role])).rows[0].allowed;
    assert.equal(allowed, false, `${role} must not execute the guard directly`);
  }
});

test('the trigger survives re-running the migration', async t => {
  const { db } = await fixture();
  t.after(() => db.close());
  const sql = await fs.readFile(
    path.join(migrations, '20261210120000_protect_profile_privilege_columns.sql'), 'utf8');
  await db.exec(sql); // drop trigger if exists + create: idempotent
  const triggers = await db.query(
    "select count(*)::int as n from pg_trigger where tgname = 'trg_protect_profile_privileges'");
  assert.equal(triggers.rows[0].n, 1);
});
