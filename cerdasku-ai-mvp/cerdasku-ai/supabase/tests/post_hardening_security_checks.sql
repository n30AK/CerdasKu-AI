-- Run against a project only AFTER 20261206090000_limit_student_data_access.
-- Read-only metadata checks: no user rows are read. This is not a substitute for
-- actual HTTP/JWT, service-role, cross-tenant, deletion or independent testing.
begin read only;
do $checks$
declare
  sensitive text[] := array['profiles','attempts','topic_progress','student_badges',
    'leaderboard_snapshots','agent_logs','catalog_practice_events'];
  all_tables text[] := array['profiles','subjects','topics','materials','tricks','questions',
    'quizzes','quiz_questions','attempts','topic_progress','badges','student_badges',
    'leaderboard_snapshots','agent_logs','catalog_practice_events'];
  boundaries text[] := array['profiles owner boundary','attempts owner boundary',
    'topic progress owner boundary','student badges owner boundary','leaderboard owner boundary',
    'agent logs owner boundary','catalog events owner boundary'];
  owner_columns text[] := array['id','student_id','student_id','student_id','student_id','student_id','user_id'];
  item text;
  privilege text;
  api_role text;
  i integer;
begin
  if exists (
    select 1 from pg_catalog.pg_roles api cross join pg_catalog.pg_roles elevated
    where api.rolname in ('anon','authenticated') and (elevated.rolsuper or elevated.rolbypassrls)
      and pg_has_role(api.oid, elevated.oid, 'member')
  ) then
    raise exception 'API role has membership in an RLS-bypassing role';
  end if;
  foreach item in array all_tables loop
    if not exists (
      select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=item and c.relrowsecurity
    ) then raise exception 'RLS missing for public.%', item; end if;
    foreach privilege in array array['select','insert','update','references'] loop
      if has_any_column_privilege('anon', format('public.%I', item), privilege) then
        raise exception 'Anon % exists on public.%', privilege, item;
      end if;
    end loop;
    if has_table_privilege('anon', format('public.%I', item), 'delete') then
      raise exception 'Anon DELETE exists on public.%', item;
    end if;
    foreach api_role in array array['anon','authenticated'] loop
      if has_table_privilege(api_role, format('public.%I', item), 'truncate')
        or has_table_privilege(api_role, format('public.%I', item), 'trigger')
        or has_any_column_privilege(api_role, format('public.%I', item), 'references') then
        raise exception 'Unexpected % DDL privilege on public.%', api_role, item;
      end if;
    end loop;
  end loop;
  for i in 1..array_length(sensitive, 1) loop
    if not exists (
      select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=sensitive[i] and c.relrowsecurity
    ) then raise exception 'RLS missing for public.%', sensitive[i]; end if;
    if not exists (
      select 1 from pg_catalog.pg_policies p
      where p.schemaname='public' and p.tablename=sensitive[i]
        and p.policyname=boundaries[i] and p.permissive='RESTRICTIVE' and p.cmd='ALL'
        and p.roles = array['public']::name[]
        -- PostgreSQL deparses the policy expression this way in version 17.
        -- Check both expressions, not merely that a policy with this name exists.
        and regexp_replace(p.qual, '[[:space:]]+', '', 'g') = format('((SELECTauth.uid()ASuid)=%s)', owner_columns[i])
        and regexp_replace(p.with_check, '[[:space:]]+', '', 'g') = format('((SELECTauth.uid()ASuid)=%s)', owner_columns[i])
    ) then raise exception 'Restrictive owner boundary missing or changed for public.%', sensitive[i]; end if;
  end loop;
  if has_table_privilege('authenticated','public.profiles','update')
    or has_any_column_privilege('authenticated','public.profiles','insert')
    or has_table_privilege('authenticated','public.profiles','delete')
    or exists (
      select 1 from pg_catalog.pg_attribute a
      where a.attrelid='public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
        and has_column_privilege('authenticated','public.profiles',a.attname,'update')
            <> (a.attname in ('full_name','school','grade','avatar_url'))
    ) then
    raise exception 'Unexpected profile column privileges';
  end if;
  foreach item in array array['attempts','topic_progress','student_badges','leaderboard_snapshots','agent_logs'] loop
    if has_any_column_privilege('authenticated',format('public.%I',item),'insert')
      or has_any_column_privilege('authenticated',format('public.%I',item),'update')
      or has_table_privilege('authenticated',format('public.%I',item),'delete') then
      raise exception 'Unexpected personal data write privilege on public.%', item;
    end if;
  end loop;
  if has_any_column_privilege('authenticated','public.agent_logs','select')
    or has_any_column_privilege('authenticated','public.leaderboard_snapshots','select')
    or not has_table_privilege('authenticated','public.catalog_practice_events','select')
    or not has_table_privilege('authenticated','public.catalog_practice_events','insert')
    or has_any_column_privilege('authenticated','public.catalog_practice_events','update')
    or has_table_privilege('authenticated','public.catalog_practice_events','delete') then
    raise exception 'Unexpected personal data privileges';
  end if;
  foreach api_role in array array['anon','authenticated'] loop
    if has_function_privilege(api_role,'public.handle_new_user()','execute')
      or has_function_privilege(api_role,'public.update_topic_progress()','execute')
      or has_function_privilege(api_role,'public.update_student_streak()','execute') then
      raise exception 'Unexpected trigger function execute privileges';
    end if;
  end loop;
  -- NOINHERIT does not necessarily prevent SET ROLE. A role that owns a table
  -- could disable its RLS or otherwise bypass the effective-grant checks.
  if exists (
    select 1 from pg_catalog.pg_auth_members m
    join pg_catalog.pg_roles api on api.oid = m.member
    where api.rolname in ('anon','authenticated')
  ) then raise exception 'Unexpected API-role membership'; end if;
end
$checks$;
select 'PASS: post-hardening metadata and privilege checks' as result;
rollback;
