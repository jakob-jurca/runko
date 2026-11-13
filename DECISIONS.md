# Decisions taken while implementing AUDIT.md

Rule used: for each "Question for Jakob", the most conservative option (safer, cheaper, less data
stored, fewer AI calls). Each entry says how to reverse it.

## Q1. Trial ends while payments are off
- Choice: keep the "Plačljiva paketa prihajata kmalu" screen (no automatic extension, no waiting
  list), and add to it what happens next (nothing is deleted, access returns when a package is
  bought) plus data export, delete account and sign out (U12).
- Reverse: extend one user with the SQL in PROGRESS.md ("Extend one user's trial by N days"), or
  change `trial_end` default in a migration for everyone.

## Q2. Is "Confirm email" on in Supabase production?
- Choice: assume it must be on, and treat it as a launch step (PROGRESS.md "Before launch").
  Server-side per-kind input caps added in the ai-proxy (S6). No CAPTCHA code added: Turnstile needs
  a Cloudflare account and keys (a new service), so it is listed as a manual step instead.
- Reverse: raise the caps in `supabase/functions/ai-proxy/limits.js` (`INPUT_CHAR_CAPS`).

## Q3. Under-15 signups
- Choice: refuse. Signup requires a "15 let ali več" confirmation; the age step in onboarding stops
  an under-15 answer before anything is written and offers only "Izbriši račun" (no password needed
  while no profile row exists). The DB check on `users.age` is 15 to 100.
- Reverse: allow the age range again in a migration (`users_age_check`) and remove the stop in
  `Onboarding.jsx` (`underAge` branch).

## Q4. Five-item bottom nav
- Choice: keep four items. The week header on the Dashboard always links to the full plan, with or
  without a phase.
- Reverse: add `{ to: '/plan', ... }` to `ITEMS` in `src/components/NavBar.jsx`.

## Q5. Weight required in onboarding
- Choice: optional. It is never sent to the AI (S3).
- Reverse: put `weight` back into the `canContinue` check of the body step in `Onboarding.jsx`.

## Q6. Account deletion: immediate or grace period
- Choice: immediate and final (stores nothing after the request).
- Reverse: replace the `auth.admin.deleteUser` call in `supabase/functions/delete-account` with a
  "disabled_at" flag plus a scheduled purge.

## Q7. Memory extraction after every message
- Choice: keyword pre-filter (F7 / U6). Extraction runs only when the message likely holds a durable
  fact, and never counts against the chat limit.
- Reverse: make `shouldExtractMemories()` in `src/core/memory-signals.js` return true. To count memory
  calls in the hourly limit again, remove `.neq('kind', 'memory')` in `supabase/functions/ai-proxy/index.ts`.

## Q8. Desktop layout
- Choice: phone-first, desktop as a fallback. V6 is not implemented as a two-column layout.
- Reverse: implement V6 as described in AUDIT.md (two columns on `lg` in Dashboard).
