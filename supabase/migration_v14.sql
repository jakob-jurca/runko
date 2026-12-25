-- =============================================================
-- migration_v14 — reports of coach answers, sent from inside the phone app.
-- Run ONCE, all or nothing.
-- Apply: npx supabase@latest db query --remote --yes -f supabase/migration_v14.sql
--
-- Only ADDS: one table, two functions, one trigger and one cron job. It drops,
-- replaces and deletes nothing that exists. If any of its objects is already
-- there it fails and leaves the database untouched.
-- =============================================================

begin;

-- Kept: which answer, what is wrong with it, and the runner's own words if
-- they add any. Not kept: the question, the conversation, the device.
create table public.answer_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  place text not null check (place in ('chat', 'today', 'run', 'review')),
  reason text not null check (reason in ('harmful', 'offensive', 'wrong', 'other')),
  answer text not null check (char_length(answer) between 1 and 8000),
  comment text check (char_length(comment) between 1 and 500)
);
create index answer_reports_user_idx on public.answer_reports (user_id, created_at desc);

-- A runner adds their own reports and reads them back (data export). Nobody
-- changes or removes one from the app, and the time is the server's.
alter table public.answer_reports enable row level security;
create policy "own reports read" on public.answer_reports
  for select using (auth.uid() = user_id);
create policy "own reports add" on public.answer_reports
  for insert with check (auth.uid() = user_id);
revoke all on public.answer_reports from anon, authenticated;
grant select on public.answer_reports to authenticated;
grant insert (user_id, place, reason, answer, comment) on public.answer_reports to authenticated;

-- At most 20 a day from one runner, so nobody can fill the table.
create function public.limit_answer_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.answer_reports r
       where r.user_id = new.user_id and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many reports today' using errcode = 'PT429';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_answer_reports() from public, anon, authenticated;
create trigger limit_answer_reports
  before insert on public.answer_reports
  for each row execute function public.limit_answer_reports();

-- Once a month, reports older than a year go: none is kept over 13 months.
create function public.prune_answer_reports()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.answer_reports where created_at < now() - interval '365 days';
$$;
revoke all on function public.prune_answer_reports() from public, anon, authenticated;
select cron.schedule('prune-answer-reports', '55 3 1 * *', 'select public.prune_answer_reports()');

commit;
