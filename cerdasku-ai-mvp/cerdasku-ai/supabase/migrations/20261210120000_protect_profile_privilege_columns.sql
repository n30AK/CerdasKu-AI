-- Defence in depth for privilege columns on public.profiles.
--
-- Today `authenticated` may only UPDATE (full_name, school, grade, avatar_url),
-- so a student cannot promote themselves. That protection lives entirely in a
-- column grant: one careless `grant update on public.profiles` — a common
-- shortcut while debugging — would instantly let any student set role='admin'
-- and, through is_staff(), edit all shared content. These triggers make the
-- privilege columns read-only for client roles no matter what grants exist.
--
-- Owner/service roles and the Auth signup trigger are unaffected: the guard only
-- rejects a client role (anon/authenticated) that tries to change a protected
-- column. It never rewrites or silently swallows the change.
create or replace function public.protect_profile_privilege_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  -- auth.role() is the role claim PostgREST sets from the JWT. When it is empty
  -- (direct psql migrations, service jobs, the Auth signup trigger) no client is
  -- acting, so the guard stays out of the way.
  if coalesce(nullif(auth.role(), ''), '') = 'authenticated'
     or coalesce(nullif(auth.role(), ''), '') = 'anon' then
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
