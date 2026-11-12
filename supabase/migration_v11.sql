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

-- S8: size limits in the database, so the REST API cannot store a 2 MB note.
-- The app cleans and cuts the same fields first (core/validate.js via db.js).
-- NOT VALID: existing rows are not re-checked; every new write is.
alter table public.users drop constraint if exists users_name_len;
alter table public.users add constraint users_name_len check (char_length(name) <= 80) not valid;
alter table public.users drop constraint if exists users_coach_notes_len;
alter table public.users add constraint users_coach_notes_len check (char_length(coach_notes) <= 2000) not valid;
alter table public.users drop constraint if exists users_event_name_len;
alter table public.users add constraint users_event_name_len check (char_length(event_name) <= 120) not valid;
alter table public.workouts drop constraint if exists workouts_notes_len;
alter table public.workouts add constraint workouts_notes_len check (char_length(notes) <= 2000) not valid;
alter table public.chat_messages drop constraint if exists chat_messages_content_len;
alter table public.chat_messages add constraint chat_messages_content_len check (char_length(content) <= 8000) not valid;
-- S11: memories are placed in the coach prompt; 200 characters, as extraction stores.
alter table public.coach_memory drop constraint if exists coach_memory_content_len;
alter table public.coach_memory add constraint coach_memory_content_len check (char_length(content) <= 200) not valid;
-- One plan week, with its plan-wide facts, is a few tens of kB.
alter table public.training_plans drop constraint if exists training_plans_json_size;
alter table public.training_plans add constraint training_plans_json_size check (octet_length(plan_json::text) <= 200000) not valid;
