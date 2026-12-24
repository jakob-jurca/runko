# Mobile app progress

(Committed log for mobile/. The repo-root PROGRESS.md carries uncommitted landing-page notes, so it is not staged from here.)

## Phase 1: setup — done
- Expo SDK 57, expo-router, JavaScript, NativeWind 4 (Tailwind 3 tokens copied from the web config), Geist via @expo-google-fonts/geist.
- Metro imports ../src/core directly; proved by app/index.jsx running strings, periodization, supabase and knowledge from core. Android and web bundles export, expo-doctor 21/21.
- Core changes (shared, web tested): `src/core/knowledge-files.js` holds the two import.meta.glob constants (was inline in knowledge.js); `env.js` exports `AUTH_OPTIONS`, spread into the supabase client. Mobile replaces env.js and knowledge-files.js through Metro.
- Supabase session: SecureStore for values <= 1800 chars, AsyncStorage fallback (platform/hybrid-storage.js).

## Phase 2: auth — done
- app/auth.jsx (login, signup, forgot), app/reset-password.jsx, context/AuthContext.jsx (recovery flag persisted in AsyncStorage, written before the session from the link is set; `Linking` reads runko:// and exp:// links; cold start and warm start).
- Guards: app/index.jsx and (tabs)/_layout.jsx redirect recovery -> /reset-password, no session -> /auth, no profile -> /onboarding.
- Supabase Redirect URLs to add: `runko://reset-password` and (Expo Go only) `exp://**`. See README.
- Tests: lib/auth-link.js, platform/hybrid-storage.js, platform adapter (`npm test`, 30 checks).
- Note: Bash tool mangles backslashes in heredocs; code with regexes was written with the Write tool.

## Phase 3: core screens — done (bundles for Android; not run on a device)
Order as asked, all reusing src/core: Dashboard (app/(tabs)/index.jsx: week, ring, phase, coach message or free-tier text, create plan, goal progress, end-of-block card, pull to refresh), WorkoutCard (2x2 figures, segment timeline, rest row, Podrobnosti, one-tap done, Prilagodi), Log (prefill, unplanned, time trial min+sec, date picker capped at today), Chat (inverted FlatList = opens at the bottom, load earlier, clear dialog, KeyboardAvoidingView), Plan overview, Onboarding (full flow incl. Tekma/Samo tečem, goals, block length, safety questions, gate/verdict/clarify), Settings, Zdravstveni profil (own screen, consent first, delete all), Paywall (UI only, "kmalu").
Notes: web's hardcoded English "Continue" buttons use t.common.continue; decimal commas from Slovenian keyboards are normalised (lib/parse.js); a saved run resets the Log tab; Geist Mono is not used (Geist with tabular numbers).

## Phase 4: mobile-only features — done
- Local reminders (lib/reminders.js pure + lib/notifications.js expo-notifications + Settings "Opomniki"): morning reminder with today's workout (type, distance, time range) at a chosen time (default 7:30), evening-before reminder (19:00) for long run / tempo / intervals / repetitions / time trial / race. Both OFF by default; the permission is asked only on opt-in. Rescheduled for the next 14 days on dashboard load and settings change. No server.
- Haptics on quick-log and on saving a run (expo-haptics). Pull to refresh on Dashboard (done in phase 3).
- Core change: `t.reminders` strings in src/core/strings.js (web suite 1902 checks pass).
- Expo Go note: on Android, Expo Go limits expo-notifications; use a development build to test reminders there.

## Phase 5: store readiness (configuration only) — done
- app.json: name Runko, `si.runko.app` (iOS bundle id, Android package), version 0.1.0, scheme `runko`, dark UI, dark splash (#0B0B0D), adaptive icon (foreground + monochrome + colour background), ITSAppUsesNonExemptEncryption false. Icons generated from public/runko.svg (placeholders).
- eas.json: development (dev client, internal), preview (internal APK), production (auto increment). expo-dev-client added.
- STORE_CHECKLIST.md: accounts, EAS login and env, privacy policy, privacy labels, screenshots, age rating, RevenueCat later, HealthKit/Health Connect requirements.
- FLAGGED: the app has no in-app **account deletion**, which Apple and Google require before release (needs an Edge Function). Written into the checklist; not built (out of scope, backend change).

## Phase 6: verification — done
- Mobile tests (`cd mobile && npm test`): 78 checks (auth links, session storage adapter, knowledge bundle vs Vite glob, env adapter names, Metro redirects, decimal parsing, onboarding seed, reminders).
- Web: `npm test` 1902 checks pass, `npm run build` succeeds (verify-bundle clean).
- Mobile bundles export for Android, iOS and web; expo-doctor 21/21.
- NOT verified (needs a real device or Supabase project): everything at runtime. Screens compile and the logic is tested, but none was run on a phone or in a browser (browser automation was off limits).

## To catch up (web changes of 2026-09-30, not yet in mobile/)
The web app got three fixes that live partly in shared src/core (already active on mobile where
mobile calls core) and partly in web screens (NOT yet on mobile). Nothing in mobile/ was edited;
`npm test` here still passes (78 checks). Manual test list: ../AUTH_CHECKLIST.md.

Already shared, no mobile work needed:
- Coach scope: `askCoach` answers plainly off-topic messages with a fixed Slovenian redirect and no
  AI call; `extractMemories` skips them; the persona has a SCOPE section; every AI call sends a
  `kind` and the ai-proxy caps reply length per kind (prose 1024 tokens).
- Plan engine: `safe_goal: 'override'` + `override_confirmed: true` builds an unsafe goal against
  advice; `proposal.override_allowed`, `explain.risk_texts`, `planning.against_advice`. Without
  those answers mobile behaves exactly as before.
- Strings: new keys only (t.auth.errors, t.auth.sessionEnded, t.settings.account, t.onboarding.override*,
  t.dashboard.againstAdvice, t.plan.againstAdvice, t.chat.offTopic…); `walkBase` intro wording fixed.

Auth screens (app/auth.jsx, app/reset-password.jsx, context/AuthContext.jsx, (tabs)/settings.jsx):
- Use `src/core/auth-flows.js` (signUp, logIn, requestPasswordReset, resendConfirmation,
  setNewPassword, changePassword, signOutHere) instead of calling supabase.auth directly. Today
  `app/auth.jsx` shows `err.message`, i.e. Supabase's English ("Invalid login credentials").
- Sign-up: recognise a duplicate address when email confirmation is on (empty `identities`), and
  lower-case + trim the address (`normalizeEmail`).
- Login: offer "Pošlji potrditveno sporočilo znova" on `email_not_confirmed`; offer the reset link
  on `invalid_credentials` / `user_exists` (by result code, not by matching English text).
- Log out: `supabase.auth.signOut()` defaults to EVERY device. Use `signOutHere` (scope local) and,
  when it reports `stuck` (offline), drop the stored session anyway.
- Startup: `AuthContext` clears the session on ANY `getUser()` error, so opening the app offline
  logs the runner out. Clear only when `isDeadSessionError(error)`.
- Profile: reload on user id change, not on every session object (TOKEN_REFRESHED / app resume
  replace the session and flash the spinner). Treat a failed profile read as an error screen with
  "Poskusi znova" (`t.auth.profileLoadFailed`), never as "no profile" → onboarding.
- Session ended without asking (SIGNED_OUT not triggered by the runner): show `t.auth.sessionEnded`
  on the login screen.
- Account switch: clear the onboarding draft when a different user id signs in (web: `runko_last_user`).
- Reset screen: show the new-password form only while `recovery` is true; an ordinary session goes
  to Settings. Show the account's email above the form.
- Settings: add "Račun → Spremeni geslo" (current + new + repeat) using `changePassword`, strings in
  `t.settings.account`. Email stays read-only (change email is not supported).
- Dashboard: the cached daily coach message key (`runko_motd_${todayISO()}` in (tabs)/index.jsx)
  must include the profile id, or the next account on the device sees the last one's message.
- Other screens: replace `setError(err.message)` with `friendlyError(err)` from `src/core/errors.js`.
- Optional: support `?token_hash=…&type=recovery` links (`parseAuthUrl`, `confirmEmailLink` behind
  a "Nadaljuj" button) if the reset email template is switched to them (AUTH_CHECKLIST.md §0).

Unsafe goals (app/onboarding.jsx):
- Verdict screen: show `preview.explain.risk_texts` + `t.planning.risk.body` under "Zakaj je
  tvegano" (`t.onboarding.verdictWhy`), the safer alternatives as today, then a third option
  "Vseeno naredi plan" when `preview.proposal.override_allowed`; it opens a screen with
  `t.onboarding.overrideBody`, one confirmation checkbox (`t.onboarding.overrideConfirm`) and the
  button, which builds with `{ safe_goal: OVERRIDE_GOAL, override_confirmed: true }`
  (`OVERRIDE_GOAL` from src/core/planning/feasibility.js). When not allowed, show
  `t.onboarding.overrideNotAllowed`.
- `prepare()` must drop `safe_goal` and `override_confirmed` from the answers before previewing
  (web does): a choice saved in the draft for an earlier goal must never carry over, least of all
  a risk confirmation.
- Dashboard ((tabs)/index.jsx): a small persistent note `t.dashboard.againstAdvice` while
  `plans[0].plan_json.planning.against_advice` is set and the plan has not ended.
- Plan tab: for `explain.against_advice` show `t.plan.againstAdvice` and the first safer option
  (`t.plan.saferOption`) instead of "Tvoj prvotni cilj / Načrt je zgrajen za".

## To catch up (web changes of 2026-10-03: paid plans, Start / Pro)
Nothing in mobile/ was edited. Until these land, mobile still reads the RETIRED rule (old no-card
trial on the profile row) through deprecated exports kept in src/core/subscription.js
(`hasPremium`, `isTrialActive`, `hasActiveSubscription`, `trialDaysLeft`, `startCheckout`, `PLANS`).
The server enforces the new rules either way, so mobile cannot over-spend; it can only show the
wrong screens.

- Access: load `fetchAccess()` (src/core/subscription.js) next to the profile in
  context/AuthContext.jsx, keyed on the user id, with "Poskusi znova" on failure (web: `access`,
  `accessError`, `refreshAccess`). Gate every screen with `canUseApp(access)`; tier `none` shows
  the paywall only. Replace every `hasPremium(profile)` / `isTrialActive(profile)` /
  `trialDaysLeft(profile)` with the access versions (`canUseApp`, `isTrial`, `trialDaysLeft(access)`).
- Payments: `startCheckout(tier, interval)` and `openPortal()` now return `{ ok, url }` (Stripe
  pages); open the URL with expo-web-browser. Mobile's paywall still calls `startCheckout()` with no
  arguments, which now answers "Neveljavna zahteva.". Checkout returns to the WEB app
  (`/?checkout=success`); for mobile, either add a `runko://` return URL to the billing function
  (APP_ORIGINS) or decide on in-app purchases first (store rules for digital subscriptions).
- Paywall: replace components/Paywall.jsx with the web one's content (src/components/Paywall.jsx:
  Start / Pro from src/core/pricing.js, yearly preselected, `t.billing.paywall`), shown for tier
  `none` before onboarding and on every tab. Remove the free tier: the static "Misel dneva" quote,
  `t.paywall.dashboardLocked` / `logLocked` / `planLocked` hints, the chat paywall. Old `t.paywall`
  strings can go once mobile no longer uses them.
- Limits: chat shows `t.billing.limits.chatLeft(chatLeft(access))` from 3 left and closes the input at
  0 (web src/pages/Chat.jsx); call `refreshAccess()` after each message. Plan builds go through the
  server now (core/plan.js already does it for mobile too); onboarding rebuild should show
  `planBuildNote(access)` instead of the questions when a build is not allowed, and catch
  `PlanLimitError`.
- "Poškodba / bolezen": a button + sheet on the home and plan tabs (web components/HealthBreak.jsx:
  kind, days, strong pain, doctor note) calling `reportHealthBreak` / `undoHealthBreak` from
  src/core/plan.js, and the active-break card from `getActiveBreak`. Pass `healthBreak` to `askCoach`
  in the chat tab, as web Chat.jsx does. Strings `t.healthBreak`.
- Weekly review: a card on the home tab like web components/WeeklyReview.jsx (`loadWeeklyReview` from
  src/core/plan.js with `previousLocalWeekKey()`; locked teaser when `!access.review`). Strings `t.review`.
- Payments switch: `access.paymentsEnabled`. While false, show `t.billing.comingSoon` instead of the
  paywall, hide Naročnina and every upgrade hint (web: Paywall.jsx ComingSoon, Settings.jsx, Chat.jsx,
  WeeklyReview.jsx). Trial wording: `trialCopy(access.paymentsEnabled)` from src/core/pricing.js.
- Settings: "Naročnina" section as on the web (src/pages/Settings.jsx `Subscription`, strings
  `t.billing`).

## Blocked / questions
- None blocking. Open item: in-app account deletion (see Phase 5) must be built before store submission.

## To catch up (audit implementation, web changes from 2026-11-12)
Nothing in mobile/ was edited. Shared core changes are listed with the mobile work they need.
- S1 (core only, no mobile work): periodization.js `deriveConstraints` no longer turns injury or
  health-worded memories into plan-call notes (`isPlanSafeMemory`).
- S5 (DB only): clients can no longer delete their `users` row (migration_v11). Mobile never does.
- S4: signup must show the "Imam 15 let ali več in sprejemam Pogoje uporabe ter Politiko zasebnosti"
  checkbox (t.legal.signupConsent*) and pass `metadata: legalAcceptance()` (core/legal.js) to
  `signUp`. Onboarding age step: `isUnderAge(age)` -> stop screen (t.legal.underAge*), clear the
  draft, save nothing. `saveProfile` / `updateProfile` now throw for age < 15. Legal texts:
  t.legal.privacyDoc / termsDoc (web routes /zasebnost, /pogoji).
- S2: settings need "Izvozi podatke" (core/account.js `exportMyData(user)`, share the JSON file
  with expo-sharing) and "Izbriši račun" (`deleteMyAccount(password)`, then sign out locally);
  the under-15 stop screen offers delete without a password. Strings: t.account.*.
- S3: weight is no longer in any AI context (core, nothing to do). Mobile must show LegalGate
  (core/legal.js `hasAcceptedLegal(session.user)` false -> accept screen, `supabase.auth.updateUser({ data:
  legalAcceptance() })`), the health-profile consent again when `healthConsentCurrent(row.consent_at)` is
  false (t.settings.health.consentUpdated), t.legal.aiNotice under the chat input and t.legal.injuryNotice
  in the injury dialog. New consent texts come from strings.js automatically.
- S10: MIN_PASSWORD_LENGTH is 8 in core/auth-flows.js; mobile/app/reset-password.jsx keeps its own
  MIN_LENGTH, change it to import MIN_PASSWORD_LENGTH.
- S6 / S7 (proxy only): input caps per kind; core/ai.js trims old chat turns (`fitMessagesToCap`).
- S8: db.js cleans text fields (validate.js); nothing to do in mobile.
- U4 (web screen): Dashboard load failure must show t.dashboard.loadFailed + retry, never the no-plan state.
- U6/F7 (core): extractMemories now skips messages without a likely fact (core/memory-signals.js). Nothing to do in mobile.
- U5 (web screen): Log confirms right after addWorkout; reaction/adaptation load into the done screen.
- F6: chat error bubble needs a retry (web: Chat.jsx retry/answer); core askCoach now merges consecutive runner turns (modelTurns) and drops error bubbles (mark them error: true). Strings t.chat.retry.
- U10 (web only): ErrorBoundary around routes; mobile should add one around the Stack (t.errors.renderFailed).
- U12: the payments-off 'coming soon' screen needs the end date (t.billing.comingSoon.endedOn), next steps (.next), export, delete and legal links.
- U15: rebuild flow first screen shows t.onboarding.rebuildReplaces(date of this Monday).
- P4 (core): createInitialPlan uses replacePlan; deletePlans removed from db.js.
- F3: Log screen must check for a run on the same date and ask once (t.log.duplicate*); rest-day rows show t.workout.offPlanRun.
- F8: cache the daily coach line per runner per day in persistent storage (AsyncStorage), not per session.
- P2 (core): ai.js imports ./knowledge dynamically; Metro supports import(), verify a chat on device.
- P3 (core): getPlans/getWorkouts cache 30 s and accept { fresh: true }; call clearReadCache() on sign-out in mobile AuthContext.
- P7 (core): unused params removed (describePlanSkeleton no longer takes memories; defaultWhy(day)); Plan screen load failure shows t.dashboard.loadFailed + retry.
- U2 (core): use weekdayShortSl / dayMonthShortSl / weekdayDateSl from core/dates.js for every date label in mobile screens.
- U3: Dashboard shows a 'Danes' card (t.dashboard.todayTitle) with today's session first.
- U8: onboarding name+age+weight on one screen, weight optional, 'Korak N od M' (t.onboarding.stepOf).
- U11: settings 'Račun in podatki' block; core/auth-flows.js signOutEverywhere(client); support e-mail from config.
- U13: chat input multi-line, max 1000 characters.
- V8: chat header should show t.chat.leftHeader(left) instead of the static t.chat.online.
- V11 (strings only): copy in strings.js has no em-dashes now; mobile picks it up automatically.
- F1/F2: core db.js updateWorkout(userId, id, fields) / deleteWorkout(userId, id) and core/run-history.js groupByWeek; mobile needs a run history screen with edit/delete (web: src/pages/History.jsx, strings t.history).
- F4 (core): planning/move.js moveTargets/moveSession and plan.js moveSessionInWeek; mobile needs the 'Prestavi na drug dan' choice on current-week cards (t.workout.move*).
- F5: settings profile needs inline edit of name, age, weight (updateProfile, under-15 refused).
- F9: a finished race plan shows RaceEndCard (t.goals.raceEnd) with recovery / new race / switch.

## To catch up (runko-10, 2026-12-23)
- Plan screen: phases speed, threshold, strength (SEASON_INTENT) and walk_base need a style; weeks carry `focus` and `block` {index, count, week, weeks, note}.
- Workout card: show `structure`, `how`, `why` and `cross_note` of a session.
- Log screen: after a test (`trial_km`) call plan.js applyTestResult and show t.log.repacedFaster / repacedSlower.
- Redesign (web, DECISIONS.md P5): new tokens, Archivo, ridge profiles. core/journey.js and core/session-shape.js are pure and can be reused; t.journey and t.today hold the words.
- Tab labels changed through shared strings: t.nav.home is now 'Danes', t.nav.log 'Vpiši'. Consider a Načrt tab in the same order as web.
- Log screen: t.log.missed now reads 'Trening je odpadel'; effort scale on web has no emojis (t.log.efforts.emoji is mobile only).
- Onboarding: one recent run is enough on web (t.onboarding.recentTitle / recentSubtitle / yesRecent); allow 1 day a week.
- Long run past three hours (DECISIONS.md P8): after a logged run of 170 min or more, ask t.longRunOffer and call plan.js answerLongRunOffer (web: components/LongRunOffer.jsx, wired in Dashboard.jsx). Until then a mobile runner simply stays at three hours. Days carry `long_option` / `extended`; new session kinds `long_walk` and `long_walk_max` get their words from session-text.js.
- Paces can come from the target time (vdot_source `target`): show them as an estimate, like the ones from level and age.
- Provider limit (DECISIONS.md P10): shared ai.js now throws t.errors.aiUsedUp for the day's limit; show `friendly` as before.
- Offer a new plan to people whose plan is from the old engine: core/journey.js isEarlierPlan, words t.onboarding.newEngine (web: components/NewPlanOffer.jsx).
- Tell people whose stored plan starts too hard: core/plan-start.js startFault, words t.onboarding.startFault (web: components/NewPlanOffer.jsx, DECISIONS.md P12).
- New session kind `time_rehearsal` (run and walk, words in session-text.js).

## To catch up (habit, 2026-12-24, branch runko-habit)
- Vzpon: core/climb.js and core/moment.js are pure and ready to use; build the card, the moment after a run and the /vzpon screen.
- Check-in (core/habit.js saveCheckin), welcome back (awayFor, savePastBreak), start screen after the first plan.
- Reminders here are local and stay so; add the runner's chosen time from runner_prefs and skip days with a logged run or a break.
- Usage counting: core/habit.js addUsage, with the same off switch in Settings (runner_prefs.usage_off).
- LEGAL_VERSION changed: the consent screen shows once.
