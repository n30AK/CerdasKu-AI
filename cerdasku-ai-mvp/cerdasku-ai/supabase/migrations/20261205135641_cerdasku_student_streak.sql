-- Maintain a consecutive-day streak on server-graded practice attempts.
create or replace function public.update_student_streak()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.profiles
  set streak = case
        when last_active = current_date then streak
        when last_active = current_date - 1 then streak + 1
        else 1
      end,
      last_active = current_date
  where id = new.student_id;
  return new;
end;
$$;
revoke all on function public.update_student_streak() from public, anon, authenticated;

create trigger trg_update_student_streak
after insert on public.attempts
for each row execute function public.update_student_streak();
