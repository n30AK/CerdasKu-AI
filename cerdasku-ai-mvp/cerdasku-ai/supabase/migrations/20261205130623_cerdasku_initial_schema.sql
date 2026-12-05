-- ============================================================
-- CerdasKu AI — Supabase Schema
-- Jalankan di Supabase SQL Editor
-- ============================================================

-- Ekstensi
create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- 1. PROFILES (siswa, guru, admin)
-- ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null default 'siswa' check (role in ('siswa','guru','admin')),
  school text,
  grade text check (grade in ('X','XI','XII', null)),
  avatar_url text,
  xp integer not null default 0,
  streak integer not null default 0,
  last_active date,
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- 2. MATA PELAJARAN & TOPIK
-- ------------------------------------------------------------
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,            -- Matematika, Fisika, ...
  icon text default '📚',
  color text default '#4F46E5',
  sort_order int default 0
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid references public.subjects(id) on delete cascade,
  name text not null,                    -- Aljabar, Trigonometri, ...
  description text,
  difficulty int default 1 check (difficulty between 1 and 5),
  sort_order int default 0
);

-- ------------------------------------------------------------
-- 3. MATERI / LITERASI
-- ------------------------------------------------------------
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.topics(id) on delete cascade,
  title text not null,
  summary text,                          -- ringkasan dari Literacy Curator Agent
  content text,                          -- isi lengkap (markdown)
  reading_time int default 5,            -- menit
  source_url text,
  created_by uuid references public.profiles(id),
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- 4. TRIK CEPAT (fitur unggulan)
-- ------------------------------------------------------------
create table public.tricks (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.topics(id) on delete cascade,
  title text not null,                   -- "Trik 30 Detik: Perkalian 2 Digit"
  short_text text not null,              -- penjelasan singkat
  steps jsonb not null default '[]',     -- langkah visual: [{teks, gambar_url}]
  audio_url text,                        -- TTS penjelasan
  common_pitfall text,                   -- jebakan umum
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- 5. SOAL & QUIZ
-- ------------------------------------------------------------
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.topics(id) on delete cascade,
  question_text text not null,
  option_a text, option_b text, option_c text, option_d text, option_e text,
  correct_answer char(1) not null check (correct_answer in ('A','B','C','D','E')),
  explanation text,                      -- pembahasan
  trick_id uuid references public.tricks(id),
  difficulty int default 1 check (difficulty between 1 and 5),
  source text default 'manual' check (source in ('manual','ai_generated','snbt')),
  is_active boolean default true,
  created_at timestamptz default now()
);

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  topic_id uuid references public.topics(id),
  total_questions int default 10,
  time_limit int default 600,            -- detik
  created_by uuid references public.profiles(id),
  created_at timestamptz default now()
);

create table public.quiz_questions (
  quiz_id uuid references public.quizzes(id) on delete cascade,
  question_id uuid references public.questions(id) on delete cascade,
  order_index int default 0,
  primary key (quiz_id, question_id)
);

-- ------------------------------------------------------------
-- 6. JAWABAN & PROGRESS SISWA
-- ------------------------------------------------------------
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.profiles(id) on delete cascade,
  question_id uuid references public.questions(id) on delete cascade,
  quiz_id uuid references public.quizzes(id),
  answer char(1),
  is_correct boolean,
  time_spent int,                        -- detik
  next_review date,                      -- spaced repetition
  review_count int default 0,
  created_at timestamptz default now()
);

create table public.topic_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.profiles(id) on delete cascade,
  topic_id uuid references public.topics(id) on delete cascade,
  total_attempts int default 0,
  correct_attempts int default 0,
  mastery_score numeric(5,2) default 0,  -- 0-100
  last_practiced timestamptz,
  unique(student_id, topic_id)
);

-- ------------------------------------------------------------
-- 7. GAMIFIKASI
-- ------------------------------------------------------------
create table public.badges (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  icon text default '🏆',
  xp_reward int default 50
);

create table public.student_badges (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.profiles(id) on delete cascade,
  badge_id uuid references public.badges(id) on delete cascade,
  earned_at timestamptz default now(),
  unique(student_id, badge_id)
);

create table public.leaderboard_snapshots (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.profiles(id) on delete cascade,
  xp integer,
  period text default 'weekly',
  snapshot_date date default current_date
);

