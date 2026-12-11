'use strict';

// Offline integration tests exercise the actual ordered SQL migrations on a
// disposable PostgreSQL 17/PGlite database. Auth roles/claims are test doubles:
// this does not replace Supabase HTTP, JWT, Storage, or service-role testing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');

const migrations = path.resolve(__dirname, '../migrations');
const personal = ['profiles', 'attempts', 'topic_progress', 'student_badges', 'leaderboard_snapshots', 'agent_logs', 'catalog_practice_events'];
const content = ['subjects', 'topics', 'materials', 'tricks', 'questions', 'quizzes', 'quiz_questions', 'badges'];

async function fixture() {
  const db = new PGlite({ extensions: { pgcrypto } });
  try {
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
      -- Approximate Supabase's broad default table grants to expose privileges
      -- that RLS does not protect, especially TRUNCATE.
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    `);
    const files = (await fs.readdir(migrations)).filter(name => name.endsWith('.sql')).sort();
    const hardeningFiles = files.filter(name => name.endsWith('_limit_student_data_access.sql'));
    assert.equal(hardeningFiles.length, 1, 'exactly one privacy migration exists');
    const hardeningIndex = files.indexOf(hardeningFiles[0]);
    for (const file of files.slice(0, hardeningIndex)) await db.exec(await fs.readFile(path.join(migrations, file), 'utf8'));
    const ids = { alice: randomUUID(), bob: randomUUID(), teacher: randomUUID(), admin: randomUUID() };
    for (const [label, id] of Object.entries(ids)) {
      await db.query('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3::jsonb)',
        [id, `${label}@example.invalid`, JSON.stringify({ full_name: label })]);
    }
    await db.query("update public.profiles set role = 'guru' where id = $1", [ids.teacher]);
    await db.query("update public.profiles set role = 'admin' where id = $1", [ids.admin]);
    const question = (await db.query('select id from public.questions limit 1')).rows[0].id;
    for (const id of [ids.alice, ids.bob]) {
      await db.query("insert into public.attempts (student_id,question_id,answer,is_correct,time_spent) values ($1,$2,'A',false,0)", [id, question]);
      await db.query('insert into public.student_badges (student_id,badge_id) select $1,id from public.badges limit 1', [id]);
      await db.query("insert into public.catalog_practice_events (user_id,event_id,kind,question_id,correct,day,occurred_at) values ($1,$2,'attempt','test-question',true,current_date,now())", [id, randomUUID()]);
      await db.query("insert into public.leaderboard_snapshots (student_id,xp) values ($1,10)", [id]);
      await db.query("insert into public.agent_logs (student_id,agent_name,input,output) values ($1,'test','synthetic','synthetic')", [id]);
    }
    return { db, ids, question,
      hardening: await fs.readFile(path.join(migrations, hardeningFiles[0]), 'utf8'),
      followups: files.slice(hardeningIndex + 1),
    };
  } catch (error) { await db.close(); throw error; }
}

async function as(db, role, id, fn) {
  // All IDs are generated locally above. These are simulated claims, not JWTs.
  await db.query("select set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claim.role',$2,false)", [id || '', role]);
  await db.exec(`set role ${role}`);
  try { return await fn(); }
  finally { await db.exec('reset role'); }
}

async function rows(db, table, column) {
  return (await db.query(`select ${column}::text as id from public.${table} order by ${column}`)).rows.map(row => row.id);
}

test('migration removes global staff access and dangerous API-role grants without breaking owner flows', async t => {
  const { db, ids, question, hardening, followups } = await fixture();
  t.after(async () => db.close());
  // Verify the regression matters: the old global staff policy reads all four.
  assert.equal((await as(db, 'authenticated', ids.teacher, () => rows(db, 'profiles', 'id'))).length, 4);
  assert.equal((await db.query("select has_table_privilege('authenticated','public.attempts','TRUNCATE') as allowed")).rows[0].allowed, true);
  // Hypothetical stray column grants are also removed by the migration.
  await db.exec(`grant update (role) on public.profiles to authenticated;
                 grant select (name) on public.subjects to anon;
                 grant references (name) on public.subjects to authenticated`);
  // Inherited access is not removed by revoking a grant from the API role.
  // Rehearse a failed atomic migration and verify the old policies survive it.
  await db.exec(`create role accidental_reader nologin;
                 grant select on public.subjects to accidental_reader;
                 grant accidental_reader to anon`);
  await db.exec('begin');
  await assert.rejects(db.exec(hardening), /Unexpected inherited anon privilege/);
  await db.exec('rollback; revoke accidental_reader from anon');
  assert.equal((await as(db, 'authenticated', ids.teacher, () => rows(db, 'profiles', 'id'))).length, 4);
  // An API role that can assume a bypass-RLS role is rejected as well.
  await db.exec('grant service_role to authenticated');
  await db.exec('begin');
  await assert.rejects(db.exec(hardening), /membership in an RLS-bypassing role/);
  await db.exec('rollback; revoke service_role from authenticated');
  // A NOINHERIT membership can still SET ROLE to a non-BYPASSRLS table owner.
  // Effective privileges alone do not catch that path to disabling/bypassing RLS.
  await db.exec(`create role accidental_owner nologin;
                 alter table public.profiles owner to accidental_owner;
                 grant accidental_owner to authenticated with inherit false`);
  assert.equal((await db.query("select pg_has_role('authenticated','accidental_owner','usage') as inherited")).rows[0].inherited, false);
  await as(db, 'authenticated', ids.bob, async () => {
    await db.exec('set role accidental_owner');
    assert.equal((await rows(db, 'profiles', 'id')).length, 4, 'table owners bypass RLS after SET ROLE');
  });
  await db.exec('begin');
  await assert.rejects(db.exec(hardening), /Unexpected API-role membership/);
  await db.exec(`rollback;
                 revoke accidental_owner from authenticated;
                 alter table public.profiles owner to postgres;
                 drop role accidental_owner`);
  assert.equal((await as(db, 'authenticated', ids.teacher, () => rows(db, 'profiles', 'id'))).length, 4,
    'the rejected atomic migration must not leave partial policies');
  await db.exec(hardening);
  // Future migrations must not silently undo these protections either.
  for (const file of followups) await db.exec(await fs.readFile(path.join(migrations, file), 'utf8'));
  await db.exec(await fs.readFile(path.join(__dirname, 'post_hardening_security_checks.sql'), 'utf8'));

  await t.test('student, guru and admin see only their own profile and practice rows', async () => {
    for (const id of Object.values(ids)) {
      await as(db, 'authenticated', id, async () => {
        assert.deepEqual(await rows(db, 'profiles', 'id'), [id]);
        for (const [table, column] of [['attempts','student_id'], ['topic_progress','student_id'], ['student_badges','student_id'], ['catalog_practice_events','user_id']]) {
          assert.deepEqual(await rows(db, table, column), [ids.alice, ids.bob].includes(id) ? [id] : [], table);
        }
        await assert.rejects(db.query('select * from public.agent_logs'), /permission denied/i);
        await assert.rejects(db.query('select * from public.leaderboard_snapshots'), /permission denied/i);
      });
    }
  });

  await t.test('anonymous and API roles do not retain dangerous grants', async () => {
    for (const table of [...personal, ...content]) {
      for (const role of ['anon', 'authenticated']) {
        for (const privilege of ['TRUNCATE', 'TRIGGER', 'REFERENCES']) {
          const result = await db.query('select has_table_privilege($1,$2,$3) as allowed', [role, `public.${table}`, privilege]);
          assert.equal(result.rows[0].allowed, false, `${role} ${privilege} ${table}`);
        }
      }
      assert.equal((await db.query("select has_any_column_privilege('anon',$1,'SELECT') as allowed", [`public.${table}`])).rows[0].allowed, false);
      assert.equal((await db.query("select has_any_column_privilege('authenticated',$1,'REFERENCES') as allowed", [`public.${table}`])).rows[0].allowed, false);
    }
    for (const name of ['handle_new_user', 'update_topic_progress', 'update_student_streak']) {
      for (const role of ['anon', 'authenticated']) {
        const result = await db.query('select has_function_privilege($1,$2,$3) as allowed', [role, `public.${name}()`, 'EXECUTE']);
        assert.equal(result.rows[0].allowed, false, `${role} must not invoke trigger function ${name}`);
      }
    }
    await as(db, 'anon', null, async () => {
      await assert.rejects(db.query('select * from public.profiles'), /permission denied/i);
      await assert.rejects(db.exec('truncate table public.attempts'), /permission denied/i);
    });
    await as(db, 'authenticated', ids.alice, async () => {
      await assert.rejects(db.exec('truncate table public.attempts'), /permission denied/i);
      await assert.rejects(db.query("update public.profiles set role='admin' where id=$1", [ids.alice]), /permission denied/i);
      await assert.rejects(db.query('update public.profiles set xp=999 where id=$1', [ids.alice]), /permission denied/i);
      await assert.rejects(db.query('update public.profiles set id=$1 where id=$2', [ids.bob, ids.alice]), /permission denied/i);
      await assert.rejects(db.query("insert into public.attempts (student_id,question_id) values ($1,$2)", [ids.alice, question]), /permission denied/i);
      await assert.rejects(db.query('delete from public.catalog_practice_events where user_id=$1', [ids.alice]), /permission denied/i);
      await assert.rejects(db.query("update public.catalog_practice_events set correct=false where user_id=$1", [ids.alice]), /permission denied/i);
      const updated = await db.query("update public.profiles set full_name='Changed' where id=$1 returning id", [ids.alice]);
      assert.equal(updated.rows.length, 1);
      const other = await db.query("update public.profiles set full_name='Forged' where id=$1 returning id", [ids.bob]);
      assert.equal(other.rows.length, 0, 'a safe column does not allow editing another user');
    });
  });

  // Client contract: the Android app reads the catalogue straight from
  // PostgREST, so a future tightening pass must not revoke this by accident.
  await t.test('authenticated students can still read the exam catalogue for the Android client', async () => {
    await as(db, 'authenticated', ids.alice, async () => {
      const res = await db.query('select id, name from public.subjects');
      assert.ok(res.rows.length > 0, 'GET /rest/v1/subjects must keep working for authenticated');
    });
    await as(db, 'anon', null, async () => {
      await assert.rejects(db.query('select id from public.subjects'), /permission denied/i);
    });
  });

  await t.test('catalogue sync, signup trigger, server grading, and staff content access still work', async () => {
    const newUser = randomUUID();
    // Trigger execution must not require the Auth server role to be able to
    // call the trigger function as a normal RPC.
    await as(db, 'supabase_auth_admin', null, () => db.query(
      'insert into auth.users (id,email) values ($1,$2)', [newUser, 'new@example.invalid']));
    assert.deepEqual(await as(db, 'authenticated', newUser, () => rows(db, 'profiles', 'id')), [newUser]);
    await as(db, 'authenticated', ids.alice, async () => {
      const event = randomUUID();
      await db.query("insert into public.catalog_practice_events (user_id,event_id,kind,question_id,correct,day,occurred_at) values ($1,$2,'attempt','test-question',true,current_date,now())", [ids.alice, event]);
      assert.equal((await rows(db, 'catalog_practice_events', 'user_id')).length, 2);
      await assert.rejects(db.query("insert into public.catalog_practice_events (user_id,event_id,kind,question_id,correct,day,occurred_at) values ($1,$2,'attempt','test-question',true,current_date,now())", [ids.bob, randomUUID()]), /row.level security/i);
      const result = await db.query("select * from public.submit_answer($1,'A'::character,0)", [question]);
      assert.equal(result.rows.length, 1);
      assert.equal((await rows(db, 'attempts', 'student_id')).length, 2);
      assert.equal((await db.query('select id from public.questions')).rows.length, 0, 'answer keys remain hidden from a student');
      const safeQuestion = (await db.query('select * from public.get_question_for_student($1)', [question])).rows[0];
      assert.ok(safeQuestion);
      assert.equal(Object.hasOwn(safeQuestion, 'correct_answer'), false);
      assert.equal(Object.hasOwn(safeQuestion, 'explanation'), false);
    });
    await as(db, 'authenticated', ids.bob, async () => {
      assert.equal((await rows(db, 'attempts', 'student_id')).length, 1, 'Alice grading cannot create attempts for Bob');
    });
    await as(db, 'authenticated', ids.teacher, async () => {
      assert.ok((await db.query('select id from public.questions')).rows.length > 0, 'staff can still manage shared demo content');
    });
    // This is deliberately not a protection against a leaked service-role key.
    await as(db, 'service_role', null, async () => {
      assert.ok((await rows(db, 'profiles', 'id')).length >= 4, 'service role bypasses RLS and must be kept server-side');
    });
  });

  await t.test('Auth-user deletion is no longer blocked by related content or agent logs', async () => {
    // This used to reproduce an outstanding deletion bug: every one of these
    // tables referenced profiles with NO ACTION, so the delete raised a foreign
    // key error. migrations/20261210140000_account_deletion_foreign_keys.sql
    // fixed that, and this test now pins the fixed behaviour.
    for (const table of ['materials', 'quizzes', 'agent_logs']) {
      const id = randomUUID();
      await db.query('insert into auth.users (id,email) values ($1,$2)', [id, `${table}@example.invalid`]);
      if (table === 'agent_logs') await db.query("insert into public.agent_logs (agent_name,student_id) values ('test',$1)", [id]);
      else await db.query(`insert into public.${table} (title,created_by) values ('synthetic',$1)`, [id]);
      await db.query('delete from auth.users where id=$1', [id]);
      assert.equal((await db.query('select count(*)::int as n from auth.users where id=$1', [id])).rows[0].n, 0,
        `${table}: the user must actually be gone`);
    }
    // Logs survive as evidence, but nothing may still point at the deleted account:
    // the foreign key nulls student_id and the BEFORE DELETE trigger clears the
    // student's own prompt text (migrations/20261210160000).
    const orphanLogs = await db.query(
      'select count(*)::int as n from public.agent_logs where student_id is not null and student_id not in (select id from auth.users)');
    assert.equal(orphanLogs.rows[0].n, 0, 'no agent log may reference a deleted account');
    // Rows that lost their owner are exactly the anonymised ones: they may keep the
    // model's answer but not the student's own prompt text.
    const anonymised = await db.query(
      'select count(*)::int as n from public.agent_logs where student_id is null and input is not null');
    assert.equal(anonymised.rows[0].n, 0, 'prompt text of deleted accounts must be cleared');
    const kept = await db.query('select count(*)::int as n from public.materials where created_by is null');
    assert.ok(kept.rows[0].n >= 1, 'staff content stays as "author removed"');
  });

  await t.test('a later overly broad policy cannot bypass a restrictive owner boundary', async () => {
    // These policies simulate a future mistake and exist only in the disposable database.
    await db.exec('create policy unsafe_test_read on public.profiles for select to authenticated using (true)');
    await db.exec('create policy unsafe_test_insert on public.catalog_practice_events for insert to authenticated with check (true)');
    await as(db, 'authenticated', ids.admin, async () => {
      assert.deepEqual(await rows(db, 'profiles', 'id'), [ids.admin]);
      await assert.rejects(db.query("insert into public.catalog_practice_events (user_id,event_id,kind,question_id,correct,day,occurred_at) values ($1,$2,'attempt','test-question',true,current_date,now())", [ids.bob, randomUUID()]), /row.level security/i);
    });
  });
  await t.test('metadata checks reject trigger-function grants and NOINHERIT role membership', async () => {
    const checks = await fs.readFile(path.join(__dirname, 'post_hardening_security_checks.sql'), 'utf8');
    for (const name of ['handle_new_user', 'update_topic_progress', 'update_student_streak']) {
      for (const role of ['anon', 'authenticated']) {
        await db.exec(`grant execute on function public.${name}() to ${role}`);
        await assert.rejects(db.exec(checks), /Unexpected trigger function execute privileges/);
        await db.exec(`rollback; revoke execute on function public.${name}() from ${role}`);
      }
    }
    await db.exec('create role dormant_member nologin; grant dormant_member to anon with inherit false');
    await assert.rejects(db.exec(checks), /Unexpected API-role membership/);
    await db.exec('rollback; revoke dormant_member from anon; drop role dormant_member');
    await db.exec(checks);
  });
  await t.test('metadata checks reject a weakened boundary even if its name is unchanged', async () => {
    await db.exec('alter policy "profiles owner boundary" on public.profiles using (true)');
    const checks = await fs.readFile(path.join(__dirname, 'post_hardening_security_checks.sql'), 'utf8');
    await assert.rejects(db.exec(checks), /Restrictive owner boundary missing or changed/);
    await db.exec('rollback');
  });
});
