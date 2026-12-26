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

# Decisions for runko-10 (2026-12-23)

Sources are listed in docs/PLAN-QUALITY.md; scores in docs/PLAN-REVIEW.md. [A] study, [B] published
plan or book, [C] coaching practice only.

## P1. Training rules removed or replaced
| Old rule | Now | Why |
|---|---|---|
| 10 km goal ceiling for 2 days a week, no override | A half is built on 2 days, with honest advice about a third run | Fokkema 2020 [A], FIRST [B]; no controlled study on 2 days exists |
| Plans capped at 30 weeks, flat "Predpriprava" before | Whole horizon in blocks of 8-10 weeks, each ending in a test or a new distance | Daniels, Higdon [B] |
| Long-run share caps (36 / 45 / 60%) | 30-day single-run rule and time on feet limit it; from 3 runs a week a wide proportion only | Frandsen 2025 [A]; published plans run from 25 to 70% [B] |
| No quality on 2 days below intermediate | One quality and one long run a week | FIRST [B] |
| Stacked intensity caps | One cap per workout type, about a quarter of the week hard from 4 runs up | Muñoz 2014, Festa 2020, Rosenblat 2025 [A] |
| Next week grew from the capped actual | Weeks follow a planned line to the peak; +20% stays the ceiling | Nielsen 2014, Damsted 2019, Buist 2008 [A] |
| No quality for complete beginners at all | After about 26 weeks of regular running | [C]; Higdon Novice has none [B] |
This replaces the long-run share decisions of 2026-09-26 (points 1 and 5).

## P2. AI writes less
- Choice: the one plan call writes the intro and one note per block. All session text comes from
  `src/core/session-text.js`. The weekly AI check only picks keep / shorter / easier / rest; code rebuilds the run.
- Reverse: the prompt is in `src/core/ai.js`, the merge in `src/core/plan-words.js`.

## P3. Test results change the paces
- Choice: a hard test (effort 4 or 5) updates the paces from the next week on, at most 3 VDOT points; a chosen target time stays.
- Reverse: remove the `applyTestResult` call in `Log.jsx`.

## P4. Phase 0 shipped (2026-12-23)
- Supabase was active again, every check passed, so the functions were deployed and main pushed (5a6f864).
- `APP_ORIGINS` allows production and localhost only (no preview addresses since 2026-12-24, CLAUDE.md). Payments stay off, v10 cutover not run.
- Vercel's login in front of previews stays on: turning it off is the owner's decision.

## P5. Redesign: the ridge line
- The logo is a ridge, so effort is drawn as one: a session as effort over minutes, the season as load over
  weeks with the runner on it. The drawings are computed from the plan, never decoration.
- One accent (orange = do this, or done). Phases and session types no longer have their own colours.
- Warm greys instead of cold zinc. One typeface, Archivo (SIL OFL, self-hosted, 75 KB), condensed for titles.
  Text on orange is dark: white on orange has too little contrast (about 2.8:1).
- Bottom nav: Danes, Načrt, Vpiši, Trener, Nastavitve. Replaces Q4 (Plan was reachable only through a card).
- Today shows the session itself, not a card about it. Past and future weeks are on Načrt, no week arrows.
- Onboarding: one recent run is enough (three were required, 15 fields); one day a week can be chosen.
- The race is not counted as training load in the season drawing, so the taper is visible.
- Health profile in Settings is closed until opened; consent rules are unchanged.

## P6. The long run climbs at a coaching pace
- Was: on long horizons the long run crept in a nearly straight line to 72% of its peak (9 km in week 10, 13 in
  week 40). Partly right (nobody holds a race peak for a year), mostly leftover caution.
- Sources: Higdon Half Marathon 3 goes from about 10 to 16 km in 11 weeks, Novice 2 from 4 to 12 miles, his
  base plan holds 6-8 miles outside race preparation. Frandsen 2025 limits the single run (10% over the 30-day
  longest) and found no link with week-to-week change. Fokkema 2020: longer long runs, faster halves, no more injuries.
- Now: about 0.6 km per loading week up to a standing long run (78% of the peak for a half, 85% for 5/10 km, 72%
  for a marathon), then cycles that each stand a little higher, then the race block. Reverse: `trend` in season.js.

## P7. What two independent reviews changed
- Paces without logged runs: from the target time (1.5% under it, bounded by level), else level, weekly volume and
  age. Before, the label alone set them and they contradicted the goal. The intro says they are an estimate.
