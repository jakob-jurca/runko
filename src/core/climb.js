/**
 * climb.js — "Vzpon": the runner's long-term progress, computed from what
 * really happened. Nothing here is stored: height, places, weeks and records
 * are worked out from the logged runs and the plan every time, so there is no
 * number in the browser or the database to change, and correcting or deleting
 * a run corrects everything.
 *
 * The one rule a runner has to know: every day by the plan lifts you 20 m,
 * whether the plan says run or rest.
 *
 *   - A session is worth the same however long or fast it was, and only as
 *     many runs count in a week as the plan has. More kilometres never pay.
 *   - A rest day counts when there was a run in the week before it.
 *   - A session given up because the body said no counts as a day by the plan.
 *   - The first run after more than a week away is worth double.
 *   - Height never falls because of a missed day or week.
 *
 * Weeks: a week is kept when at most one planned session is missing. Weeks
 * touched by a reported illness, injury or holiday are paused.
 *
 * Pure: no React, no network, no clock of its own (`today` comes in).
 */
import { addDaysISO, startOfWeekISO, todayISO } from './dates.js'

export const DAY_M = 20
export const RETURN_AFTER_DAYS = 8
const REST_REACH_DAYS = 7
/** Runs that count in a week nobody planned: enough for any sensible week. */
const FREE_WEEK_RUNS = 5

/** Real places by height above sea level (sources: docs/RETENTION.md). */
export const PLACES = [
  { m: 93, name: 'Nova Gorica', to: 'do Nove Gorice', at: 'v Novi Gorici' },
  { m: 241, name: 'Celje', to: 'do Celja', at: 'v Celju' },
  { m: 376, name: 'Ljubljanski grad', to: 'do Ljubljanskega gradu', at: 'na Ljubljanskem gradu' },
  { m: 475, name: 'Blejsko jezero', to: 'do Blejskega jezera', at: 'ob Blejskem jezeru' },
  { m: 669, name: 'Šmarna gora', to: 'do Šmarne gore', at: 'na Šmarni gori' },
  { m: 948, name: 'Lisca', to: 'do Lisce', at: 'na Lisci' },
  { m: 1220, name: 'Kum', to: 'do Kuma', at: 'na Kumu' },
  { m: 1562, name: 'Blegoš', to: 'do Blegoša', at: 'na Blegošu' },
  { m: 1796, name: 'Snežnik', to: 'do Snežnika', at: 'na Snežniku' },
  { m: 2062, name: 'Raduha', to: 'do Raduhe', at: 'na Raduhi' },
  { m: 2244, name: 'Krn', to: 'do Krna', at: 'na Krnu' },
  { m: 2558, name: 'Grintovec', to: 'do Grintovca', at: 'na Grintovcu' },
  { m: 2740, name: 'Škrlatica', to: 'do Škrlatice', at: 'na Škrlatici' },
  { m: 2864, name: 'Triglav', to: 'do Triglava', at: 'na Triglavu' },
  { m: 3798, name: 'Veliki Klek', to: 'do Velikega Kleka', at: 'na Velikem Kleku' },
  { m: 4478, name: 'Matterhorn', to: 'do Matterhorna', at: 'na Matterhornu' },
  { m: 5642, name: 'Elbrus', to: 'do Elbrusa', at: 'na Elbrusu' },
  { m: 5895, name: 'Kilimandžaro', to: 'do Kilimandžara', at: 'na Kilimandžaru' },
  { m: 6961, name: 'Aconcagua', to: 'do Aconcague', at: 'na Aconcagui' },
  { m: 8849, name: 'Mount Everest', to: 'do Mount Everesta', at: 'na Mount Everestu' },
]

export const weekOfDate = (iso) => startOfWeekISO(new Date(`${iso}T12:00:00`))
export const daysApart = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)

/** A logged row that is a run a person could have made, not after today. */
export function isRealRun(w, today) {
  const km = Number(w?.distance)
  const min = Number(w?.duration)
  if (!(km > 0) || km > 200 || !w.date || w.date > today) return false
  // Faster than any world record: a typo.
  return !(min > 0) || min / km >= 2.3
}

/** One run per day: the longest stands for the day. */
function runsByDate(workouts, today) {
  const map = new Map()
  for (const w of workouts) {
    if (!isRealRun(w, today)) continue
    const have = map.get(w.date)
    if (!have || Number(w.distance) > Number(have.distance)) map.set(w.date, w)
  }
  return map
}

