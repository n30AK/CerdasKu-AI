-- Temporary fail-closed personal-data boundary for the prototype.
-- This deliberately REMOVES guru/admin cross-user access; it is not a school
-- tenancy model. Do not use real student data until an audited, consent-aware
-- tenant design and full HTTP/RLS tests are in place. Service/owner roles bypass
-- RLS and must stay server-side. This migration does not remove any records.

-- Supabase's default grants can include TRUNCATE, TRIGGER and REFERENCES for
-- API roles. RLS does not protect TRUNCATE, so ordinary clients have no reason
-- to hold these privileges even where a table has correct row policies.
revoke truncate, trigger, references on table
  public.profiles, public.subjects, public.topics, public.materials,
  public.tricks, public.questions, public.quizzes, public.quiz_questions,
  public.attempts, public.topic_progress, public.badges, public.student_badges,
  public.leaderboard_snapshots, public.agent_logs, public.catalog_practice_events
from public, anon, authenticated;
-- All bundled learning content is local for guests. No anonymous database
-- table access is required; this does not affect Auth signup or public files.
revoke all on table public.profiles, public.subjects, public.topics, public.materials,
  public.tricks, public.questions, public.quizzes, public.quiz_questions,
  public.attempts, public.topic_progress, public.badges, public.student_badges,
  public.leaderboard_snapshots, public.agent_logs, public.catalog_practice_events
from public, anon;

-- Grant only the student-facing operations actually used by the prototype.
revoke all on table public.profiles, public.attempts, public.topic_progress,
  public.student_badges, public.leaderboard_snapshots, public.agent_logs,
  public.catalog_practice_events from authenticated;
-- Table-level REVOKE does not remove independent column grants. Remove
-- public/anonymous grants on every prototype table, REFERENCES from all API
-- columns, and every authenticated column grant on personal tables before
-- regranting the four profile fields below.
do $columns$
declare item record;
begin
  for item in
    select c.relname as table_name, a.attname as column_name
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.oid
    where n.nspname = 'public' and c.relname in (
      'profiles', 'subjects', 'topics', 'materials', 'tricks', 'questions',
      'quizzes', 'quiz_questions', 'attempts', 'topic_progress', 'badges',
      'student_badges', 'leaderboard_snapshots', 'agent_logs', 'catalog_practice_events'
    ) and a.attnum > 0 and not a.attisdropped
  loop
    execute format('revoke all (%I) on table public.%I from public, anon', item.column_name, item.table_name);
    if item.table_name in ('profiles', 'attempts', 'topic_progress', 'student_badges',
                           'leaderboard_snapshots', 'agent_logs', 'catalog_practice_events') then
      execute format('revoke all (%I) on table public.%I from authenticated', item.column_name, item.table_name);
    else
      execute format('revoke references (%I) on table public.%I from authenticated', item.column_name, item.table_name);
    end if;
  end loop;
end
$columns$;
grant select on public.profiles, public.attempts, public.topic_progress,
  public.student_badges to authenticated;
-- The Android client reads the exam catalogue straight from PostgREST
-- (GET /rest/v1/subjects in SupabaseRest.kt), so revoking every content table
-- would break it. Catalogue titles are non-personal shared content and the
-- existing "read subjects" policy still limits the rows to authenticated users;
-- nothing else is regranted here.
grant select on public.subjects to authenticated;
grant update (full_name, school, grade, avatar_url) on public.profiles to authenticated;
grant select, insert on public.catalog_practice_events to authenticated;
-- Trigger functions run through their owning triggers; clients never need to
-- call these SECURITY DEFINER routines as RPCs.
revoke all on function public.handle_new_user(), public.update_topic_progress(),
  public.update_student_streak() from public, anon, authenticated;

alter table public.profiles enable row level security;
alter table public.attempts enable row level security;
alter table public.topic_progress enable row level security;
alter table public.student_badges enable row level security;
alter table public.leaderboard_snapshots enable row level security;
alter table public.agent_logs enable row level security;
alter table public.catalog_practice_events enable row level security;

-- Replace broad staff reads. Staff can still edit the shared prototype content;
-- their role alone no longer confers access to anyone else's student data.
drop policy "own profile" on public.profiles;
create policy "own profile" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
drop policy "own attempts" on public.attempts;
create policy "own attempts" on public.attempts for select to authenticated
  using ((select auth.uid()) = student_id);
drop policy "own progress" on public.topic_progress;
create policy "own progress" on public.topic_progress for select to authenticated
  using ((select auth.uid()) = student_id);
drop policy "own student badges" on public.student_badges;
create policy "own student badges" on public.student_badges for select to authenticated
  using ((select auth.uid()) = student_id);