- A test runs at race pace over its distance, by effort, and is repaced after a result.
- Half marathon tune-up only for advanced marathoners; 10 km tests only when the long run is past 12 km.
- Longest run about two weeks before 5 and 10 km races, unless the race distance has not been covered yet.
- Race week: no run longer than the longest easy run of the week before (volume keeps falling, Bosquet 2007).
- Keeping form: one hard session a week up to five runs (Hickson 1985: intensity holds form at reduced volume) [C].
- Peak long run of a half is about two hours: 16-17 km for slow runners, 19-20 for faster ones (Higdon Novice: 16 km).
- Kept against the review: 3 hours as the longest marathon run (owner, 2026-09-26), so slow marathoners stop at
  22-24 km; the plan says so. The standing long run in the middle of a year (P6). The NHS walk-run ladder without
  lighter weeks. Marathons on three days, halves on two.

## P8. The owner's rulings of 2026-12-23, second round
- **Past three hours: the owner's judgement, TO BE CONFIRMED by a human coach** (docs/COACH-REVIEW.md, question 1).
  Three hours stays the default. Up to 3.5 hours with a minute of walking after every five of running, at most twice
  per plan, never in the last three weeks, only after the runner has logged a three-hour run and says it caused no
  pain. Otherwise the plan stays at three hours and the intro explains the gap. Replaces the hard limit of 2026-09-26.
  How: planning/long-extension.js. Every plan is built at three hours; the last two runs at the limit are marked;
  Today asks once after the run (LongRunOffer.jsx); an injury, illness or other break takes it back. "Three hours"
  is 170 minutes or more, because the plan cuts its own three-hour run to whole kilometres. For a runner at 8 min/km
  3.5 hours is about 24-25 km, not the 26-28 km the reviewer wanted.
- **Nothing new right before a race.** The biggest week and the longest run are at least two weeks out, also in short
  plans, walk-run plans and for those who have not covered the distance yet (replaces that exception in P7).
  Bosquet 2007 supports the lighter weeks. Higdon's novice 10 km and half plans do put the longest run 7 days out, so
  this is the more careful choice, not the only one. A first 10 km after a break therefore peaks at 9 km; the brief in
  tests/quality/runners.mjs was changed from 10 to 9 km for that reason (Higdon Novice 10K: 8.9 km).
- **Heavier beginners** have their own ladders: from 30-second bouts at BMI 30, 15 at BMI 35, about 15 minutes of
  running in the first week, almost every step for two weeks, 16 to 20 weeks after the walking weeks. Sources:
  Bertelsen 2018 (RCT), Nielsen 2013 and 2014, as recorded in runko-research p05 (rules 10-14).
- **A beginner's year** climbs evenly to nine tenths of the peak instead of holding from the middle on; it applies to
  whoever starts below 40% of the peak. A half may reach 2 h 15 of long running when there are 36 weeks or more.
- **Short plans** (ten weeks or fewer) hold goal pace every other loading week from the second on, unless hard running
  is not allowed for that runner. Too short a run for the first set gets 2 x 1 km.
- **Slow marathoners** reach their three hours after about 60% of the race block and return to them.
- After the third review: three-day marathoners run one hard midweek session, 13 km at most, and none beside the longest
  run. (FIRST prescribes two hard ones; it also asks for two cross-training days, which we cannot count on.) Weekend-only
  runners never pair a hard Saturday with a full long run. Kept: late first tests, the flatter middle of a year.

## P9. The coach keeps gpt-oss-120b; the prompt changed instead
- 20 realistic questions, live on Groq with the app's own prompt and invented runners, on the three usable chat models.
  Judged by Claude, not by a native speaker.
- gpt-oss-20b: out. Says "vi", invents words and long runs that are not in the plan, one empty answer.
- qwen3.8-27b: stays closest to the plan and is short, but breaks basic words ("Vemš", "delavaš", "klanecov"). Also a
  preview model, dearer (about 0.29 cents an answer against 0.12) and would need an ai-proxy deployment.
- gpt-oss-120b: most correct Slovenian of the three, still not flawless: now and then a wrong ending or a gendered form.
- Prompt: rules on facts (no calories or diets, food, gels, ice, knee, shoes, no invented distances) after the old one
  advised 1300-1500 kcal a day and 300-400 g of carbohydrate; word rules; temperature 0.3, was 0.8. Example sentences
  were tried and removed: the model copied them into its answers.
