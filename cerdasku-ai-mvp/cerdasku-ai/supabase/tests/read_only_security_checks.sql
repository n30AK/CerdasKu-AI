-- Metadata/privilege guard for the current prototype. Run as a trusted project
-- operator against the intended project, never with a learner's credentials.
-- This transaction is read-only and checks no real learner records. It does NOT
-- replace cross-user RLS/HTTP tests, staff isolation, or a security audit.
begin read only;

do $checks$
declare
  protected_tables text[] := array['profiles', 'catalog_practice_events', 'attempts', 'topic_progress', 'questions'];
  table_name text;
begin
  foreach table_name in array protected_tables loop
    if not exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = table_name and c.relrowsecurity
    ) then
      raise exception 'RLS missing for public.%', table_name;
    end if;
  end loop;

  if has_table_privilege('anon', 'public.catalog_practice_events', 'select')
     or has_table_privilege('anon', 'public.catalog_practice_events', 'insert')
     or not has_table_privilege('authenticated', 'public.catalog_practice_events', 'select')
     or not has_table_privilege('authenticated', 'public.catalog_practice_events', 'insert')
     or has_table_privilege('authenticated', 'public.catalog_practice_events', 'update')
     or has_table_privilege('authenticated', 'public.catalog_practice_events', 'delete') then
    raise exception 'Unexpected catalog event table grants';
  end if;

  if has_table_privilege('authenticated', 'public.profiles', 'update')
     or has_column_privilege('authenticated', 'public.profiles', 'role', 'update')
     or has_column_privilege('authenticated', 'public.profiles', 'xp', 'update')
     or has_column_privilege('authenticated', 'public.profiles', 'streak', 'update')
     or not has_column_privilege('authenticated', 'public.profiles', 'full_name', 'update') then
    raise exception 'Unexpected profile update grants';
  end if;

  if has_table_privilege('authenticated', 'public.attempts', 'insert')
     or has_table_privilege('authenticated', 'public.attempts', 'update')
     or has_table_privilege('authenticated', 'public.topic_progress', 'insert')
     or has_table_privilege('authenticated', 'public.topic_progress', 'update')
     or has_function_privilege('authenticated', 'public.add_xp(uuid,integer)', 'execute')
     or has_function_privilege('anon', 'public.add_xp(uuid,integer)', 'execute') then
    raise exception 'Unexpected direct grading or XP privileges';
  end if;

  if has_function_privilege('anon', 'public.submit_answer(uuid,character,integer)', 'execute')
     or not has_function_privilege('authenticated', 'public.submit_answer(uuid,character,integer)', 'execute')
     or has_function_privilege('anon', 'public.get_question_for_student(uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.get_question_for_student(uuid)', 'execute') then
    raise exception 'Unexpected grading RPC grants';
  end if;
end
$checks$;

select 'PASS: read-only RLS and grant metadata checks' as result;
rollback;
