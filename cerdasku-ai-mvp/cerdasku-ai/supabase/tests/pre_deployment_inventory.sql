-- Pre-deployment inventory for the CerdasKu student-data boundary migration
-- (20261206090000_limit_student_data_access.sql).
--
-- READ ONLY. Run this first on the target project as a trusted operator and keep
-- the output with the change record. It only reads catalog metadata and role
-- membership; it never reads learner rows, tokens or answers.
--
-- It answers "will this migration fail or surprise us?" before anything changes:
--   1. which API-facing roles could bypass RLS (fail-closed check in the migration);
--   2. which roles `anon`/`authenticated` can SET ROLE to, including NOINHERIT
--      memberships (the fail-closed check rejects any membership at all);
--   3. which table-level privileges the migration will revoke;
--   4. which foreign keys can block deleting an auth user.
-- A non-empty block 1 or block 2 is a stop sign, not a warning to ignore.

begin read only;

-- 1. API roles that could bypass RLS (must be empty)
select r.rolname as api_role, r.rolsuper, r.rolbypassrls
from pg_roles r
where r.rolname in ('anon', 'authenticated')
  and (r.rolsuper or r.rolbypassrls);

-- 2. Roles that can SET ROLE to get past this API role (must be empty).
--    Only the membership direction "API role is a member of X" matters: that is
--    what lets a client borrow X's privileges. Roles that are members OF the API
--    role (postgres, authenticator, supabase_realtime_admin) cannot be reached
--    from it and are listed separately by block 2b as context, not as a stop sign.
select m.roleid::regrole as granted_role, member.rolname as member, m.inherit_option, m.set_option
from pg_auth_members m
join pg_roles member on member.oid = m.member
where member.rolname in ('anon', 'authenticated')
order by 1, 2;

-- 2b. Context only: roles that hold the API roles. Every Supabase project has
--     these (postgres owns them, authenticator switches into them), so they are
--     expected and are not a reason to stop.
select member.rolname as member, m.roleid::regrole as held_role, m.inherit_option
from pg_auth_members m
join pg_roles member on member.oid = m.member
where m.roleid::regrole::text in ('anon', 'authenticated')
  and member.rolname not in ('anon', 'authenticated')
order by 1, 2;

-- 3. Table privileges that will be revoked from anon/authenticated
select table_schema, table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privileges
from information_schema.role_table_grants
where grantee in ('anon', 'authenticated')
  and table_schema = 'public'
group by 1, 2, 3
order by 3, 1, 2;

-- 4. Foreign keys referencing auth.users (deletion blockers)
select con.conrelid::regclass as referencing_table,
       att.attname as referencing_column,
       case con.confdeltype when 'a' then 'NO ACTION' when 'r' then 'RESTRICT'
            when 'c' then 'CASCADE' when 'n' then 'SET NULL' when 'd' then 'SET DEFAULT' end as on_delete
from pg_constraint con
join pg_attribute att on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
where con.contype = 'f'
  and con.confrelid = 'auth.users'::regclass
order by 1;

-- 5. Existing restrictive/staff policies (context for reviewers)
select schemaname, tablename, policyname, permissive, roles::text, cmd
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

rollback;
