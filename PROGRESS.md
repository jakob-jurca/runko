# Second AI provider and spending cap (2026-12-26)
LIVE: migration v15 (table `ai_spend`, two functions, additive) and ai-proxy. Groq is still in use until the owner sets
`ANTHROPIC_API_KEY` and `AI_PROVIDER` (mobile/OWNER_STEPS.md, step 3). Decisions: DECISIONS.md P14.
Next migration file (if any): supabase/migration_v16.sql.

# Reports of coach answers (2026-12-25)
Table `answer_reports` (supabase/migration_v14.sql, additive), written by the phone app only. delete-account knows the table.

# First weeks of a plan (2026-12-24)
Fault and rules: DECISIONS.md P12. Test: tests/first-weeks.test.mjs. Rollback target for main: b1b026e. Web only, no functions
or migrations. `npm test` really runs every suite again (3457 checks); totals reported between 12-23 and this were one suite's.

# Habit — RESUME HERE

Merged into main on 2026-12-24. Workflow since then: straight on main, see CLAUDE.md. Rollback target for main: 9d74b82.
Why: docs/RETENTION.md. Decisions: DECISIONS.md P11.
- Logic: core/climb.js, core/moment.js, core/habit.js, core/daily-words.js. Web only: src/web/ (push, tracking, haptics), public/sw.js.
- Screens: pages/Start, Vzpon, Stats (/pregled, creator only); components Climb, Moment, DayCheck, Comeback, Reminders, ShareSheet.
- Server: supabase/migration_v13.sql, functions push, reminders, stats.
- **LIVE since 2026-12-24:** migration v13 (strictly additive, one transaction, run once) and the functions push, stats and
  reminders (--no-verify-jwt, own secret in app_keys). Row counts and existing policies unchanged; rls-live 107/107; a scheduler-style
  call answered 200.
- Never tested: a real push on a real phone, a real iPhone, vibration.

# Runko 10/10

**LIVE since 2026-12-24**: runko-10 is merged into main and on runko-omega.vercel.app; ai-proxy deployed. Checked on production
with a test account: an old plan stays until the runner confirms, a new plan with AI text, a coach reply, runs kept,
the message at the real per-minute limit. rls-live 77/77.

Three phases, from the owner's request of 2026-12-23. Web only; never edit mobile/ code.
Merging runko-10 into main and deploying the changed functions was approved on 2026-12-23 (after the preview was tested).
Rollback target for main: 5a6f864 (and ai-proxy from that commit).

## Phase 0: ship the audit work — DONE and live (2026-12-23)
- main 5a6f864 is on runko-omega.vercel.app. Functions deployed: ai-proxy, entitlement, billing, delete-account,
  stripe-webhook, trial-reminder. rls-live 77/77. PAYMENTS_ENABLED not set, migration_v10_cutover.sql not run.

## Preview
- https://runko-git-runko-10-jakob-42e4.vercel.app (always the latest runko-10 commit; the only preview origin the
  functions accept). Asks for a Vercel login once. Reset e-mails open the live site until the owner adds this
  address to Supabase -> Authentication -> URL Configuration -> Redirect URLs.

## Phase 1: expert plans — DONE on the branch
- Engine: src/core/planning/season.js; workouts: sessions.js; words: session-text.js, plan-words.js; weekly changes: adapt.js.
- Expectations docs/PLAN-QUALITY.md, tests/quality.test.mjs; scores docs/PLAN-REVIEW.md; rules DECISIONS.md P1-P4.
- Read plans: `node tests/quality/print.mjs <id-part> [--full]`.

- Third independent review 2026-12-23: median 7.5, 4 to 8.5; fixes after it were not scored again (docs/PLAN-REVIEW.md).
- Owner's rulings on 3.5 h, race proximity, heavy beginners, short plans: DECISIONS P8. Coach model and prompt: P9.
- docs/COACH-REVIEW.md is ready to send to a human coach. After an engine change: `node tests/quality/coach-review.mjs`.
- Open for the owner: human coach, Groq limits before launch, reset e-mail redirect URL, legal texts.

## Before the merge (2026-12-24)
- Coach: neutral Slovenian, no emoji, no invented symptoms (coach-words.js, coach-prompt.js); clear message at the Groq
  limit, plans built without AI; fourth plan review; card offering a new plan to people with an old one. All in DECISIONS P10.
- Production uses the same Groq key as the project: 100 requests a day, 8000 tokens a minute per model. The owner must raise it.

## Phase 2: redesign — DONE on the branch
- Design system: DECISIONS.md P5. Shared pieces: components/Ridge.jsx (session and season profile),
  core/session-shape.js, core/journey.js (stages, milestones), WorkoutCard.jsx (SessionBody + day row),
  AuthShell.jsx, EffortScale.jsx; classes .display .option .chip .link in index.css.
- Every screen viewed at 390 px, main ones at 1280 px, in headless Chrome against a FAKE backend (the real
  one is paused). Checked with the real
  backend since: plan build with AI text, today, done, chat, history. Not checked: typing a password, reset e-mail.
- Tests: tests/journey.test.mjs (new), visual/ui-states describe the new design.

# Audit implementation (AUDIT.md, 61 findings), finished

Resume with "Resume from PROGRESS.md": this section is enough on its own.

## Rules (from the owner, 2026-11-12)
- Web app only; src/core and supabase/functions in scope. Never edit mobile/ (list follow-ups in
  mobile/PROGRESS.md "To catch up (audit ...)"); keep mobile tests passing (`cd mobile && npm test`).
- Never touch src/landing/. Never `git add -A`; stage only changed files. Do not push.
- One commit per finding, ID in the message. Update this section after every finding.
- All user-facing text Slovenian, in src/core/strings.js. No new paid services, no new AI calls. Groq stays.
- Migrations: one new SQL file per phase that needs one, applied with the Supabase CLI
  (`npx supabase@latest db query --remote --yes -f <file>`). Cannot apply -> note here, go on.
