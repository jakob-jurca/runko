-- =============================================================
-- migration_v15: the coach's daily spending cap, for all runners together.
-- Run ONCE, all or nothing.
-- Apply: npx supabase@latest db query --remote --yes -f supabase/migration_v15.sql
--
-- Only ADDS: one table and two functions. It drops, replaces and deletes
-- nothing that exists. If any of its objects is already there it fails and
-- leaves the database untouched.
-- =============================================================

begin;

-- One row a day, no personal data. Not summed from ai_usage: those rows go
-- with a deleted account, and the money would seem unspent.
-- micros = millionths of a US dollar.
create table public.ai_spend (
  day date primary key,
  micros bigint not null default 0
);
alter table public.ai_spend enable row level security;
revoke all on public.ai_spend from anon, authenticated;
grant select, insert, update on public.ai_spend to service_role;

-- Set aside the most a call can cost, BEFORE it is made. One statement, so
-- requests at the same moment cannot pass the cap together.
create function public.reserve_ai_spend(p_day date, p_micros bigint, p_cap bigint)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if p_micros < 0 then return false; end if;
  insert into public.ai_spend as s (day, micros)
  select p_day, p_micros where p_micros <= p_cap
  on conflict (day) do update set micros = s.micros + excluded.micros
    where s.micros + excluded.micros <= p_cap;
  return found;
end;
$$;

-- Afterwards: replace what was set aside with what the call did cost.
create function public.settle_ai_spend(p_day date, p_reserved bigint, p_actual bigint)
returns void
language sql
set search_path = ''
as $$
  update public.ai_spend set micros = greatest(0, micros - p_reserved + p_actual) where day = p_day;
$$;

revoke all on function public.reserve_ai_spend(date, bigint, bigint) from public, anon, authenticated;
revoke all on function public.settle_ai_spend(date, bigint, bigint) from public, anon, authenticated;
grant execute on function public.reserve_ai_spend(date, bigint, bigint) to service_role;
grant execute on function public.settle_ai_spend(date, bigint, bigint) to service_role;

commit;
