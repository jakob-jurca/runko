# Runko mobile: current status

## RESUME HERE
Version 1.0.0 is built, tested in code and looked at in a browser. **Nothing has run on a real phone yet.**
Android emulator, 2026-12-26 (Android 16, preview build of 12-25): installs, opens, sign-in and registration look right, the
keyboard does not cover the field. Nothing after sign-in was tried there: the build talks to production.
Next: the owner follows `OWNER_STEPS.md`; the first test build goes through `PHONE_TEST.md`; fix what that finds.

Blocked on the owner: support address, legal names and lawyer's review (`npm run check:release` lists what is missing),
store and Expo accounts, Supabase redirect addresses, final screenshots from a phone.

## What there is
- Expo SDK 58, one codebase. All rules come from `../src/core`; `metro.config.js` swaps two platform files.
- Which part is open: `lib/gate.js` (pure). `app/_layout.jsx` turns it into guards.
- Screens: Danes, Načrt, Vpiši, Trener, Nastavitve, onboarding, Moji teki, Vzpon, first day, health profile, legal texts,
  login, reset, and one `gate` screen for legal, AI consent, ended access and errors.
- Not in the app: landing page, /pregled, payments, web push.
- No payments: `lib/neutral.js` also cleans server messages. `tests/no-payments.test.mjs` scans the source.
- AI: nothing is sent before the runner allows it (`lib/consent.js`; `src/core/ai.js` asks `aiAllowed`).
- Reports of coach answers: `components/ReportAnswer.jsx`, `src/core/reports.js`, table `answer_reports` (migration v14).
- Offline: last copy of the screens (`lib/offline.js`), reading only.
- Reminders: local, same rules as the server (`lib/reminders.js`).
- Store material: `store/`.

## Checks
- `npm test` here; the root checks in `../CLAUDE.md`; `npx expo-doctor`; `npx expo export --platform android|ios`.
- Settings shows an old version number in a local export? That is Metro's cache: add `--clear`.
- Looking at screens without a real account: `tests/fake-backend.mjs` and `scripts/browser.mjs` (invented runner in `tests/fixtures/`).

## Known limits
- Nobody is told about a new report; the owner looks (`OWNER_STEPS.md`, "Pregled prijav").
- An account whose web subscription still renews cannot be deleted until it is cancelled on the website (server rule).
- With PAYMENTS_ENABLED on, an account made in the app has no access: add in-app purchases first.