/** What the plan said, by date: 'rest', or the planned session. */
function plannedByDate(plans, archive) {
  const map = new Map()
  // Weeks of replaced plans, kept by the database (table plan_weeks).
  for (const row of archive) {
    ;(row.days ?? []).forEach((d, i) => d && map.set(addDaysISO(row.week_start, i), { type: d.t, kind: d.k ?? null, km: Number(d.km) || 0 }))
  }
  if (plans.length) {
    const made = todayISO(new Date(plans[0].created_at ?? Date.now()))
    const monday = weekOfDate(made)
    for (const row of plans) {
      ;(row.plan_json?.days ?? []).forEach((d, i) => {
        const date = addDaysISO(monday, (row.week_number - plans[0].week_number) * 7 + i)
        // Days before the plan existed belong to whatever came before it.
        if (date >= made) map.set(date, { type: d.type, kind: d.kind ?? null, km: Number(d.trial_km ?? d.distance_km) || 0, title: d.title })
      })
    }
  }
  return map
}

/** What a screen holds once a break is undone: that break no longer pauses a week. */
export const withoutBreak = (extras, id) => ({ ...extras, breaks: extras.breaks.filter((b) => b.id !== id) })

const inBreak = (breaks, date) => breaks.some((b) => !b.undone_at && b.start_date <= date && b.rest_until >= date)

/**
 * @param {object} o
 * @param {Array} o.plans      training_plans rows of the current plan
 * @param {Array} o.workouts   every logged row
 * @param {Array} [o.archive]  plan_weeks rows (weeks of earlier plans)
 * @param {Array} [o.breaks]   training_breaks rows
 * @param {Array} [o.checkins] daily_checkins rows
 * @param {string} o.today     ISO date
 */
