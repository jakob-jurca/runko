# Runko: standing rules

## Workflow (owner's decision, 2026-12-24, in force until the owner changes it)

Work directly on `main` and ship to production (https://runko-omega.vercel.app). No feature branches and no preview versions.
A push to `main` deploys the web app. Edge Functions and migrations are deployed separately, only the ones that changed.

Three safeguards, always:

1. **Before every push:** run the tests and the build (`npm test`, `npm run lint`, `npm run test:functions`, `npm run build`).
   If anything fails, don't push.
2. **Before any migration that touches existing data:** back up the affected data outside the repo and note the row counts.
   Compare them afterwards. Backups hold personal data: never commit or print them.
3. **After every deploy:** verify production (`node scripts/verify-production.mjs` walks the real flows with a throwaway account and
   deletes it; the owner starts it, because it creates an account and signs in on the live site). If it is broken, roll back at once: the previous commit for the web app
   (`git revert`, then push), the previous version of the function for an Edge Function. Then find the cause.

`APP_ORIGINS` (Supabase secret) holds production and the local addresses only: no preview addresses.
