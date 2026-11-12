-- =============================================================
-- migration_v11 — audit phase 1 (security and accounts). Safe to re-run.
-- Apply: npx supabase@latest db query --remote --yes -f supabase/migration_v11.sql
-- =============================================================

-- S5: a runner could delete their own users row and insert it again, and the
-- new row got a fresh trial_end (endless free trial). The app never deletes
-- this row (account deletion goes through the delete-account Edge Function
-- with the service role, and auth.users cascades), so the client loses DELETE.
revoke delete on public.users from anon, authenticated;
