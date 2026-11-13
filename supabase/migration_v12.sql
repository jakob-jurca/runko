-- =============================================================
-- migration_v12 — audit phase 3 (P10). Safe to re-run.
-- Apply: npx supabase@latest db query --remote --yes -f supabase/migration_v12.sql
-- =============================================================

-- P10: ai_usage and plan_builds grew forever. The limits only look back a
-- day (ai_usage) or a month (plan_builds), so rows older than 90 days are
-- deleted once a month; the newest plan build of each runner is always kept
-- (the plan-build rules read the latest one).
create extension if not exists pg_cron with schema extensions;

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
$$;

-- Only the scheduler (and the service role) may run it.
revoke all on function public.prune_usage_logs() from public, anon, authenticated;

-- 03:30 on the 1st of every month. Re-running replaces the job.
select cron.unschedule('prune-usage-logs') where exists (select 1 from cron.job where jobname = 'prune-usage-logs');
select cron.schedule('prune-usage-logs', '30 3 1 * *', 'select public.prune_usage_logs()');
