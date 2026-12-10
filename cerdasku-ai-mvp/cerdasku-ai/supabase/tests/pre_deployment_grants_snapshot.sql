-- Pre-deployment snapshot of the two things a rollback must restore by hand:
-- role table grants and RLS policies on the `public` schema.
--
-- READ ONLY. Run it on the target project before applying
-- migrations/20261206090000_limit_student_data_access.sql and keep both result
-- sets with the change record (DEPLOYMENT_RUNBOOK.md step 3). A pg_dump restores
-- tables and data; it does not restore who was allowed to read them.
--
--   psql "$CERDASKU_DB_URL" -f supabase/tests/pre_deployment_grants_snapshot.sql \
--     > grants-before-$(date +%F).txt
--
-- The "RESTORE" column of the first block is a ready-to-paste GRANT statement per
-- table and grantee. It intentionally reproduces the *current* broad grants: the
-- point is a faithful rollback, not a nicer security posture. Review it before
-- running it — restoring these grants re-opens whatever the migration closed.

begin read only;

-- 1. Table grants held by the API roles, with a paste-ready restore statement.
select grantee,
       table_schema,
       table_name,
       string_agg(distinct privilege_type, ', ' order by privilege_type) as privileges,
       format('grant %s on table %I.%I to %I;',
              string_agg(distinct privilege_type, ', ' order by privilege_type),
              table_schema, table_name, grantee) as restore
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated')
group by grantee, table_schema, table_name
order by grantee, table_name;

-- 2. Column-level grants. `revoke all on table` does not remove these, so a
--    rollback that only replays block 1 can leave a client with fewer
--    permissions than before the migration.
select grantee, table_schema, table_name, column_name, privilege_type
from information_schema.column_privileges
where table_schema = 'public'
  and grantee in ('anon', 'authenticated')
order by grantee, table_name, column_name, privilege_type;

-- 3. Policies as they are now: name, table, command, permissive flag, roles and
--    both expressions. Compare this block with the same query after the change
--    (tests/post_hardening_security_checks.sql) and after any rollback.
select schemaname, tablename, policyname, permissive, roles::text, cmd,
       qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 4. RLS flags and table owners, so a restore can prove nothing stayed off.
select c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced,
       pg_get_userbyid(c.relowner) as owner
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;

rollback;
