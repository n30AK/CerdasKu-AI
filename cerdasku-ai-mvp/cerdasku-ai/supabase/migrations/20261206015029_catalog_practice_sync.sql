-- Offline example-catalogue history. This is self-reported practice, not the
-- server-graded attempts, XP, mastery, or an official assessment.
create table public.catalog_practice_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null,
  kind text not null,
  question_id text,
  correct boolean,
  day date,
  occurred_at timestamptz not null,
  payload jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id),
  constraint catalog_practice_event_shape check ((case
    when kind = 'attempt' then event_id <> user_id
      and question_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'
      and correct is not null and day is not null and payload is null
    when kind = 'import' then event_id = user_id
      and question_id is null and correct is null and day is null
      and jsonb_typeof(payload) = 'object' and payload->>'version' = '2'
      and jsonb_typeof(payload->'questions') = 'object'
      and jsonb_typeof(payload->'activity') = 'object'
      and octet_length(payload::text) <= 131072
    else false end) is true)
);
alter table public.catalog_practice_events enable row level security;
revoke all on public.catalog_practice_events from public, anon, authenticated;
grant select, insert on public.catalog_practice_events to authenticated;
create policy "catalog events: read own" on public.catalog_practice_events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "catalog events: insert own" on public.catalog_practice_events
  for insert to authenticated with check ((select auth.uid()) = user_id);