- Every security fix gets a regression test (S5 trial reset, S1/S3 no injury memory + no weight in
  plan call, account deletion removes every row, no write for under-15).
- Finding larger/riskier than AUDIT.md says -> skip, note why. "Not worth doing" list -> skip (S13).
- Questions for Jakob: most conservative option, recorded in DECISIONS.md (done for Q1-Q8).
- New features only if AUDIT.md justifies them, with no AI call and no paid service.
- Run only affected tests while working; full `npm test` + `npm run build` at the end of each phase.
- Chrome extension connected -> check changed screens at 390 px after each phase; else skip.
- End of each phase: one short entry below. At the very end: final report (totals, U6 AI-call
  numbers, DECISIONS.md entries, manual verification checklist).

## Phases (order) and status
1. Critical + security: S1 S5 S4 S2 S3 then S6 S7 S8(+P5) S9 S10 S11 S12 (S13 skipped)
2. Bugs/data: U4 U6 U5 F6 U10 U9 U12 U15 P4 F3 F8 (failed loads, wrong states, logging, plan/auth bugs)
3. Perf/code health: P1 P2 P3 P5 P6 P7 P8 P9 P10 P11 P12
4. UX: U1 U2 U3 U7 U8 U11 U13 U14
5. Visual: V1..V11 (skills redesign-existing-projects + design-taste-frontend)
6. Features: F1 F2 F4 F5 F7 F9 F10
(Every ID appears once; IDs moved between phases where the finding is a bug, not a feature.)

## Blockers
- None. (2026-11-12 the project was paused; reachable again 2026-11-13.)

## Migrations
- supabase/migration_v11.sql (phase 1): APPLIED 2026-11-13 with the CLI, verified (constraints present,
  authenticated has no DELETE on users, rls-live S5 checks pass).
- supabase/migration_v12.sql (phase 3, P10): APPLIED 2026-11-13, cron job prune-usage-logs verified.
- Next migration file (if any): supabase/migration_v13.sql, apply with
  `npx supabase@latest db query --remote --yes -f <file>`.

