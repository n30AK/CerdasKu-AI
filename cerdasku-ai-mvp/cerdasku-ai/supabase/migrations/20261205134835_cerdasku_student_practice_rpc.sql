-- Safe student practice feed: returns prompts and options only, never the correct answer key.
create or replace function public.get_practice_questions_for_student(
  p_topic_id uuid default null,
  p_limit integer default 5
)
returns table (
  id uuid,
  topic_id uuid,
  subject_name text,
  topic_name text,
  question_text text,
  option_a text,
  option_b text,
  option_c text,
  option_d text,
  option_e text,
  difficulty integer
)
language sql
stable
security definer
set search_path = public
as $$
  select q.id, q.topic_id, s.name, t.name, q.question_text,
         q.option_a, q.option_b, q.option_c, q.option_d, q.option_e, q.difficulty
  from public.questions q
  join public.topics t on t.id = q.topic_id
  join public.subjects s on s.id = t.subject_id
  where auth.uid() is not null
    and q.is_active = true
    and (p_topic_id is null or q.topic_id = p_topic_id)
  order by random()
  limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;
revoke all on function public.get_practice_questions_for_student(uuid, integer) from public, anon;
grant execute on function public.get_practice_questions_for_student(uuid, integer) to authenticated;