-- Restrictive policies are ANDed with every permissive policy, so a later
-- mistakenly broad policy cannot silently restore cross-user access. Deliberate
-- school access requires replacing these guards as part of a reviewed design.
create policy "profiles owner boundary" on public.profiles as restrictive for all to public
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "attempts owner boundary" on public.attempts as restrictive for all to public
  using ((select auth.uid()) = student_id) with check ((select auth.uid()) = student_id);
create policy "topic progress owner boundary" on public.topic_progress as restrictive for all to public
  using ((select auth.uid()) = student_id) with check ((select auth.uid()) = student_id);
create policy "student badges owner boundary" on public.student_badges as restrictive for all to public
  using ((select auth.uid()) = student_id) with check ((select auth.uid()) = student_id);
create policy "leaderboard owner boundary" on public.leaderboard_snapshots as restrictive for all to public
  using ((select auth.uid()) = student_id) with check ((select auth.uid()) = student_id);
create policy "agent logs owner boundary" on public.agent_logs as restrictive for all to public
  using ((select auth.uid()) = student_id) with check ((select auth.uid()) = student_id);
create policy "catalog events owner boundary" on public.catalog_practice_events as restrictive for all to public
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Fail the migration rather than silently retaining inherited/column-level API
-- privileges that REVOKE on these specific roles cannot remove. Deployment must
-- execute the migration atomically; investigate unexpected role membership or
-- extra grants instead of weakening this check.
do $effective_grants$
declare
  item text;
  privilege text;
  api_role text;
begin
  if exists (
    select 1 from pg_catalog.pg_roles api cross join pg_catalog.pg_roles elevated
    where api.rolname in ('anon','authenticated') and (elevated.rolsuper or elevated.rolbypassrls)
      and pg_has_role(api.oid, elevated.oid, 'member')
  ) then raise exception 'API role has membership in an RLS-bypassing role'; end if;
  foreach item in array array['profiles','subjects','topics','materials','tricks','questions',
    'quizzes','quiz_questions','attempts','topic_progress','badges','student_badges',
    'leaderboard_snapshots','agent_logs','catalog_practice_events'] loop
    foreach privilege in array array['select','insert','update','references'] loop
      if has_any_column_privilege('anon',format('public.%I',item),privilege) then
        raise exception 'Unexpected inherited anon privilege on public.%', item;
      end if;
    end loop;
    if has_table_privilege('anon',format('public.%I',item),'delete') then
      raise exception 'Unexpected inherited anon privilege on public.%', item;
    end if;
    foreach api_role in array array['anon','authenticated'] loop
      if has_table_privilege(api_role,format('public.%I',item),'truncate')
        or has_table_privilege(api_role,format('public.%I',item),'trigger')
        or has_any_column_privilege(api_role,format('public.%I',item),'references') then
        raise exception 'Unexpected inherited % DDL privilege on public.%', api_role, item;
      end if;
    end loop;
  end loop;
  foreach item in array array['attempts','topic_progress','student_badges','leaderboard_snapshots','agent_logs'] loop
    if has_any_column_privilege('authenticated',format('public.%I',item),'insert')
      or has_any_column_privilege('authenticated',format('public.%I',item),'update')
      or has_table_privilege('authenticated',format('public.%I',item),'delete') then
      raise exception 'Unexpected inherited personal write privilege on public.%', item;
    end if;
  end loop;
  if has_table_privilege('authenticated','public.profiles','update')
    or has_any_column_privilege('authenticated','public.profiles','insert')
    or has_table_privilege('authenticated','public.profiles','delete')
    or exists (
      select 1 from pg_catalog.pg_attribute a
      where a.attrelid='public.profiles'::regclass and a.attnum > 0 and not a.attisdropped
        and has_column_privilege('authenticated','public.profiles',a.attname,'update')
            <> (a.attname in ('full_name','school','grade','avatar_url'))
    )
    or has_any_column_privilege('authenticated','public.catalog_practice_events','update')
    or has_table_privilege('authenticated','public.catalog_practice_events','delete')
    or has_any_column_privilege('authenticated','public.agent_logs','select')
    or has_any_column_privilege('authenticated','public.leaderboard_snapshots','select') then
    raise exception 'Unexpected inherited personal data privilege';
  end if;
  foreach api_role in array array['anon','authenticated'] loop
    if has_function_privilege(api_role,'public.handle_new_user()','execute')
      or has_function_privilege(api_role,'public.update_topic_progress()','execute')
      or has_function_privilege(api_role,'public.update_student_streak()','execute') then
      raise exception 'Unexpected inherited trigger function privilege';
    end if;
  end loop;
  -- Effective-grant checks alone miss NOINHERIT memberships. An API role may
  -- still SET ROLE to a table owner or another privileged role, so require no
  -- direct memberships at all (which also rules out transitive membership).
  if exists (
    select 1 from pg_catalog.pg_auth_members m
    join pg_catalog.pg_roles api on api.oid = m.member
    where api.rolname in ('anon','authenticated')
  ) then raise exception 'Unexpected API-role membership'; end if;
end
$effective_grants$;