## Finding log (status: todo / done / skipped: reason)
Phase 1
- S1 done: injury memories (category injury, health words) out of plan call constraints.notes (periodization.js ~796, ai.js ~1065, plan.js ~359); test.
- S5 done (migration_v11 applied; live check in rls-live passes): revoke delete on public.users from authenticated; rls-live cleans test users with service role; test.
- S4 done (signup metadata legal_version/legal_accepted_at/age_15_plus; /zasebnost, /pogoji drafts; age guard in db.js; DB check in v11): signup checkbox (15+, terms, privacy) storing accepted version+timestamp; age step blocks <15 before first write; DB age check 15..100.
- S2 done (functions/delete-account NOT deployed: `npx supabase@latest functions deploy delete-account`; export client-side in core/account.js): delete-account Edge Function (auth user + every row; password unless no users row); JSON export in Settings; test.
- S3 done (LegalGate on every protected screen; health consent re-accept by consent_at < 2026-11-12, no migration; notices in Chat and injury dialog): remove weight from everything sent to AI (chat + plan); keep age + injuries for coach; new consent text (AI provider processes answers, not sold/ads); re-accept on version change; draft SL privacy (/zasebnost) + terms (/pogoji) routes marked draft; notice in Chat + injury dialog.
- S6 done (proxy caps: memory/reaction/motd/review 16k, chat/adapt 30k, plan 60k; client trims old chat turns; CAPTCHA NOT added, manual: needs Cloudflare Turnstile keys, see DECISIONS Q2; ai-proxy must be redeployed): per-kind input caps in ai-proxy (memory/reaction/motd ~8000 chars, chat ~30000). CAPTCHA: manual step (DECISIONS Q2).
- S7 done (insert usage row first, count including it, drop the row on refusal; no migration needed; redeploy ai-proxy): rate limit insert-then-count (or SQL function) in ai-proxy.
- S8 done (char_length/size checks NOT VALID in v11; db.js + memory.js clean text via validate.js): DB char_length checks on text columns + plan_json size; sanitizeText (validate.js) in db.js writes (with P5).
- S9 done (CSP self + *.supabase.co, frame-ancestors none, nosniff, referrer, XFO, permissions; check the app on a Vercel preview for CSP console errors): vercel.json headers: CSP (self, Supabase URL, fonts), frame-ancestors none, Referrer-Policy, nosniff.
- S10 done (app 8; MANUAL: Supabase Auth -> Email -> Minimum password length 8 + leaked password protection): MIN_PASSWORD_LENGTH 8 (auth-flows.js:27); Supabase dashboard step listed for owner.
- S11 done (quoteData + DATA_NOT_INSTRUCTIONS in coach-prompt, ai.js, memory extraction; memory DB limit 200 in v11): memories + notes in a "data, not instructions" block in coach-prompt.js buildRunnerContext.
- S12 done (_shared/cors.js; APP_ORIGINS secret for previews / new domain; redeploy ai-proxy, entitlement, billing, delete-account): CORS echo only allowed app origins (_shared/http.ts, ai-proxy).
- S13 skipped: "Not worth doing" in AUDIT.md.
Phase 2
- U4 done: Dashboard load failure -> error state with retry (Dashboard.jsx:105), not "no plan".
- U6 done (memory-signals.js filter; proxy hourly limit ignores memory; AI calls per on-topic chat message: before 2 always, after 1 + 1 only for fact-like messages, 1.43 on the 14-message test sample that is 43% facts; hourly room: before ~15 messages, after 30): chat hits hourly limit (30/h) after ~15 msgs: memory call per message. Memory not counted against limits; extraction only on fact-like messages (F7 same fix). Report AI calls per chat message before/after.
- F7 done with U6: done together with U6 (keyword pre-filter, situations.js words).
- U5 done: Log.jsx:55-90 confirm right after insert; reaction/adaptation load after; no duplicate on resubmit.
- F6 done (coach-prompt modelTurns; retry button on the error bubble): Chat failed reply: retry button, never two user turns in a row to the model (Chat.jsx:175-197).
- U10 done: ErrorBoundary around routes, "Poskusi znova".
- U9 done in S4 (age step stops under-15 before any write, commit 622587e).
- U12 done (DECISIONS Q1): trial-ended (payments off) screen: what next + export/delete/sign out (App.jsx:55).
- U15 done: rebuild screen says current plan is deleted and new starts at week 1 on <date>.
- P4 done (db.js replacePlan: one bulk upsert with created_at reset, then trim; no RPC needed): plan save atomic (plan.js:361-378): bulk upsert / RPC.
- F3 done (Log asks once before a second run on the same date; rest-day card shows an off-plan run): second log same date -> block/merge; off-plan runs shown in week list.
- F8 done: daily coach line cached per day in localStorage (Dashboard.jsx:158-183).
Phase 3
- P1 done (app-entry 787 kB -> 719 kB; pages in their own chunks): React.lazy for Onboarding, Plan, Chat, Settings, Log, Paywall, ResetPassword (App.jsx:6-15).
- P2 done (knowledge in its own 143 kB chunk loaded on the first chat/plan prompt; app-entry 719 -> 578 kB, 178 kB gzip): knowledge-files.js eager glob -> dynamic import inside ai.js.
- P3 done (30 s read cache in db.js for getPlans/getWorkouts, dropped on every write and on sign-out; one visibility listener; no context store needed): small plan+workout context store, invalidated on write; one visibility listener.
- P5 done with S8 (control-char regex escaped, sanitizeText wired into db.js writes, age clamp 15): validate.js: escape raw control chars as \u escapes, wire into db.js (if not done in S8).
- P6 done in part (tests/deno: 10 ai-proxy handler tests on a fake Supabase via import map, run by npm test when deno exists, `npm run test:functions`). Not done: callAi ladder, createInitialPlan, db.js tests, they need a module mock for supabase.js (larger than S): ai-proxy handler tests with fake Supabase (auth, 402, limits, plan build, review claim); callAi ladder; db.js.
- P7 done (eslint.config.js: recommended + react-hooks, `npm run lint` clean; .github/workflows/ci.yml lint+test+build; lint fixes removed dead code: TYPE_SL, unused params/imports; Plan.jsx failed load now shows error + retry like U4): ESLint + react-hooks plugin, GitHub Action (npm test + build).
- P8 done (debounce 400 ms + pagehide flush; splitting per step left for when U8 changes the flow): debounce Onboarding draft localStorage write.
- P9 done: README rewrite from PROGRESS.md.
- P10 done (migration_v12 APPLIED 2026-11-13: pg_cron enabled, prune_usage_logs monthly): pg_cron monthly prune ai_usage/plan_builds > 90 days (keep newest build per user).
- P11 done (esm.sh supabase-js@2.110.0, same as the app; redeploy functions): pin @supabase/supabase-js version in every Edge Function import.
- P12 done (components/ChatComposer.jsx): Chat input in its own component / memo list.
Phase 4
- U1 done: 7 onboarding "Continue" -> t.common.continue (Onboarding.jsx:561,598,756,902,1031,1170,1238).
- U2 done (core/dates.js weekdayShortSl, dayMonthShortSl, weekdayDateSl, dayMonthLongSl): dates sl-SI via one helper (WorkoutCard.jsx:126, Dashboard.jsx:49, Plan.jsx:31).
- U3 done (Danes card under the header, expanded until logged; visual weight in V1): "Danes" card under greeting on Dashboard (with V1).
- U7 done: week header always links to /plan (DECISIONS Q4).
- U8 done (DECISIONS Q5): weight optional (Q5), name+body one screen, step counter.
- U11 done (Račun in podatki: export, delete, sign out everywhere, legal links, VITE_SUPPORT_EMAIL contact; email change still not offered): Settings "Račun" block: delete, export, privacy/terms links, contact email.
- U13 done: chat textarea auto-grow, max ~1000 chars.
- U14 done (components/Dialog.jsx): clear-chat dialog Escape + focus trap.
Phase 5
- V1 done: dominant today card (with U3).
- V2 done: done cards full opacity (WorkoutCard.jsx:177), only locked dimmed.
- V3 done (rule in tailwind.config.js; tests/visual.test.mjs enforces it): radius system: buttons pill, inputs/inner 12px, cards 20px; .btn-primary on card.
- V4 done (plan chart: hover volume label dropped, long plans label every 4th week; ring label was English "this week", now t.dashboard.ringLabel): min 12px text (Plan.jsx:237,250,299, Log.jsx:232).
- V5 done: text-zinc-600 -> zinc-400/500 for readable text.
- V6 skipped: DECISIONS Q8 (phone-first, desktop as fallback).
- V7 done (components/Skeletons.jsx): skeletons for Chat and Plan.
- V8 done (header shows t.chat.leftHeader; t.chat.online kept for mobile): remove fake "online" status in Chat header (or show messages left).
- V9 done (html.motion-seen after 1.5 s of the first screen per session): fade-up only on first load per session.
- V10 done (public/og-image.png rendered from an HTML card with headless Chrome; og:image absolute on runko-omega.vercel.app, change with the domain): og:image /og-image.png add the image (public/).
- V11 done (strings.js copy only, comments untouched; en-dash number ranges are hyphens too): em-dashes in strings.js -> commas/full stops (app strings only).
Phase 6
- F1 done (db.js updateWorkout/deleteWorkout; editor on /teki): edit/delete logged run (db.js updateWorkout/deleteWorkout + UI).
- F2 done (/teki, src/pages/History.jsx + core/run-history.js; linked from the Dashboard, nav stays 4 items per Q4): run history list with weekly totals, reachable from nav/Dashboard.
- F4 done (core/planning/move.js rules + plan.js moveSessionInWeek; "Prestavi na drug dan" on current-week cards, no AI call): move a session to another day in the same week (planning/days.js spacing), no AI.
- F5 done (Settings ProfileEditor; goal and days stay behind the rebuild): Settings: name, age, weight editable in place.
- F9 done (RaceEndCard: recovery block navada 4 weeks level 1, new race, switch goal): BlockEndCard for finished race plans.
- F10 done (public/manifest.webmanifest, icons 192/512 maskable, apple-touch-icon 180, rendered from the logo with headless Chrome): manifest.webmanifest + icons.