- Limits seen on the project's own key: 100 requests a day and 8000 tokens a minute per model. That is about two chat
  answers a minute for all users together. Production uses the same key (compared by fingerprint, see P10).

## P10. Coach words, the provider's limit, and people with an old plan (2026-12-24)
- **Gender:** neutral Slovenian unless the runner writes about themselves in a masculine or feminine form
  (src/core/coach-words.js). A name proves nothing, and the sex in the health profile stays out: it is health data and
  never goes to the AI. After the reply, code turns the commonest gendered forms into neutral ones and removes emoji.
- **Symptoms:** the coach may not state a symptom, feeling or cause the runner did not write. This is a prompt rule, so it is
  likely, not certain.
- **Production has NOT got higher Groq limits.** The production secret has the same fingerprint as the project key:
  100 requests a day and 8000 tokens a minute per model. ai-proxy now logs what is left after every call.
- **At the limit:** ai-proxy answers in Slovenian (`provider_busy`: a minute; `provider_daily`: some hours) and no longer
  passes on Groq's own text, which names the organisation. Chat, plan texts, reactions and the weekly review stop there
  instead of using gpt-oss-20b, whose Slovenian and advice were rejected in P9. A plan is built anyway, with built-in texts.
  Notes from chats (`memory`) use gpt-oss-20b first, to leave the large model to the chat.
- **Old plans stay.** A plan from before this engine (no session has a `kind`) gets a card on Danes that offers a new one.
  Nothing is built or replaced until the runner goes through the questions and confirms; runs and chats always stay. The
  card hides after "Ostanem pri tem" and is not shown to someone who may not build a plan yet.
- **After the fourth review:** a 5 km test in the first lighter week from week four on in long plans without cycles;
  no hard Thursday beside a marathon-pace long run for three-day runners; race rehearsals with walk breaks
  for beginners who will walk in the race; the run two days before a race is never longer than usual.
- **Found on production after the merge:** the plan's AI call could fail with `json_validate_failed`, because the model's
  hidden reasoning shares the output budget. Plans now get 3500 tokens, broken JSON is retried with the same budget, and
  short calls (notes, review, daily line, reaction) ask for low reasoning effort, which also saves the minute's allowance.

## P11. Vzpon: the habit system (2026-12-24)
- **Computed, not stored.** Height, places, weeks and records come from runs and plan (core/climb.js). There is no number to
  change in the browser or the database. A runner can still log a run that never happened; a week's count is capped at the
  plan's sessions, so inventing kilometres gains nothing.
- **Old plans count.** A trigger keeps the past days of a replaced plan in `plan_weeks` (migration v13). Weeks of plans
  replaced before v13 are gone; there only the runs count.
- **The check-in answer is not stored.** "Boli" would be health data. The database learns only 'here' or 'rest'.
- **"Longest ever" respects sign-up.** Someone who told us they had run 8 km is not congratulated on their first 5.
- **Return bonus from eight days away**, so it covers exactly one missed week. Staying away on purpose earns less than resting.
- **Push without a library:** src in functions/_shared/webpush.js, checked against the RFC 8291 example. The server makes its own
  VAPID pair and only posts to the four browser push services.
- **Usage counting is on by default** with an off switch that also deletes. One row per runner, day and event. This is a
  legal choice (legitimate interest) for the lawyer who reviews the privacy text.
- **LEGAL_VERSION 2026-12-24:** everybody accepts the new text once.

## P12. The first weeks start from what the runner can do now (2026-12-24)
- **Found:** a beginner with a longest run of 4 km (6 months, 10 km a week) got 6 km of hills as the first workout. Two causes:
  the limit "no run more than 10% or 1 km over the longest" was applied to the long run only, and a hard session had its own
  minimum of 6 km that overrode it; and the wait before hard work ended at six months of running, whatever the runner could do.
- **One limit for every run.** Warm-up and cool-down included. Week one: nothing longer than their longest run (3 km at least).
- **Settled** (assess.js `easyWeeksFirst`): two years of running, or six months with 15 km a week and a 6 km run. Whoever says
  "I am just starting" needs a year. Until then four easy weeks, no all-out test. After a month without running and less than
  two years behind them: two easy weeks. With a date under eight weeks after that, the plan stays gentle to the end.
- **Third run instead of a longer one** when the longest run is under 6 km and two runs may not hold the week.
- **Experienced runners:** plans are identical to before (compared old and new engine over a grid of runners).
- **Stored plans are never changed.** core/plan-start.js finds the fault from today on; NewPlanOffer.jsx tells the runner and
  offers a corrected plan. If no new plan is allowed yet, it says when, and to run easy meanwhile.
