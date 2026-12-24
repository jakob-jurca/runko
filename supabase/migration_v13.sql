-- =============================================================
-- migration_v13 — habit: climb archive, check-ins, reminders, web push,
-- first-party usage counts. Safe to re-run.
-- Apply: npx supabase@latest db query --remote --yes -f supabase/migration_v13.sql
--
-- Only ADDS tables, functions, one trigger and one cron job. The live app
-- reads and writes exactly what it did before.
-- =============================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------
-- 1. plan_weeks — what earlier plans asked for
-- ---------------------------------------------------------------
-- A new plan overwrites the old rows of training_plans, and with them the
-- answer to "was this a rest day?". The trigger below keeps the past days of
-- a plan before it is replaced. Clients can read their own, never write.
create table if not exists public.plan_weeks (
  user_id uuid not null references public.users (id) on delete cascade,
  week_start date not null,
  days jsonb not null, -- seven entries: {"t": type, "k": kind, "km": n} or null
  created_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
alter table public.plan_weeks enable row level security;
drop policy if exists "own plan weeks read" on public.plan_weeks;
create policy "own plan weeks read" on public.plan_weeks
  for select using (auth.uid() = user_id);
revoke insert, update, delete on public.plan_weeks from anon, authenticated;

create or replace function public.archive_plan_week()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Ljubljana')::date;
  v_made date;
  v_monday date;
  v_days jsonb := '[]'::jsonb;
  v_day jsonb;
  v_any boolean := false;
begin
  -- The same plan being edited is not a replacement.
  if tg_op = 'UPDATE' and new.created_at = old.created_at then
    return null;
  end if;
  v_made := (old.created_at at time zone 'Europe/Ljubljana')::date;
  v_monday := date_trunc('week', v_made::timestamp)::date + (old.week_number - 1) * 7;
  if v_monday > v_today or v_monday < v_today - 730 then
    return null;
  end if;
  -- The account is being deleted: nothing to keep.
  if not exists (select 1 from public.users u where u.id = old.user_id) then
    return null;
  end if;
  for i in 0..6 loop
    v_day := old.plan_json -> 'days' -> i;
    if v_day is not null and v_monday + i >= v_made and v_monday + i < v_today then
      v_any := true;
      v_days := v_days || jsonb_build_array(jsonb_build_object(
        't', left(v_day ->> 'type', 20), 'k', left(v_day ->> 'kind', 40),
        'km', coalesce(v_day -> 'trial_km', v_day -> 'distance_km')));
    else
      v_days := v_days || 'null'::jsonb;
    end if;
  end loop;
  if not v_any then
    return null;
  end if;
  insert into public.plan_weeks as w (user_id, week_start, days)
  values (old.user_id, v_monday, v_days)
  on conflict (user_id, week_start) do update
    set days = (
      select jsonb_agg(case when excluded.days -> i = 'null'::jsonb then coalesce(w.days -> i, 'null'::jsonb) else excluded.days -> i end order by i)
        from generate_series(0, 6) as i
    );
  return null;
exception when others then
  -- Saving a plan must never fail because of its archive.
  raise warning 'archive_plan_week: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public.archive_plan_week() from public, anon, authenticated;

drop trigger if exists archive_plan_week on public.training_plans;
create trigger archive_plan_week
  after update or delete on public.training_plans
  for each row execute function public.archive_plan_week();

-- ---------------------------------------------------------------
-- 2. daily_checkins — "Kako so noge?"
-- ---------------------------------------------------------------
-- The answer itself is NOT stored (it would be health data). Kept: that the
-- runner looked in ('here'), or chose rest over a planned session ('rest').
create table if not exists public.daily_checkins (
  user_id uuid not null references public.users (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('here', 'rest')),
  created_at timestamptz not null default now(),
  primary key (user_id, date)
);
alter table public.daily_checkins enable row level security;
drop policy if exists "own checkins" on public.daily_checkins;
create policy "own checkins" on public.daily_checkins
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and date between current_date - 1 and current_date + 1);

