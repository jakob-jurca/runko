# Runko 🏃🧡

**Your AI running coach.** Dark, athletic, Nike-Run-Club-inspired MVP built with
React + Tailwind, Supabase (auth + database) and Groq as the AI coach (Claude Haiku is ready as a second provider: `supabase/functions/ai-proxy/README.md`).

## Features

The app speaks Slovenian (all copy in `src/core/strings.js`). Runners must be 15 or older.

- **Auth** — email and password via Supabase. Signup records acceptance of the terms and the
  privacy policy (`src/core/legal.js`, drafts at `/pogoji` and `/zasebnost`).
- **Onboarding** — quick or thorough path, safety questions, then a plan. An under-15 age stops at
  the age step and nothing is stored.
- **Dashboard** — today's session, the week, the current phase, a weekly review (Pro, trial), goal
  progress and one coach line a day.
- **Plan overview** (`/plan`) — every week with phase, volume curve, paces and day details.
- **Coach chat** — one conversation with full runner context (no weight, see Privacy), coach memory
  extracted only from messages that likely hold a lasting fact, retry on a failed reply.
- **Plan engine** — structure from code (`src/core/planning`, `periodization.js`), words from one
  AI call per plan. Health data never reaches the plan call.
- **Logging** — distance, time, effort, notes, missed; the coach reacts and the plan adapts.
- **Injury or illness** — reported breaks reshape the plan in code (`health-break.js`).
- **Paid plans** — Start and Pro with Stripe, behind the `PAYMENTS_ENABLED` switch (off: a free
  no-card month, then a "coming soon" screen). Server-side entitlements in
  `supabase/functions/_shared/entitlements.js`.
- **Account** — data export (JSON) and account deletion (`delete-account` Edge Function).
- **Privacy** — every AI call goes through the `ai-proxy` Edge Function (auth, entitlement,
  per-kind input and output caps, hourly and daily limits). The coach gets age and reported injuries,
  never weight; safety answers and the health profile stay in the database.

## How the training plan is built

The plan used to be AI-invented, which is why it repeated weeks and ignored the
runner. Now the two concerns are separated:

The goal is a **distance in kilometres** — 5, 10, 15, 21.1, 30, 42.2 or any
other number. There is no race-type enum anywhere in the engine, so a 15 km
goal works exactly as well as a marathon. A date is optional, and so is a
target time.

**1. Code calculates the skeleton** (`src/core/periodization.js`)

- VDOT estimated from logged runs with Daniels' formulas, adjusted for
  perceived effort (training runs are not races), and the training paces
  derived from it — easy, marathon, threshold, interval, repetition, plus a
  goal pace for the target distance.
- If a target time is given, it is checked against that VDOT. A realistic or
  ambitious target is chased; one that is far out of reach is replaced by the
  best realistic outcome for the block, and the coach says so plainly in the
  plan intro without discouraging the runner.
- Long runs build toward the goal distance (capped at 32 km), and race day is
  scheduled on the event's actual weekday in the final week.
- Phases from the weeks remaining: base → build → sharpen → taper. General
  fitness rolls base/build cycles instead.
- Volume rises by at most 10% a week; every 4th week drops to ~70%; the final
  two weeks before a race taper to ~70% then ~50% of peak.
- Sessions distributed 80/20 polarized — roughly 80% of volume easy, 20% hard,
  where "hard" means the fast portion, not the whole session.
- Constraints are honoured structurally: no back-to-back running days,
  available weekdays, how many times a week you can run. What the runner
  states explicitly during plan creation beats anything inferred from chat.

**2. The AI writes the words** (`describePlanSkeleton` in `src/core/ai.js`)

It receives the finished skeleton and writes each session's title, description
and purpose, plus a note per week — in Slovenian, in Coach Runko's voice. It
never decides a distance, a pace or a day.

**3. The output is validated against the skeleton**

Any distance or pace the model tried to change is discarded in favour of the
calculated value, with a warning logged. If the AI fails entirely, built-in
descriptions are used: the plan is still fully personalized, only the wording
is generic.

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor** → run [`supabase/schema.sql`](supabase/schema.sql) for a new
   database. For an existing one apply the migrations you have not applied yet, in order
   (`migration_v3.sql` ... `migration_v11.sql`), with the SQL Editor or
   `npx supabase@latest db query --remote --yes -f supabase/migration_vN.sql`.
   Do not run `migration_v10_cutover.sql` until payments are switched on (PROGRESS.md).
