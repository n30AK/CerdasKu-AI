-- Defence in depth for privilege columns on public.profiles.
--
-- Today `authenticated` may only UPDATE (full_name, school, grade, avatar_url),
-- so a student cannot promote themselves. That protection lives entirely in a
-- column grant: one careless `grant update on public.profiles` — a common
-- shortcut while debugging — would instantly let any student set role='admin'
-- and, through is_staff(), edit all shared content. This trigger makes the
-- privilege columns read-only for client roles no matter what grants exist.
--
-- Which role is "the client" is decided by `current_user`, i.e. the role the
-- statement actually runs as. Two consequences follow, and getting either wrong
-- makes the guard silently useless:
--
--   1. The function must be SECURITY INVOKER (the default). Inside a SECURITY
--      DEFINER function `current_user` becomes the *owner*, so a definer guard
--      would never fire for anybody. This was caught by role_guard.test.cjs and
--      by the live role update test, not by reading the SQL.
--   2. `auth.role()` must not be used. It reads the session JWT claim, which
--      stays 'authenticated' even while submit_answer() or the progression
--      triggers update this table on the student's behalf; filtering on the
--      claim blocked the server's own grading path.
--
-- With an invoker guard, direct client writes through PostgREST (which runs as
-- authenticator -> authenticated) are rejected, while legitimate server-side
-- writes from SECURITY DEFINER routines (which run as the owner) pass.
--
-- The guard only rejects; it never rewrites or silently swallows the change.
-- A misconfigured caller gets a hard 42501 instead of a silent no-op.
create or replace function public.protect_profile_privilege_columns()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if current_user in ('authenticated', 'anon') then
    if new.role is distinct from old.role
       or new.xp is distinct from old.xp
       or new.streak is distinct from old.streak
       or new.last_active is distinct from old.last_active then
      raise exception 'client roles cannot change privilege columns on public.profiles'
        using errcode = '42501';
    end if;
  end if;
  return new;
end
$function$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privilege_columns();

-- Clients never need to call the guard as an RPC; it runs through its trigger.
revoke all on function public.protect_profile_privilege_columns() from public, anon, authenticated;