-- ------------------------------------------------------------
-- 8. LOG AI AGENT
-- ------------------------------------------------------------
create table public.agent_logs (
  id uuid primary key default gen_random_uuid(),
  agent_name text not null,              -- tutor, trick, quiz_generator, ...
  student_id uuid references public.profiles(id),
  input text,
  output text,
  tokens_used int default 0,
  created_at timestamptz default now()
);

-- ------------------------------------------------------------
-- 9. ROW LEVEL SECURITY
-- ------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.materials enable row level security;
alter table public.tricks enable row level security;
alter table public.questions enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.attempts enable row level security;
alter table public.topic_progress enable row level security;
alter table public.badges enable row level security;
alter table public.student_badges enable row level security;
alter table public.leaderboard_snapshots enable row level security;
alter table public.agent_logs enable row level security;

-- Fungsi SECURITY DEFINER menghindari policy profiles yang mereferensikan dirinya sendiri (RLS recursion).
create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','guru'));
$$;
revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

-- Kebijakan umum: baca untuk semua user terautentikasi
create policy "read subjects" on public.subjects for select using (auth.role() = 'authenticated');
create policy "read topics" on public.topics for select using (auth.role() = 'authenticated');
create policy "read materials" on public.materials for select using (auth.role() = 'authenticated');
create policy "read tricks" on public.tricks for select using (auth.role() = 'authenticated');
create policy "read questions" on public.questions for select using (public.is_staff());
create policy "read quizzes" on public.quizzes for select using (auth.role() = 'authenticated');
create policy "read quiz_questions" on public.quiz_questions for select using (auth.role() = 'authenticated');
create policy "read badges" on public.badges for select using (auth.role() = 'authenticated');

-- Profil: user bisa baca profil sendiri; admin/guru bisa baca semua
create policy "own profile" on public.profiles for select using (auth.uid() = id or public.is_staff());
create policy "update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Attempt & progress: hanya milik sendiri (atau guru/admin)
-- Attempt dan progress hanya dapat dibaca oleh pemilik/staf. Penulisan attempt melalui RPC grading.
create policy "own attempts" on public.attempts for select using (auth.uid() = student_id or public.is_staff());
create policy "own progress" on public.topic_progress for select using (auth.uid() = student_id or public.is_staff());
create policy "own student badges" on public.student_badges for select using (auth.uid() = student_id or public.is_staff());

-- Admin/guru: full access konten
create policy "admin manage subjects" on public.subjects for all using (
  public.is_staff()
);
create policy "admin manage topics" on public.topics for all using (
  public.is_staff()
);
create policy "admin manage materials" on public.materials for all using (
  public.is_staff()
);
create policy "admin manage tricks" on public.tricks for all using (
  public.is_staff()
);
create policy "admin manage questions" on public.questions for all using (
  public.is_staff()
);
create policy "admin manage quizzes" on public.quizzes for all using (
  public.is_staff()
);
create policy "admin manage quiz_questions" on public.quiz_questions for all using (public.is_staff());
create policy "admin manage badges" on public.badges for all using (public.is_staff());

-- ------------------------------------------------------------
-- 10. FUNGSI: update mastery otomatis setelah attempt
-- ------------------------------------------------------------
create or replace function public.update_topic_progress()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.topic_progress (student_id, topic_id, total_attempts, correct_attempts, mastery_score, last_practiced)
  values (new.student_id,
          (select topic_id from public.questions where id = new.question_id),
          1,
          case when new.is_correct then 1 else 0 end,
          case when new.is_correct then 100 else 0 end,
          now())
  on conflict (student_id, topic_id)
  do update set
    total_attempts = topic_progress.total_attempts + 1,
    correct_attempts = topic_progress.correct_attempts + (case when new.is_correct then 1 else 0 end),
    mastery_score = round(
      ((topic_progress.correct_attempts + (case when new.is_correct then 1 else 0 end))::numeric
       / (topic_progress.total_attempts + 1) * 100), 2),
    last_practiced = now();
  return new;
end;
$$;

create trigger trg_update_progress
after insert on public.attempts
for each row execute function public.update_topic_progress();

-- ------------------------------------------------------------
-- 11. FUNGSI: tambah XP otomatis
-- ------------------------------------------------------------
create or replace function public.add_xp(p_student uuid, p_xp int)
returns void as $$
begin
  update public.profiles set xp = xp + p_xp where id = p_student;