-- ---------------------------------------------------------------
-- 3. runner_prefs — reminders (off until asked for) and usage counting
-- ---------------------------------------------------------------
create table if not exists public.runner_prefs (
  user_id uuid primary key references public.users (id) on delete cascade,
  enabled boolean not null default false,
  minute_of_day int not null default 1050 check (minute_of_day between 0 and 1439),
  on_run_days boolean not null default true,
  on_rest_days boolean not null default false,
  on_sunday boolean not null default true,
  tz text not null default 'Europe/Ljubljana' check (char_length(tz) <= 60),
  usage_off boolean not null default false,
  last_seen_on date,
  last_sent_on date,
  comeback_sent_on date,
  updated_at timestamptz not null default now()
);
alter table public.runner_prefs enable row level security;
drop policy if exists "own prefs" on public.runner_prefs;
create policy "own prefs" on public.runner_prefs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------
-- 4. push_subscriptions — one row per device
-- ---------------------------------------------------------------
-- The server posts to `endpoint`, so only the browsers' own push services are
-- accepted here (and checked again before sending).
create table if not exists public.push_subscriptions (
  user_id uuid not null references public.users (id) on delete cascade,
  endpoint text not null check (
    char_length(endpoint) <= 1000 and endpoint ~
    '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'
  ),
  p256dh text not null check (char_length(p256dh) between 80 and 100),
  auth text not null check (char_length(auth) between 20 and 30),
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own push subscriptions" on public.push_subscriptions;
create policy "own push subscriptions" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------
-- 5. app_keys — the server's own keys (VAPID pair, cron secret)
-- ---------------------------------------------------------------
-- Service role only, no policies. The push function makes the VAPID pair the
-- first time it needs it; nobody has to handle a private key.
create table if not exists public.app_keys (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
alter table public.app_keys enable row level security;
revoke all on public.app_keys from anon, authenticated;
insert into public.app_keys (name, value)
values ('cron_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

-- ---------------------------------------------------------------
-- 6. usage_events — at most one row per runner, day and event
-- ---------------------------------------------------------------
-- No content, no time of day, no device, no health data.
create table if not exists public.usage_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  event text not null check (event ~ '^(open|checkin|share|push_on|climb|onb_[a-z]{2,12})$'),
  primary key (user_id, day, event)
);
alter table public.usage_events enable row level security;
drop policy if exists "own usage read" on public.usage_events;
create policy "own usage read" on public.usage_events
  for select using (auth.uid() = user_id);
drop policy if exists "own usage add" on public.usage_events;
create policy "own usage add" on public.usage_events
  for insert with check (auth.uid() = user_id and day between current_date - 1 and current_date + 1);
drop policy if exists "own usage delete" on public.usage_events;
create policy "own usage delete" on public.usage_events
  for delete using (auth.uid() = user_id);
revoke update on public.usage_events from anon, authenticated;

-- ---------------------------------------------------------------
-- 7. creator_stats — totals only, for the creator's page
-- ---------------------------------------------------------------
create or replace function public.creator_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select a.id, (a.created_at at time zone 'Europe/Ljubljana')::date as joined
      from auth.users a
     where not exists (select 1 from public.subscriptions s where s.user_id = a.id and s.creator)
  ),
  runs as (
    select w.user_id, w.date, (w.created_at at time zone 'Europe/Ljubljana')::date as logged,
           row_number() over (partition by w.user_id order by w.date, w.created_at) as nth
      from public.workouts w join people p on p.id = w.user_id
     where w.distance > 0 and w.date >= p.joined
  ),
  active as (
    select user_id, day from public.usage_events where event = 'open'
    union select user_id, logged from runs
    union select c.user_id, (c.created_at at time zone 'Europe/Ljubljana')::date from public.chat_messages c where c.role = 'user'
  ),
  today as (select (now() at time zone 'Europe/Ljubljana')::date as d),
  back as (
    select n.n, n.w,
           count(*) filter (where p.joined + n.n + n.w - 1 < t.d) as of_people,
           count(*) filter (where p.joined + n.n + n.w - 1 < t.d and exists (
             select 1 from active a where a.user_id = p.id and a.day between p.joined + n.n and p.joined + n.n + n.w - 1)) as came
      from people p cross join today t cross join (values (1, 1), (7, 7), (30, 7)) as n (n, w)
     group by n.n, n.w
  ),
  weeks as (
    select g::date as monday from today t,
      generate_series(date_trunc('week', t.d::timestamp) - interval '11 weeks', date_trunc('week', t.d::timestamp), interval '1 week') g
  )
  select jsonb_build_object(
    'people', (select count(*) from people),
    'activated', (select count(*) from people p where exists (select 1 from public.training_plans tp where tp.user_id = p.id)
                    and exists (select 1 from runs r where r.user_id = p.id and r.date <= p.joined + 7)),
    'returns', (select jsonb_agg(jsonb_build_object('day', n, 'days', w, 'of', of_people, 'came', came) order by n) from back),
    'weeks', (select jsonb_agg(jsonb_build_object('monday', w.monday,
        'runners', (select count(distinct r.user_id) from runs r where r.date between w.monday and w.monday + 6),
        'sessions', (select count(*) from runs r where r.date between w.monday and w.monday + 6)) order by w.monday) from weeks w),
    'onboarding', (select coalesce(jsonb_object_agg(event, n), '{}'::jsonb) from (
        select e.event, count(distinct e.user_id) as n from public.usage_events e join people p on p.id = e.user_id where e.event like 'onb_%' group by e.event) x),
    'uses', (select coalesce(jsonb_object_agg(event, n), '{}'::jsonb) from (
        select e.event, count(distinct e.user_id) as n from public.usage_events e join people p on p.id = e.user_id, today t
         where e.event not like 'onb_%' and e.day > t.d - 30 group by e.event) x),
    'counting_since', (select min(day) from public.usage_events),
    'steps', jsonb_build_object(
      'signup', (select count(*) from people),
      'profile', (select count(*) from people p join public.users u on u.id = p.id),
      'plan', (select count(*) from people p where exists (select 1 from public.training_plans tp where tp.user_id = p.id)),
      'run1', (select count(distinct user_id) from runs),
      'run2', (select count(distinct user_id) from runs where nth = 2),
      'week2', (select count(distinct r.user_id) from runs r join people p on p.id = r.user_id where r.date between p.joined + 7 and p.joined + 13),
      'week4', (select count(distinct r.user_id) from runs r join people p on p.id = r.user_id where r.date between p.joined + 21 and p.joined + 27)),
    'reminders', (select count(*) from public.runner_prefs where enabled)
  );
$$;
revoke all on function public.creator_stats() from public, anon, authenticated;
grant execute on function public.creator_stats() to service_role;

-- ---------------------------------------------------------------
-- 8. housekeeping and the reminder clock
-- ---------------------------------------------------------------
-- As in migration_v12, plus: usage counts older than 13 months.
create or replace function public.prune_usage_logs()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.ai_usage where created_at < now() - interval '90 days';
  delete from public.plan_builds b
   where b.created_at < now() - interval '90 days'
     and b.id <> (
       select b2.id from public.plan_builds b2
        where b2.user_id = b.user_id
        order by b2.created_at desc
        limit 1
     );
  delete from public.usage_events where day < current_date - 400;
$$;
revoke all on function public.prune_usage_logs() from public, anon, authenticated;

-- Every 15 minutes, and only when somebody asked for reminders.
select cron.unschedule('reminders') where exists (select 1 from cron.job where jobname = 'reminders');
select cron.schedule('reminders', '*/15 * * * *', $cron$
  select net.http_post(
    url := 'https://asfaoghjgqwvjgaoxzaf.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k.value),
    body := '{}'::jsonb)
  from public.app_keys k
  where k.name = 'cron_secret' and exists (select 1 from public.runner_prefs where enabled)
$cron$);
