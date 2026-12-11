-- Account deletion must not be blocked by content the student happened to create.
--
-- Pre-deletion state (verified read-only on the project, 2026-12-10):
--   agent_logs.student_id  -> profiles(id)  ON DELETE NO ACTION
--   materials.created_by   -> profiles(id)  ON DELETE NO ACTION
--   quizzes.created_by     -> profiles(id)  ON DELETE NO ACTION
-- Deleting an auth user therefore raises a foreign-key error as soon as that user
-- ever triggered an agent log, wrote a material or created a quiz. Attempts,
-- topic_progress, student_badges and leaderboard_snapshots already cascade.
--
-- Decision taken here, and why it is the conservative one:
--   * agent_logs are the student's own AI transcripts. Keeping them without the
--     student would retain personal content after deletion, so they cascade.
--   * staff-authored content is NOT the student's to keep, but it is also not the
--     student's to destroy: a guru leaving must not delete the school's material.
--     Those become ON DELETE SET NULL. Both column are nullable, and the tables
--     already have no policy granting ordinary clients write access, so the row
--     survives as "author removed" instead of vanishing or blocking.
--
-- This does NOT create a deletion UI and does not decide retention. It only makes
-- the database capable of honouring a deletion request once one exists.
alter table public.agent_logs drop constraint agent_logs_student_id_fkey;
alter table public.agent_logs add constraint agent_logs_student_id_fkey
  foreign key (student_id) references public.profiles(id) on delete cascade;

alter table public.materials drop constraint materials_created_by_fkey;
alter table public.materials add constraint materials_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.quizzes drop constraint quizzes_created_by_fkey;
alter table public.quizzes add constraint quizzes_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;
