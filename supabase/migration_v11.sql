-- =============================================================
-- migration_v11 — audit phase 1 (security and accounts). Safe to re-run.
-- Apply: npx supabase@latest db query --remote --yes -f supabase/migration_v11.sql
-- =============================================================

-- S5: a runner could delete their own users row and insert it again, and the
-- new row got a fresh trial_end (endless free trial). The app never deletes
-- this row (account deletion goes through the delete-account Edge Function
-- with the service role, and auth.users cascades), so the client loses DELETE.
revoke delete on public.users from anon, authenticated;

-- S4: Runko is for runners aged 15 or older (Slovenian digital-consent age);
-- nothing is stored for younger users. NOT VALID: existing rows are not
-- re-checked (an old under-15 row must not make this migration fail), every
-- new insert and update is.
alter table public.users drop constraint if exists users_age_check;
alter table public.users add constraint users_age_check check (age is null or age between 15 and 100) not valid;