export function climb({ plans = [], workouts = [], archive = [], breaks = [], checkins = [], today }) {
  const runs = runsByDate(workouts, today)
  const planned = plannedByDate(plans, archive)
  const rested = new Set(checkins.filter((c) => c.kind === 'rest').map((c) => c.date))
  const made = plans.length ? todayISO(new Date(plans[0].created_at ?? Date.now())) : null

  const starts = [...runs.keys(), ...planned.keys()].filter((d) => d <= today)
  if (made && made <= today) starts.push(made)
  if (!starts.length) return empty(today)
  const first = starts.sort()[0]
  const firstPlanned = [...planned.keys()].sort()[0] ?? made

  const days = new Map() // date -> { kind: 'run'|'rest'|'care', m }
  const events = [{ date: first, m: DAY_M, kind: 'start' }]
  const weeks = []
  let lastRun = null

  for (let monday = weekOfDate(first); monday <= today; monday = addDaysISO(monday, 7)) {
    const dates = Array.from({ length: 7 }, (_, i) => addDaysISO(monday, i))
    const known = dates.filter((d) => planned.has(d))
    const cared = dates.filter((d) => rested.has(d) && !runs.has(d) && planned.has(d) && planned.get(d).type !== 'rest')
    const sessions = known.filter((d) => planned.get(d).type !== 'rest').length
    // Days no plan covers (before the first plan) have room of their own.
    const room = sessions + (known.length ? Math.min(FREE_WEEK_RUNS, 7 - known.length) : FREE_WEEK_RUNS)

    // Runs moved onto a rest day free the day they came from.
    const moved = dates.filter((d) => runs.has(d) && planned.get(d)?.type === 'rest').length
    const open = known.filter((d) => planned.get(d).type !== 'rest' && !runs.has(d) && !rested.has(d) && d < today)
    const swapped = new Set(open.slice(0, moved))

    let counted = 0
    for (const date of dates) {
      if (date > today) break
      const plan = planned.get(date)
      if (runs.has(date)) {
        const back = lastRun !== null && daysApart(lastRun, date) >= RETURN_AFTER_DAYS
        lastRun = date
        if (counted < room) {
          counted++
          const m = back ? DAY_M * 2 : DAY_M
          days.set(date, { kind: 'run', m, back })
          events.push({ date, m, kind: 'run', back })
        } else days.set(date, { kind: 'extra', m: 0 })
        continue
      }
      const since = lastRun ?? firstPlanned
      const fresh = since !== null && date >= since && daysApart(since, date) <= REST_REACH_DAYS
      if (!plan || !fresh) continue
      const kind = plan.type === 'rest' ? 'rest' : rested.has(date) ? 'care' : swapped.has(date) ? 'rest' : null
      // Today's rest is counted once the runner says so or the day is over.
      if (kind && (date < today || rested.has(date) || checkins.some((c) => c.date === date))) {
        days.set(date, { kind, m: DAY_M })
        events.push({ date, m: DAY_M, kind })
      }
    }

    const ran = dates.filter((d) => runs.has(d)).length
    const goal = Math.max(0, sessions - cared.length)
    const need = known.length ? (goal ? Math.max(1, goal - 1) : 0) : 1
    const current = dates[6] >= today
    const partial = known.length > 0 && known.length < 7
    const kept = need > 0 ? ran >= need : ran > 0 && known.length === 0
    const paused = dates.some((d) => inBreak(breaks, d))
    const state = kept ? 'kept' : paused ? 'paused' : current ? 'open' : partial || need === 0 ? 'neutral' : 'missed'
    weeks.push({ start: monday, planned: goal, done: Math.min(ran, Math.max(goal, need)), ran, need, state })
  }

  // --- height over time ---------------------------------------------------------
  let height = 0
  const places = []
  for (const e of events) {
    height += e.m
    while (places.length < PLACES.length && PLACES[places.length].m <= height) places.push({ ...PLACES[places.length], date: e.date })
  }
  const next = PLACES[places.length] ?? null
  const from = places[places.length - 1]?.m ?? 0

  // --- weeks in a row -----------------------------------------------------------
  let streak = 0
  for (let i = weeks.length - 1; i >= 0; i--) {
    if (weeks[i].state === 'kept') streak++
    else if (weeks[i].state === 'missed') break
  }
  let best = 0
  let row = 0
  for (const w of weeks) {
    if (w.state === 'kept') best = Math.max(best, ++row)
    else if (w.state === 'missed') row = 0
  }

  const list = [...runs.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
  return {
    height, places, next,
    place: places[places.length - 1] ?? null,
    toNext: next ? next.m - height : 0,
    /** Days by the plan until the next place. */
    daysToNext: next ? Math.ceil((next.m - height) / DAY_M) : 0,
    share: next ? (height - from) / (next.m - from) : 1,
    days, weeks, events,
    week: weeks[weeks.length - 1],
    streak, bestStreak: best, keptWeeks: weeks.filter((w) => w.state === 'kept').length,
    runs: list.length,
    km: Math.round(list.reduce((s, w) => s + Number(w.distance), 0)),
    firstDate: first,
    lastRun: list[list.length - 1]?.date ?? null,
    records: records(list, planned),
    planned,
    today,
  }
}

const empty = (today) => ({
  height: 0, places: [], next: PLACES[0], place: null, toNext: PLACES[0].m, daysToNext: Math.ceil(PLACES[0].m / DAY_M), share: 0,
  days: new Map(), weeks: [], events: [], week: null, streak: 0, bestStreak: 0, keptWeeks: 0, runs: 0, km: 0,
  firstDate: null, lastRun: null, records: [], planned: new Map(), today,
})

/** Height on the plan's last day if the runner keeps to it from now on. */
export function heightAtEnd(c, lastDate) {
  const left = Math.max(0, daysApart(c.today, lastDate))
  const height = c.height + left * DAY_M + (c.days.has(c.today) ? 0 : DAY_M)
  return { height, place: PLACES.filter((p) => p.m <= height).pop() ?? null }
}

// ---------- records ----------

const DISTANCES = [
  { id: '5', km: 5, max: 5.5 },
  { id: '10', km: 10, max: 10.8 },
  { id: '21', km: 21.05, max: 22 },
  { id: '42', km: 42.1, max: 43.5 },
]

/** Longer than the plan asked for: logged, but never celebrated as a record. */
export const overPlan = (run, plan) => Boolean(plan && plan.type !== 'rest' && plan.km > 0 && Number(run.distance) > Math.max(plan.km * 1.15, plan.km + 1))

/**
 * Personal bests. The longest run counts only when the plan asked for it (or
 * there was no plan); times count only from tests and races, so an easy run is
 * never a race against yesterday.
 */
export function records(list, planned) {
  const out = []
  let longest = null
  for (const w of list) {
    const plan = planned.get(w.date)
    if (plan?.type === 'rest' || overPlan(w, plan)) continue
    if (!longest || Number(w.distance) > Number(longest.distance)) longest = w
  }
  if (longest) out.push({ id: 'longest', value: Number(longest.distance), date: longest.date, runId: longest.id })
  for (const d of DISTANCES) {
    let top = null
    for (const w of list) {
      const plan = planned.get(w.date)
      const timed = plan ? ['time_trial', 'race'].includes(plan.type) : Number(w.effort) >= 4
      if (!timed || !(Number(w.duration) > 0) || Number(w.distance) < d.km * 0.98 || Number(w.distance) > d.max) continue
      if (!top || Number(w.duration) < Number(top.duration)) top = w
    }
    if (top) out.push({ id: d.id, value: Number(top.duration), date: top.date, runId: top.id })
  }
  return out
}

/**
 * Has the runner been away? Counts planned sessions missed since the last run.
 * @returns {null | {days: number, missed: number, since: string}}
 */
export function awayFor(c, breaks = []) {
  if (!c.lastRun) return null
  const days = daysApart(c.lastRun, c.today)
  if (days < 7 || inBreak(breaks, c.today)) return null
  let missed = 0
  for (let d = addDaysISO(c.lastRun, 1); d < c.today; d = addDaysISO(d, 1)) {
    if (c.planned.has(d) && c.planned.get(d).type !== 'rest' && !c.days.has(d) && !inBreak(breaks, d)) missed++
  }
  return missed >= 2 ? { days, missed, since: c.lastRun } : null
}