- **Why nobody saw it:** no test runner and none of the reviewed plans combined six months, 10 km a week and a short longest run.
  tests/first-weeks.test.mjs now asks it of 4,500 runners, with rules written apart from the engine.
- **The test run itself was broken since 2026-12-23:** journey.test.mjs ended the process with its own verdict, so failures before
  it did not count and ten suites after it did not run. Fixed; run.mjs now fails if any suite ends the run early.

## P13. Phone app 1.0 (2026-12-25)
- **One app, the web's rules.** mobile/ imports src/core and only draws. What is open is decided by one pure function (lib/gate.js).
- **No purchases.** No price, package or hint in the app, whatever PAYMENTS_ENABLED says. Messages from the server lose their
  payment sentences (lib/neutral.js). The terms section "Preizkus in plačila" is not shown in the app; the full terms are on the web.
- **Open question before payments:** Apple 3.1.3(b) wants web subscriptions sold in the app too, and an account made in the app
  would have no trial. Written in mobile/STORE_CHECKLIST.md.
- **Permission before AI.** The phone asks before the first request to Groq (Apple 5.1.2(i)) and works without it. The answer is
  kept in the auth user's metadata. src/core/ai.js asks `aiAllowed`; on the web it is always yes, as before.
- **Reporting an answer** (changed the same day; first it was a prefilled e-mail): a form in the app writes to `answer_reports`
  (migration v14). Kept: the answer, where it stood, the reason, optional words, the time. Not kept: the question or the
  conversation. A runner can add and read only their own, at most 20 a day; nobody can change one. Gone after 13 months at most.
- **Reminders are local** and use the server's own rules file. Turning them on never touches web push.
- **Offline is for reading.** Screens keep their last copy for 14 days; nothing is written offline and sent later.
- **Nothing in phone backups:** Android backup is off, the session is in the secure store.
- **/izbris-racuna** is a public web page, because Google asks for a way to delete an account without the app.
- **Release check:** a store build stops while the support address or legal names are missing (mobile/scripts/check-release.mjs).
- **LEGAL_VERSION 2026-12-25:** reports are new personal data, so everybody accepts the text once more.

## P14. Second AI provider, one place for details, tests without phones (2026-12-26)
- **Claude Haiku 5.5 (`claude-haiku-5-5`) is the second provider.** Official price: $0.10 in, $0.50 out per million tokens. One
  secret, `AI_PROVIDER`, chooses; not set means Groq. A wrong name or a missing key stops the coach: it never falls back to
  the other company, because the runner agreed to one.
- **The provider's name is part of the consent.** ai-proxy says on GET who is in use; the texts name that company; every request
  names it too and is refused (409) when it is not the one in use. After a switch everybody accepts the new text once, on the web
  and in the app. Nobody has to accept anything while Groq stays.
- **Thinking is off** for Haiku, so the reply limits keep their meaning. **Its Slovenian is untested**: there is no key yet.
- **Daily cap, $1 for all runners together** (`AI_DAILY_BUDGET_USD`). The most a call can cost is set aside before it is made.
  Own table `ai_spend` (migration v15): ai_usage rows go with a deleted account, and the money would look unspent.
- **Cost estimate for 20 testers:** a chat message is 11,500 characters at the start and more with history, 5,000 to 8,000 tokens
  in and about 300 out, so about $0.001 with the memory note. At 3 to 10 messages a day each, with the daily lines, reviews and
  plans: **about $3 to $7 a month** before tax. The cap makes $31 the most a month can cost.
- **Operator details** are filled in once, src/core/operator.js. `VITE_SUPPORT_EMAIL` is gone. Store files hold {{tokens}};
  `npm run store:text` in mobile/ writes filled copies. The reviewer's phone number and demo password stay out of the repo.
- **iOS:** one simulator build on EAS (profile `simulator`) proves that the app compiles: Xcode 27.1, iOS 27.1 SDK, runs from
  iOS 16.4. Apple asks for the iOS 26 SDK or newer. No permission texts are needed: the app asks only for notifications.
- **Android emulator** lives in D:\User\android-emulator, outside the repo; deleting the folder removes all of it.
- **Expo Go:** `npm run go`. The App Store has had version 58 since 2026-12-14, which is the app's SDK.
