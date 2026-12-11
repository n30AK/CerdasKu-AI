-- Anonymise AI transcripts instead of deleting them when an account goes away.
--
-- The previous version (20261210140000) cascaded `agent_logs` on account
-- deletion. That fixed the deletion bug, but it also erased the audit trail:
-- the prompt/response text is exactly what shows whether a tutor answer was
-- harmful, so deleting it destroys the evidence at the moment it matters most.
--
-- The honest split is: remove everything that can be tied back to the student,
-- keep the impersonal record of what the model produced. So on deletion:
--
--   student_id  -> null   (no longer linked to a person)
--   input       -> null   (the student's own words; personal data)
--   output      -> kept   (the model's answer; needed for safety review)
--
-- `tokens_used`, `agent_name` and `created_at` stay for cost/quality analysis.
-- Anything already written into `output` by a student is not addressed here;
-- that was never a field this project writes from the client.
--
-- Note the asymmetry this creates and do not mis-describe it: a teacher's
-- materials survive with `created_by = null` (content is shared and valuable),
-- a student's raw prompts are dropped (they are personal). Both end up
-- unlinkable to a person, which is the property that matters.

alter table public.agent_logs
  drop constraint if exists agent_logs_student_id_fkey;

alter table public.agent_logs
  add constraint agent_logs_student_id_fkey
  foreign key (student_id) references public.profiles(id) on delete set null;

-- Keep the transcript itself when the account is removed. This must run
-- BEFORE the delete: the foreign-key action above nulls `student_id` as part of
-- the same delete, so an AFTER trigger would already be looking at unlinkable
-- rows and could not tell which ones belonged to the account being removed.
create or replace function public.anonymize_deleted_student_logs()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.agent_logs
     set input = null
   where student_id = old.id
     and input is not null;
  return old;
end;
$$;

drop trigger if exists anonymize_deleted_student_logs on public.profiles;
create trigger anonymize_deleted_student_logs
  before delete on public.profiles
  for each row
  execute function public.anonymize_deleted_student_logs();

revoke all on function public.anonymize_deleted_student_logs() from public;
