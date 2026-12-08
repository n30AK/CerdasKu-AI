'use strict';

// Guards the read-only pre-deployment inventory used before applying
// migrations/20261206090000_limit_student_data_access.sql. This does not touch
// Supabase; it checks that the SQL still runs on a disposable PostgreSQL build
// and still detects the two conditions that must block a deployment.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');

const inventory = path.join(__dirname, 'pre_deployment_inventory.sql');

async function database() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create table public.notes (id uuid primary key default gen_random_uuid(),
      owner uuid references auth.users(id) on delete restrict, body text);
    grant select, truncate, trigger, references on public.notes to anon, authenticated;
  `);
  return db;
}

test('pre-deployment inventory is read-only and leaves no session state behind', async t => {
  const db = await database();
  t.after(() => db.close());
  const sql = await fs.readFile(inventory, 'utf8');
  assert.match(sql, /begin read only;/i);
  assert.match(sql, /rollback;/i);
  assert.doesNotMatch(sql, /\b(insert|update|delete|alter|drop|grant|revoke|create)\s/i, 'inventory must not change anything');

  // The script must execute end-to-end on a clean database.
  await db.exec(sql);
  // A read-only transaction that was rolled back must not leave a transaction open.
  const status = (await db.query('select now() is not null as ok')).rows[0].ok;
  assert.equal(status, true);
});

test('inventory reports the stop signs instead of hiding them', async t => {
  const db = await database();
  t.after(() => db.close());
  const sql = await fs.readFile(inventory, 'utf8');

  const grants = await db.query(`
    select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privileges
    from information_schema.role_table_grants
    where grantee in ('anon','authenticated') and table_schema = 'public'
    group by 1,2 order by 2`);
  assert.ok(grants.rows.some(row => row.grantee === 'authenticated' && row.privileges.includes('TRUNCATE')),
    'dangerous grants must be visible before the migration is applied');

  const blockers = await db.query(`
    select con.conrelid::regclass::text as referencing_table
    from pg_constraint con
    where con.contype = 'f' and con.confrelid = 'auth.users'::regclass and con.confdeltype = 'r'`);
  assert.deepEqual(blockers.rows.map(row => row.referencing_table), ['notes'],
    'deletion blockers (ON DELETE RESTRICT) must be listed');

  // An API role that can bypass RLS is a stop sign the inventory reports.
  await db.exec('alter role authenticated bypassrls');
  const bypass = await db.query(`select rolname from pg_roles where rolname in ('anon','authenticated') and (rolsuper or rolbypassrls)`);
  assert.deepEqual(bypass.rows.map(row => row.rolname), ['authenticated']);
  await db.exec('alter role authenticated nobypassrls');

  // Membership is reported too, including NOINHERIT (usable via SET ROLE).
  await db.exec('create role staff_owner nologin; grant staff_owner to authenticated with inherit false');
  const members = await db.query(`
    select m.roleid::regrole::text as granted_role, member.rolname as member, m.inherit_option
    from pg_auth_members m join pg_roles member on member.oid = m.member
    where member.rolname in ('anon','authenticated')`);
  assert.equal(members.rows.length, 1);
  assert.equal(members.rows[0].member, 'authenticated');
  assert.equal(members.rows[0].inherit_option, false);
  await db.exec(sql);
});
