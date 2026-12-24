/**
 * moment.js — what to say right after a run. Code picks the one thing that
 * makes THIS run worth remembering, from the climb before and after it. The
 * order below is the priority; words live in strings.js (t.moment).
 *
 * More running than planned is never praised, and an easy day is praised for
 * being easy. Pure.
 */
import { overPlan } from './climb.js'

const RUN_COUNTS = [10, 25, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000]
const FIRST_KM = [42.1, 30, 21, 15, 10, 5]
const HARD = new Set(['tempo', 'interval', 'repetition'])

/**
 * @param {object} o
 * @param {object} o.before  climb() without the run
 * @param {object} o.after   climb() with it
 * @param {object} o.run     the saved workout
 * @param {number} [o.knownKm] longest run the runner told us about at sign-up
 * @returns {{kind: string, data: object, gained: number, facts: Array<{kind: string, data: object}>}}
 */
export function momentFor({ before, after, run, knownKm = 0 }) {
  const plan = after.planned.get(run.date) ?? null
  const day = after.days.get(run.date)
  const km = Number(run.distance)
  const found = []
  const add = (kind, data = {}) => found.push({ kind, data })
  const changed = (id) => {
    const a = before.records.find((r) => r.id === id)
    const b = after.records.find((r) => r.id === id)
    return b && b.runId === run.id && b.date === run.date ? { old: a?.value ?? null, value: b.value } : null
  }

  if (plan?.type === 'race' || plan?.kind === 'goal_day') add('finish', { km })
  if (after.runs === 1) add('firstRun')
  if (day?.back) add('back')
  const place = after.places[after.places.length - 1]
  if (after.places.length > before.places.length) add('place', { place })
  for (const id of ['42', '21', '10', '5']) {
    const r = changed(id)
    if (r?.old) add('time', { id, ...r })
  }
  const longest = changed('longest')
  // "Your longest" must be true for their whole running life, not only for Runko.
  const old = Math.max(longest?.old ?? 0, Number(knownKm) || 0)
  if (longest?.old && longest.value >= old + 0.5) {
    const first = FIRST_KM.find((n) => longest.value >= n && old < n)
    add(first ? 'firstKm' : 'longest', { km: first ?? longest.value, old })
  }
  const weekKept = after.week?.state === 'kept' && before.week?.state !== 'kept' && after.weeks.length === before.weeks.length
  if (weekKept) add(after.streak > 1 ? 'weeks' : 'week', { n: after.streak })
  if (RUN_COUNTS.includes(after.runs) && before.runs < after.runs) add('count', { n: after.runs })
  if (plan?.type === 'time_trial') add('test', { km })
  if (HARD.has(plan?.type)) add('hard')
  // One tap says "as planned"; a harder easy run is noted kindly, not praised.
  if (['easy', 'recovery', 'walk_run', 'walk'].includes(plan?.type)) add(Number(run.effort) >= 4 ? 'easyHard' : 'easy')
  if (plan?.type === 'long') add('long')
  add('plain', { n: after.runs })

  const quiet = overPlan(run, plan) || day?.kind === 'extra'
  const ranked = quiet ? found.filter((f) => !['longest', 'firstKm', 'easy', 'long'].includes(f.kind)) : found
  return {
    ...ranked[0],
    gained: Math.max(0, after.height - before.height),
    over: quiet,
    facts: ranked.slice(1).filter((f) => ['place', 'weeks', 'week', 'count', 'time', 'longest', 'firstKm'].includes(f.kind)).slice(0, 2),
  }
}