## Phase notes
- Phase 1 (2026-11-12) done: S1 S5 S4 S2 S3 S6 S7 S8(+P5) S9 S10 S11 S12; S13 skipped. npm test: all pass
  except rls-live SKIPPED (DB unreachable); build ok; mobile tests 78 pass. Chrome extension not
  connected: no browser pass. migration_v11 applied on 2026-11-13.
  Check by hand: signup checkbox + links (/pogoji, /zasebnost); LegalGate shows once for an existing
  account; under-15 age stops onboarding and delete works; Settings export downloads JSON; delete
  account with wrong/right password; health profile asks consent again; CSP has no console errors on
  a Vercel preview; deploy ai-proxy, entitlement, billing, delete-account together; Supabase min
  password 8 + leaked-password protection; Turnstile CAPTCHA if wanted (DECISIONS Q2).
- Phase 2 (2026-11-13) done: U4 U6(+F7) U5 F6 U10 U9 U12 U15 P4 F3 F8. npm test: 2820 checks, all pass
  after v11 was applied (rls-live ran live); build ok; mobile 78 pass. No browser pass (extension not
  connected). Check by hand: Dashboard offline shows the error + retry; log a run with the network
  cut after Shrani (one row only); chat with the proxy failing -> retry bubble; Log twice on one date
  asks once; rest day with a run shows "Tek izven načrta"; rebuild first screen notice; trial-ended
  screen (payments off) shows date, next steps, export, delete; daily line one call a day.
  Redeploy ai-proxy for U6 (memory not in hourly limit).
- Phase 3 (2026-11-13) done: P1 P2 P3 P5(in S8) P6(part) P7 P8 P9 P10 P11 P12. npm test 2862 checks
  pass (incl. 10 Deno handler tests, rls-live live); lint clean; build ok (app-entry 787 -> 579 kB,
  243 -> 178 kB gzip); mobile 78 pass. migration_v12 applied. Check by hand: first chat message and
  first plan build load the knowledge chunk (network tab); Dashboard <-> Plan <-> Chat navigation
  shows fresh data after logging a run; onboarding draft survives a reload; Plan screen offline
  shows error + retry. Push needs the CI workflow to go green on GitHub once.
- Phase 4 (2026-11-13) done: U1 U2 U3 U7 U8 U11 U13 U14 (U4 U5 U6 U9 U10 U12 U15 in phase 2).
  npm test 2898 pass; lint clean; build ok; mobile 78 pass (SUPPORT_EMAIL kept out of core/env.js,
  the mobile platform test requires the same exports). No browser pass. Check by hand at 390 px:
  onboarding name+age+weight screen and "Korak N od M"; Danes card on Dashboard (also on a rest
  day and on a Sunday); "Cel načrt" link in the week header; Slovenian dates on cards and Plan;
  Settings "Račun in podatki" (set VITE_SUPPORT_EMAIL on Vercel); chat textarea growth, Enter vs
  Shift+Enter on desktop, counter near 1000; clear-chat dialog Escape and Tab.
- Phase 5 (2026-11-13) done: V1 V2 V3 V4 V5 V7 V8 V9 V10 V11; V6 skipped (Q8). npm test 2997 pass;
  lint clean; build ok; mobile 78 pass. tests/visual.test.mjs guards radius, text size, contrast,
  em-dash. No browser pass. Check by hand at 390 px: Danes card stands out, ring smaller; done
  cards readable; pill buttons on the workout card; plan chart week numbers on a 20+ week plan;
  effort labels in Log fit at 12 px; Chat and Plan skeletons; chat header "Danes še N sporočil";
  second tab visit has no fade-up replay; share preview of the URL shows og-image.png.
- Phase 6 (2026-11-13) done: F1 F2 F4 F5 F9 F10 (F3 F6 F7 F8 in phase 2). npm test 3036 pass; lint
  clean; build ok; mobile 78 pass. No browser pass. Check by hand at 390 px: /teki list, edit a run,
  delete a run (confirm dialog); "Prestavi na drug dan" on a missed session and on today's card;
  Settings profile "Uredi" (try age 14: refused); a finished race plan shows the end card;
  "Add to home screen" on a phone shows the Runko icon.

## AUDIT IMPLEMENTATION COMPLETE (2026-11-13)
- 61 findings: 58 done, 1 done in part (P6: handler tests yes; callAi / createInitialPlan / db.js
  tests no, they need a supabase.js module mock), 2 skipped (S13 "Not worth doing", V6 by Q8).
- Migrations v11 and v12 applied and verified. Nothing pushed.
- To deploy (owner): functions ai-proxy, entitlement, billing, delete-account (new), stripe-webhook,
  trial-reminder (pinned supabase-js), then push; Supabase Auth: min password 8 + leaked-password
  protection; optional secrets APP_ORIGINS (new domain / previews), Vercel env VITE_SUPPORT_EMAIL.
