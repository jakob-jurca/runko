/**
 * plan-start.js — does a stored plan start harder than this runner can run?
 *
 * Plans built before 2026-12-24 could open with a run longer than the runner's
 * longest, or with hard sessions before they had settled into regular running
 * (DECISIONS.md P12). Such a plan is never changed on its own: the runner gets
 * a note and the offer of a new one (components/NewPlanOffer.jsx).
 *
 * Pure: no network, no React.
 */
import { easyWeeksFirst, experienceLevel } from './planning/assess.js'
import { addDaysISO, weekStartISO } from './dates.js'

const FIRST_WEEKS = 4
const HARD_TYPES = new Set(['tempo', 'interval', 'repetition', 'time_trial'])
const num = (v) => (Number(v) > 0 ? Number(v) : 0)

/**
 * The first session from today on that is too long or too early, or null.
 *
 * @param {object} o
 * @param {Array} o.plans      training_plans rows, by week_number
 * @param {Array} [o.workouts] logged runs: a longer run since then counts as known
 * @param {string} o.today     ISO date
 * @returns {{reason: 'long'|'hard', km: number, known: number, date: string}|null}
 */
export function startFault({ plans = [], workouts = [], today }) {
  const planning = plans[0]?.plan_json?.planning
  const a = planning?.assessment
  // Without the record of what the runner could do there is nothing to compare with.
  if (!a) return null
  const fitnessLevel = planning.inputs?.fitness_level ?? null
  const months = planning.inputs?.experience_months ?? a.experience_months ?? null
  const level = a.experience_level ??
    experienceLevel({ months, fitnessLevel, weeklyKm: a.weekly_km, longestKm: a.longest_km, neverRan: false, band: a.band }).level
  const easyWeeks = easyWeeksFirst({ level, months, fitnessLevel, weeklyKm: a.weekly_km, longestKm: a.longest_km, breakDays: a.break_days })
  const month = addDaysISO(today, -30)
  const logged = Math.max(0, ...workouts.filter((w) => w.date >= month && w.date <= today).map((w) => num(w.distance)))
  const stated = num(a.longest_km)

  const longs = []
  for (const [i, row] of plans.slice(0, FIRST_WEEKS).entries()) {
    const week = row.plan_json ?? {}
    const start = weekStartISO(plans, row.week_number)
    const before = Math.max(stated, logged, ...longs)
    const most = i === 0 ? Math.max(3, before) : Math.max(3, before * 1.1, before + 1)
    let longest = 0
    for (const [k, d] of (week.days ?? []).entries()) {
      if (!d || ['rest', 'race', 'walk'].includes(d.type) || d.kind === 'goal_day') continue
      const km = week.unit === 'time' || d.time_based ? 0 : num(d.distance_km)
      const date = addDaysISO(start, k)
      const tooLong = stated > 0 && km > most + 0.01
      if (!tooLong) longest = Math.max(longest, km)
      if (date < today) continue
      if (tooLong) return { reason: 'long', km, known: Math.max(stated, logged), date }
      if (i < easyWeeks && (HARD_TYPES.has(d.type) || num(d.hard_km) > 0)) return { reason: 'hard', km, known: Math.max(stated, logged), date }
    }
    longs.push(longest)
  }
  return null
}