end;
$$ language plpgsql;


-- ============================================================
-- 12. AUTH PROFILE CREATION + SAFE QUESTION / ANSWER RPCs
-- ============================================================
-- New accounts start as siswa. Never accept a client-supplied role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Siswa');
  insert into public.profiles (id, email, full_name, role)
  values (new.id, coalesce(new.email, ''), v_name, 'siswa')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Keep the answer key private: students read question prompts through this function only.
create or replace function public.get_question_for_student(p_question_id uuid)
returns table (
  id uuid, topic_id uuid, question_text text,
  option_a text, option_b text, option_c text, option_d text, option_e text,
  difficulty int
)
language sql stable security definer set search_path = public
as $$
  select q.id, q.topic_id, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.option_e, q.difficulty
  from public.questions q
  where q.id = p_question_id and q.is_active = true and auth.uid() is not null;
$$;

-- Server-side grading prevents a student from writing is_correct=true or changing XP directly.
create or replace function public.submit_answer(
  p_question_id uuid,
  p_answer char(1),
  p_time_spent int default 0
)
returns table (
  is_correct boolean,
  correct_answer char(1),
  explanation text,
  trick_id uuid,
  xp_earned int,
  next_review date
)
language plpgsql security definer set search_path = public
as $$
declare
  v_q public.questions%rowtype;
  v_correct boolean;
  v_xp int := 0;
  v_next date;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_answer is null or p_answer not in ('A','B','C','D','E') then
    raise exception 'Answer must be A, B, C, D, or E';
  end if;
  if p_time_spent < 0 or p_time_spent > 7200 then
    raise exception 'Invalid time_spent';
  end if;

  select * into v_q from public.questions q
  where q.id = p_question_id and q.is_active = true;
  if not found then raise exception 'Question not found'; end if;

  v_correct := (upper(p_answer) = v_q.correct_answer);
  v_next := current_date + case when v_correct then 3 else 1 end;

  -- Serialize per-student grading so two concurrent correct submissions cannot award duplicate XP.
  perform 1 from public.profiles p where p.id = auth.uid() for update;

  -- Give first-correct XP only; repeated submissions cannot farm points.
  if v_correct and not exists (
    select 1 from public.attempts a
    where a.student_id = auth.uid() and a.question_id = v_q.id and a.is_correct = true
  ) then
    v_xp := 10;
  end if;

  insert into public.attempts (student_id, question_id, answer, is_correct, time_spent, next_review)
  values (auth.uid(), v_q.id, upper(p_answer), v_correct, p_time_spent, v_next);

  if v_xp > 0 then
    update public.profiles set xp = xp + v_xp where id = auth.uid();
  end if;

  return query select v_correct, v_q.correct_answer, v_q.explanation, v_q.trick_id, v_xp, v_next;
end;
$$;

-- Signup trigger needs to insert profiles; public clients may only edit non-privileged profile fields.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, school, grade, avatar_url) on public.profiles to authenticated;

-- Users cannot write attempts/progress or read correct answers directly through PostgREST.
revoke insert, update, delete on public.attempts from anon, authenticated;
revoke insert, update, delete on public.topic_progress from anon, authenticated;
revoke insert, update, delete on public.questions from anon;
grant insert, update, delete on public.questions to authenticated; -- RLS policy limits this to staff
revoke all on function public.add_xp(uuid, int) from public, anon, authenticated;
revoke all on function public.get_question_for_student(uuid) from public, anon;
revoke all on function public.submit_answer(uuid, char, int) from public, anon;
grant execute on function public.get_question_for_student(uuid) to authenticated;
grant execute on function public.submit_answer(uuid, char, int) to authenticated;


-- ============================================================
-- 13. EXPLICIT DATA API GRANTS
-- RLS remains the authorization boundary; grants only expose operations that policies permit.
-- ============================================================
grant usage on schema public to authenticated;
grant select on public.profiles, public.subjects, public.topics, public.materials,
  public.tricks, public.questions, public.quizzes, public.quiz_questions,
  public.attempts, public.topic_progress, public.badges, public.student_badges
to authenticated;
grant insert, update, delete on public.subjects, public.topics, public.materials,
  public.tricks, public.questions, public.quizzes, public.quiz_questions, public.badges
to authenticated;