- Tooling note for the next session: the Bash tool collapses double backslashes and turns
  backslash-u escapes into real characters (heredocs, node -e). Use Edit/Write for such text.

---

# Research engine — progress

The Phase 3-6 plan was lost in a /clear; phases 3-6 below were reconstructed
from the code comments (Phase 3 = walk-run rules, Phase 5 = walking plan / Goom
table, Phase 6 = knowledge files + ai.js) — Phase 4 scope is my own choice.

## Done
- Phase 0-2: gate, limits, load rules (see git log).
- Phase 2 review: run-walk counts toward minimum readiness of a completion
  goal up to a half (long run 40% of the distance). Verdicts now stretch:
  half in 10 wk at 20 km/wk, 10 km in 8 wk at 8 km/wk, returning 10 km in 6 wk,
  62-year-old injured half. Still unsafe: student-zero-half-5w, zero-marathon-16w.
- Phase 3: walk-run rules — +10 running min a week cap, standard ladder
  re-cut to 8,10,12,14,16,18,20 running min (+6/wk on 3 days), property
  `walkRunWithinLimits` in tests/personas/properties.mjs.

- Phase 4: teens 15-17 (p08 r9-11, r14-16: weekly km / run-day / long-run
  ceilings, longest goal 10 km at 15 and a half at 16-17, marathon refused)
  and BMI 30+ beginners (p05 r12, r15, r17, r29: 3 run days, no intensity 26
  weeks, earliest race 12/26/52 weeks). Limits in limits.js, enforced in
  feasibility.js, build-distance.js, build.js.
- Phase 5: walking-first plans and the Goom table. BMI 30-34.9 / 35-39.9: 3 / 6
  weeks of brisk walking before the ladder (p05 r8-9, WALK_BASE_* in rules.js,
  walkBase in build-time.js); BMI 40+ without clinician agreement: a 12-week
  walking-only plan instead of the old block (p05 r4, gate restriction
  walkOnly); postpartum returners get the Goom table as a 'postpartum' ladder
  (weeks 3 and 6 trimmed to keep +10 running min/week, noted in build-time.js).
  New workout type 'walk' + phase 'walk' in UI strings, ai.js, logging.

- Phase 6: knowledge files (methodology, workout-types, beginners, faq,
  recreational, returning, short-race, INDEX) and the plan-page "how built"
  string no longer quote a flat 10% weekly / 30% long-run share; ai.js itself
  carried no such numbers (its per-week rules come from the engine), so it is
  unchanged apart from the new 'walk' type texts.

## Next
BLOCKED: supabase CLI 401 (not logged in / no SUPABASE_DB_PASSWORD). Run
supabase/migration_v7.sql in the SQL Editor, then `npm test` (rls-live runs once the
migration is in), push to main.

## Open questions
- The injured 62-year-old half: comfortable readiness computes to 55 weeks
  (5%/wk, holds, 2:1 cycles, 45% share) — literal rules, may be worth a look.