3. (For fast local testing) **Authentication → Providers → Email**: disable
   "Confirm email" so signups get a session immediately.
4. Copy the **Project URL** and **anon key** from **Settings → API**.
5. **Authentication → URL Configuration → Redirect URLs**: add
   `https://<your-app>.vercel.app/reset-password` and
   `http://localhost:5173/reset-password`. Without them Supabase silently
   drops the `redirectTo` of password-reset emails and sends the link to the
   Site URL instead. The app copes (it detects the recovery link on any path),
   but the link should land on the reset screen directly.

### 2. Groq — server-side only

Create an API key at [console.groq.com/keys](https://console.groq.com/keys).

**This key never goes in `.env`.** Anything named `VITE_*` is inlined into the
browser bundle by Vite and is therefore public. The key is held as a Supabase
secret and used only by the `ai-proxy` Edge Function, which requires a signed-in
user and rate-limits per user:

```bash
# the CLI cannot be npm-installed globally; npx needs no install at all
npx supabase@latest login
npx supabase@latest link --project-ref <the subdomain of your VITE_SUPABASE_URL>
npx supabase@latest functions deploy ai-proxy
npx supabase@latest secrets set GROQ_API_KEY=gsk_...
```

Full details, the request/response contract and the error codes are in
[`supabase/functions/ai-proxy/README.md`](supabase/functions/ai-proxy/README.md).

### 3. Environment

```bash
cp .env.example .env
# fill in:
# VITE_SUPABASE_URL=...
# VITE_SUPABASE_ANON_KEY=...
# and nothing else — there is no AI key in the client.
```

### 4. Run

```bash
npm install
npm run dev
npm run lint
npm test        # plan maths, prompts, limits; RLS audit if .env is present; Edge Function handlers if deno is installed
npm run build   # refuses to emit a bundle containing a secret or the dev bypass
```

## Project structure

```
knowledge/                   # Markdown coaching knowledge, injected into prompts
├── README.md                # the file format and how loading works
├── methodology.md  vdot.md  workout-types.md
└── injuries.md  nutrition.md  faq.md  tone.md

src/
├── App.jsx                  # routes + auth guards
├── context/AuthContext.jsx  # Supabase session + profile
├── pages/                   # Auth, Onboarding, Dashboard, Plan, Chat, Log, Settings
├── components/              # NavBar, ProgressRing, WorkoutCard, Paywall, Spinner
└── core/                    # PLATFORM-AGNOSTIC LOGIC — no React, no DOM
    ├── README.md            # the rule, and what a React Native port must change
    ├── env.js               # the only bundler-config touchpoint
    ├── supabase.js          # client
    ├── db.js                # all table reads/writes
    ├── ai.js                # ALL AI calls, via ai-proxy   ← AI integration point
    ├── coach-prompt.js      # Coach Runko's persona + full runner context
    ├── memory.js            # durable facts the coach remembers
    ├── knowledge.js         # loads knowledge/*.md into prompts
    ├── periodization.js     # the training-plan maths (VDOT, phases, volume)
    ├── plan.js              # plan engine: skeleton → AI description → save
    ├── legal.js account.js  # terms, 15+, export, deletion
    └── subscription.js      # access as the server reports it, Stripe checkout and portal

tests/                       # zero-dependency, no API calls: `npm test`
```

`src/core` is deliberately free of React and DOM code so a future React Native
app can import it unchanged — see [`src/core/README.md`](src/core/README.md).

## Notes

- Progress, decisions and launch steps: [PROGRESS.md](PROGRESS.md) and [DECISIONS.md](DECISIONS.md).
- Edge Functions: `ai-proxy`, `entitlement`, `billing`, `stripe-webhook`, `trial-reminder`,
  `delete-account`. Deploy the ones a change touches together, then push the app.
- Allowed web origins for the functions: `APP_ORIGINS` secret (defaults in `_shared/cors.js`).
- The mobile app (`mobile/`) shares `src/core`; its catch-up list is `mobile/PROGRESS.md`.
