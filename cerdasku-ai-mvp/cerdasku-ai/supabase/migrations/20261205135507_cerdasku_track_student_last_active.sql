-- Update last_active on each server-graded attempt so the student dashboard reflects real activity.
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

  -- Update last_active on every submitted answer; XP is only granted once per question.
  update public.profiles
  set xp = xp + v_xp,
      last_active = current_date
  where id = auth.uid();

  return query select v_correct, v_q.correct_answer, v_q.explanation, v_q.trick_id, v_xp, v_next;
end;
$$;

revoke all on function public.submit_answer(uuid, char, int) from public, anon;
grant execute on function public.submit_answer(uuid, char, int) to authenticated;