## Second batch (items from the original plan that Phases 3-6 missed)
Group A: assessment and scenario selection — returning by break length
(<=5, 6-28, 29-56, >56 days; Daniels), injury return (p06 walk-run, Z1-Z2 to
50% of pre-injury volume), beginner race gating (half/marathon after 6 months
running; marathon only run-walk and >= 26 weeks), minimum plan weeks (b03 r9),
marathon prediction by volume.
Group B: intensity and placement — quality sessions by level/phase and
population caps, phase content (b03 r18-21), polarized/pyramidal, MP segments
(<=110 min), low-intensity floor 75%/70%, race-week last quality 4/6 days out,
easy run 20 min..0.75 long, strides, optional strength notes, post-race
recovery clocks, 72 h between hard sessions at 60+.
Group C: masters 40-49/50-59, time-crunched p07, Gulati HRmax, teen quality
limit + growth-spurt cap, caesarean week 16 / pelvic-floor gates, remove the
bmi_40 block screen in Onboarding.jsx.
Group D: 35 runtime summaries in knowledge/research/ (<=350 tokens, frontmatter
scenarios/populations/situations), plan call loads scenario + <=2 population
notes (one AI call), chat via detectSituations, tests.
Status: Group A done (returning.js, gating, min weeks, marathon prediction; tests/returning.test.mjs).
Group B done (planning/intensity.js post-pass: quality caps, gaps by age, low-intensity floor, race week, easy-run limits, strides, MP long runs, strength notes, post-race clocks in plan.post_race; tests/intensity.test.mjs + intensityRulesKept property).
Group C done (masters 40-49 + 60+ beginner rules, time-crunched p07, Gulati via heart-rate.js formulaAge, teen growth-spurt cap, caesarean week 16 / tear / pelvic-floor gates, few-days notice). The bmi_40 block screen: Onboarding.jsx has no bmi_40-specific screen (its generic "blocked" step is still reachable for other reasons), so nothing to remove. NEEDS supabase/migration_v8.sql (pelvic_floor_symptoms, severe_tear, height_gain_cm_3mo on health_profiles) — run it in the SQL Editor; saving works without it until one of the three new answers is given.
Group D done (knowledge/research/*.md x35, situations.js, frontmatter.js, research-select.js, knowledge.js buildResearchPlanBlock + chat, ai.js plan prompt; tests/research.test.mjs). Plan-call populations are age/schedule only (teen, masters, time_crunched): BMI, postpartum and injury notes are chat-only so no health data reaches the AI.

## Landing page (phase 1: layout, structure, routing)
Public marketing page at "/" for logged-out visitors. Signed-in runners still get the dashboard at "/".
- Routing: src/main.jsx now decides which bundle to load. Guest on "/" with no saved session and no auth
  params in the URL -> src/landing/entry.jsx (no router, no Supabase, no app code). Everyone else ->
  src/app-entry.jsx (the old main.jsx, unchanged). A stale saved session boots the app, which shows the
  landing through Home in App.jsx. Recovery / failed email links (tokens or error_code in the URL) always boot
  the app, so password reset, Supabase Site URL and every navigate('/') work as before. Nothing in src/core touched.
- Buttons: "Prijava" -> /auth, "Začni brezplačno" -> /auth?mode=signup (Auth.jsx opens the signup tab for that).
- Styles: separate Tailwind build (tailwind.landing.config.js + src/landing/landing.css), same tokens as the app.
  The app config now excludes src/landing so neither bundle carries the other's CSS.
- All copy and mock data: src/landing/content.js (Slovenian, one export per section, prices "€ X").
- Sections in src/landing/sections/, shared bits in src/landing/ui/ (Reveal, Buttons, Logo, PhoneFrame, screens).
- index.html: lang="sl", Slovenian title/description, Open Graph placeholders (TODO: /og-image.png, production URL).
- Phase 2 hooks: data-anim="hero-copy|hero-phone|hero-input" (Hero), data-msg (chat messages), data-screen (pinned
  phone screens), <Reveal> wrapper (swap for Motion whileInView), data-menu (mobile menu).
- Placeholders to replace: legal links and social URLs in footer, image slots in Audience (`image: null`), real
  screenshots for the phone (PhoneFrame children), prices, the og image.
- Motion: CSS only, everything under prefers-reduced-motion: no-preference. The marquee is the page's only one.

## Landing page (phase 2: fixes, motion, mockups)
Content: no coaches, authors, books or "VDOT" anywhere; trust strip is now "Temelji na športni znanosti" /
"Od prvega kilometra do maratona" / "1 mesec brezplačno". Audience is five cards (Začetniki, Rekreativci, Prvi
polmaraton ali maraton, Tekmovalci, Po premoru), each ending in a concrete "Primer tedna". No pregnancy, postpartum,
birth or midwife wording on the page (safety note and FAQ are a neutral "Runko ne nadomešča zdravnika"). App logic and
safety rules untouched.
Layout: Kako deluje on desktop is one pinned stage (text column + phone, 42vh of scroll per step, was ~78vh); the
mobile list is unchanged (markup verified identical). Hero cards on small screens sit above/below the phone instead of
over it. Audience shows all five at lg with no arrows; below lg it stays a swipe row (arrows only at md).
Motion (no library, CSS + IntersectionObserver, all under prefers-reduced-motion: no-preference, one easing --ease):
hero cards enter, drift, send a data packet into the phone and the plan rows fill in; step screens cross-fade; plan
chapter bars grow / gauge draws and the needle swings / week days tick in; chat plays once (typing dots, messages one
by one, memory lines light up); Napredek count-ups, growing bars, filling ring; card lift + press states; marquee
pauses on hover/focus. Toolkit: src/landing/ui/motion.jsx (useSeen, Play, CountUp).
Fixed a phase-1 bug: the weekly bars in Napredek had zero height and never showed.
Phase 3 slots: content.js `slots` (hero phone + four step phones: set a path in /public and it replaces the drawn
screen), Audience `image`.
Size: landing JS 138 kB (37 kB gzip), CSS 45 kB (8.8 kB gzip); app bundle unchanged.

## Landing page (copy update, verbatim Slovenian text)
Hero, trust item 1, Kako deluje (4 steps), Plan chapter (new "Tek brez tekme" tile replaces the RPE tile), Coach,
Napredek and Za koga texts replaced from the supplied copy; meta description now matches the hero subheadline. The
"Najprej varnost, potem kilometri" section is removed (component, copy and its Landing entry; nothing linked to it).
FAQ: the listed questions updated/added in the given order, and the one existing question that was not listed
("Kako se trener spomni mojih podatkov?") kept, right after "Na katere tekme...". 9 questions in total.
Claims checked against the app: step 4 and FAQ "izpustim trening" keep the automatic-adaptation wording (core/plan.js
maybeAdaptPlan after a missed or hard logged run, adaptCurrentWeekIfNeeded at each new week); "Povzetek tvojega tedna"
uses the no-summary wording because the app has no end-of-week summary or analysis.
Production bug found and fixed: in the built site the minifier merged the two dynamic imports in src/main.jsx into one
call and Vite kept only the APP's preload list, so a guest got no landing CSS and downloaded the whole app. The dev
server hides this. The imports are now separate loader functions (see comment in main.jsx). Verified on `vite preview`:
guest loads only landing chunks + landing CSS, /auth loads only app chunks, no horizontal overflow at 375/768/1440.

## Paid plans (Start / Pro, Stripe)
Source of truth for the rules: supabase/functions/_shared/entitlements.js (plain JS, imported by the Edge
Functions under Deno and by the app and tests under Node/Vite). Tiers none / trial / start / pro; `comped`
reads as pro. The server decides (ai-proxy on every AI call, `entitlement` function for the app's display
and for plan builds); the app only shows what `fetchAccess()` returns.

- Stage 1 (entitlements): migration_v9.sql (subscriptions, plan_builds, ai_usage.billable, no more
  trial_end default), _shared/{entitlements.js, access.ts, http.ts}, functions/entitlement, ai-proxy reads
  the shared rule, refuses unknown `kind`s and applies daily per-kind ceilings from Ljubljana midnight.
  Old no-card trials (users.trial_end in the future) keep access to that date, then the paywall.
- Stage 2 (Stripe, test mode only): _shared/stripe.js (REST without the SDK, signature check with WebCrypto,
  idempotent and order-safe event handling), functions billing (checkout / portal / sync after Checkout) and
  stripe-webhook (deploy with --no-verify-jwt), stripe_events table, scripts/stripe-setup.mjs (products,
  4 prices by lookup key, founding coupon + code USTANOVNI, portal settings, webhook endpoint), Settings →
  Naročnina opens the portal. Setup steps and manual tests: STRIPE_CHECKLIST.md.
- Stage 3 (no free tier): tier none = components/Paywall.jsx and nothing else, before onboarding too (App.jsx
  Protected + OnboardingGate); /paket shows the same picker to anyone who wants to subscribe early. Prices and
  the feature matrix live in src/core/pricing.js (shared with the landing page; tests/pricing.test.mjs checks
  them against Stripe's prices and the server's limits). Removed: the free tier's static quote, the "Premium"
  hints in Dashboard / Log / Plan, the Chat paywall. Nothing is deleted when access ends.
- Stage 4 (limits): chat 10/50 a day in the ai-proxy (`chat_limit`, Slovenian message; Start hears about Pro;
  off-topic replies never reach the proxy so never count; a model fallback is not billed twice). Chat shows
  "Danes še N sporočil" from 3 left and closes the input at 0. Plan builds: core/plan.js asks the
  `entitlement` function to reserve one (plan_builds) after the pipeline and before the AI call; the proxy
  describes a plan only under a fresh reserved build (max 4 calls, 1 hour). Start once a month, Pro 5 a day
  (hidden), trial 1 plan. Onboarding (rebuild), Dashboard and Settings say when the next build is possible.
  The old client-side PLAN_LIMIT_ENABLED switch is gone. Known gap: training_plans rows are still written by
  the client, so someone bypassing the app could save a plan without the AI text; the AI cost is protected.
- Stage 5 ("Poškodba / bolezen"): src/core/health-break.js (pure, no AI): rest for the reported days, then
  easy-only running from 50-60 % (33 % after 4+ weeks off, as planning/returning.js) back to the full plan over
  3-28 days; quality sessions become easy, walk-run days keep their ladder, never more than the original day or
  week. Changed weeks carry plan_json.health_break and guard.isAdaptable keeps the AI adaptation off them.
  training_breaks table (migration_v9) stores the report and the original weeks ("Razveljavi"). Button +
  dialog + notice: components/HealthBreak.jsx on Dashboard and Plan. Over 14 days or strong pain: a calm
  doctor note. The coach gets an INJURY / ILLNESS block (coach-prompt.js healthBreakContext).
- Stage 6 (weekly review, Pro and trial): generated lazily on the first Dashboard load of a new week (no cron).
  The numbers (runs and km planned vs done, missed sessions) are counted by core/weekly-review.js; one AI call
  (kind `review`, JSON, 700 tokens) writes a short summary, 1-2 highlights and one focus. The ai-proxy claims
  weekly_reviews (runner, week) BEFORE calling, stores the result itself, refuses a second one (409), and
  releases the claim only if nothing was generated. Start sees a locked teaser. components/WeeklyReview.jsx.
- Stage 7 (landing): Pricing section rebuilt from src/core/pricing.js (yearly / monthly switch, yearly selected,
  Start and Pro with the feature matrix, founding note). "1 mesec brezplačno" -> "14 dni brezplačno" in the
  trust strip, pricing band, final call and og:description; FAQ "Kaj se zgodi po 14 dneh?" and "Kako prekličem
  naročnino?". The comparison table's "€ X" placeholders became "Od 5,00 € / mesec" (Runko) and "Po dogovoru"
  (personal coach). Not checked in a browser (extension not connected): look at #cene at 375 px and 1440 px.
- Stage 8 (trial reminder, DISABLED): functions/trial-reminder + _shared/trial-reminder.js. Daily run, emails
  trials ending in 24-48 h once per trial end (subscriptions.trial_reminder_sent_for), Slovenian, via Resend.
  Does nothing until TRIAL_REMINDER_ENABLED=true; see Before launch.
- Stage 9 (tests): entitlements, stripe (fixtures in tests/fixtures/stripe/), pricing (incl. landing),
  usage-limits, health-break, weekly-review, trial-reminder; rls-schema knows the server-only tables;
  rls-live checks the v9 tables once migration_v9 is run (listed as SKIPPED until then). 2557 checks pass.

### Paid plans: waiting on the owner (nothing is deployed)
1. Run supabase/migration_v9.sql in the SQL Editor.
2. Stripe test key, then STRIPE_CHECKLIST.md steps 3-4 (setup script, secrets, deploy ai-proxy, entitlement,
   billing, stripe-webhook --no-verify-jwt). ai-proxy MUST be redeployed together with entitlement: the app now
   sends kind `review` and plan `build_id`, and reads its access from `entitlement`.
3. Comp the founder and the 2 testers (SQL above).
4. Manual tests: STRIPE_CHECKLIST.md step 5.

- Creator role (after Stage 9): subscriptions.creator, set only by SQL (set_creator.sql). Tier `creator`:
  no chat limit, no daily or hourly AI limits, no plan-build limit or fair-use cap, weekly review, never the
  paywall. Different from comped (Pro with Pro's limits). The weekly review is still written once per week
  (it is a summary of that week), and a single plan build still allows 4 AI calls.
- Old no-card trials: unchanged until their trial_end, not comped. They keep rebuilding plans as before (Pro's
  rule: no monthly limit, hidden 5 a day); chat is 50 a day like every trial.
- Landing pricing redesigned with the two design skills (double-bezel cards, sliding yearly/monthly switch,
  Pro wide and recommended, founding note, "Začni 14 dni brezplačno", three trial facts). Side by side from
  1024 px, stacked with Pro first below. Checked in headless Chrome at 375 (no horizontal overflow), 768, 1440.

### Payments switch (no Stripe yet)
`PAYMENTS_ENABLED` (Supabase secret, off unless "true") is read by the Edge Functions; the app gets it as
`access.paymentsEnabled`. The landing page is static, so it reads the same switch at build time as
`VITE_PAYMENTS_ENABLED` (Vercel env). All trial wording: `trialCopy()` in src/core/pricing.js (landing, the
share description in index.html via vite.config.js, the paywall).
While OFF: new signups keep the 1-month no-card trial (users.trial_end default; a signup still in onboarding
counts from the signup time); trial = Pro features and limits, plans rebuilt like Pro; a finished trial shows
"Plačljiva paketa prihajata kmalu" instead of the paywall (no Checkout or portal buttons anywhere); Settings
has no Naročnina; landing says "1 mesec brezplačno, brez kartice" and drops the cancel FAQ; billing answers
503 payments_disabled and stripe-webhook 503 without needing any secret; the trial reminder stays off.
Creator, comped, limits, the injury button and the weekly review work normally.
While ON: everything as built in Stages 1-9.

### Deploy now (no Stripe, no v10)
1. migration_v9.sql: done (the live RLS audit passes on its tables). set_creator.sql if not run yet.
2. Do NOT set PAYMENTS_ENABLED (or set it to false). Do not set VITE_PAYMENTS_ENABLED on Vercel.
3. Deploy ALL functions: ai-proxy, entitlement, billing, stripe-webhook (--no-verify-jwt), trial-reminder
   (--no-verify-jwt), then push to main (Vercel builds the app) right after.
4. Do NOT run migration_v10_cutover.sql.

### Migration order (production, old app still live)
1. `supabase/migration_v9.sql` any time: it only adds tables, columns and indexes; the live app and every
   current user are unaffected (tests/entitlements.test.mjs checks it never touches public.users).
2. `set_creator.sql`.
3. Stripe setup and secrets (STRIPE_CHECKLIST.md), then deploy ALL functions and push the app together.
   The new ai-proxy alone would break plan text for the old app (it requires a plan build id).
4. Right after: `supabase/migration_v10_cutover.sql` (new signups no longer get the automatic no-card trial).

### Extend one user's trial by N days
```sql
update public.users
   set trial_end = greatest(trial_end, now()) + make_interval(days => 14)  -- N days
 where id = (select id from auth.users where email = 'name@example.com')
returning trial_end;
```
From the later of the current end and today, so an expired trial restarts from today.

### Comped accounts (Pro without paying)
In the Supabase SQL Editor, once per person (after migration_v9):
```sql
insert into public.subscriptions (user_id, comped)
select id, true from auth.users where email = 'name@example.com'
on conflict (user_id) do update set comped = true;
```
To end it: `update public.subscriptions set comped = false where user_id = (select id from auth.users where email = 'name@example.com');`
The person sees Pro the next time the app loads.

## Mobile app (mobile/)
Expo app built in six phases; the committed log is mobile/PROGRESS.md (kept separate because this file carries uncommitted landing-page notes). Shared-core changes: src/core/knowledge-files.js (new), env.js `AUTH_OPTIONS`, supabase.js spreads it, strings.js `reminders`.

## Before launch
- [ ] Buy the domain.
- [ ] Set up Resend as custom SMTP in Supabase (Authentication → Emails → SMTP Settings). The built-in sender allows only a few emails an hour for the whole project.
- [ ] Slovenian reset-password email template with the "Nadaljuj" flow: the link is `{{ .SiteURL }}/reset-password?token_hash={{ .TokenHash }}&type=recovery` (AUTH_CHECKLIST.md §0). Mobile must support token_hash links first (mobile/PROGRESS.md, "To catch up").
- [ ] Raise the minimum password length to 8, in the app (`MIN_PASSWORD_LENGTH` in src/core/auth-flows.js, mobile screens) and in Supabase (Authentication → Sign In / Providers → Email → Minimum password length). Existing shorter passwords still log in; the new minimum applies to new and changed passwords.
- [ ] Update Site URL and Redirect URLs to the new domain (Authentication → URL Configuration): `https://<domain>`, `https://<domain>/**`; keep `runko://reset-password`.
- [ ] Payments on, in this order:
  1. Create the Stripe account (test mode first).
  2. `node scripts/stripe-setup.mjs` with the sk_test_ key (STRIPE_CHECKLIST.md step 3).
  3. Supabase secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (STRIPE_CHECKLIST.md step 4).
  4. Flip the switch: `npx supabase@latest secrets set PAYMENTS_ENABLED=true` AND Vercel env
     `VITE_PAYMENTS_ENABLED=true`, then redeploy Vercel (the landing wording flips back to "14 dni
     brezplačno" from trialCopy() on that build; nothing to edit by hand).
  5. Run `supabase/migration_v10_cutover.sql` right after (new signups stop getting the no-card month).
  6. Manual tests: STRIPE_CHECKLIST.md step 5. Live keys later + `STRIPE_ALLOW_LIVE=true`.
- [ ] Turn on the "trial ends in 2 days" email (after Resend and the domain):
  1. `npx supabase@latest functions deploy trial-reminder --no-verify-jwt`
  2. `npx supabase@latest secrets set TRIAL_REMINDER_ENABLED=true RESEND_API_KEY=re_... EMAIL_FROM="Runko <pozdrav@<domain>>" APP_URL=https://<domain> CRON_SECRET=<long random string>`
  3. SQL Editor (Database → Extensions: enable pg_cron and pg_net first):
     `select cron.schedule('trial-reminder', '0 8 * * *', $$ select net.http_post(url := 'https://<project-ref>.supabase.co/functions/v1/trial-reminder', headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')) $$);`
  4. Test with a Stripe test subscription whose trial ends in ~40 hours.
- [ ] Stripe live mode: repeat STRIPE_CHECKLIST.md with live keys, then set `STRIPE_ALLOW_LIVE=true`. Decide on Stripe Tax (prices are VAT-inclusive, Tax is not configured).
- [ ] Privacy policy and terms of use, including plans built against advice ("Vseeno naredi plan": the runner confirms the risk once; the plan keeps every safety cap, but Runko does not consider the goal safe in the time available).
