/**
 * journey.js — the plan as a road: which stage the runner is on, what they
 * have done, what comes next. Read by the Today and Plan screens.
 *
 * Works for plans built before the season engine too: their weeks carry a
 * phase but no block. Pure: no network, no React.
 */
import { planBlocks } from './plan-words.js'
import { addDaysISO, weekStartISO } from './dates.js'

const kmOf = (d) => Number(d?.distance_km) || 0
const isRun = (d) => d && d.type !== 'rest'

/** Plan rows as weeks with their dates. */
export function planWeeks(plans = []) {
  return plans.map((row) => {
    const j = row.plan_json || {}
    const start = weekStartISO(plans, row.week_number)
    const days = (j.days || []).map((d, i) => ({ ...d, date: addDaysISO(start, i) }))
    const minutes = j.target_minutes ?? days.reduce((s, d) => s + (d.type === 'race' ? 0 : Number(d.duration_min) || 0), 0)
    const km = j.target_volume_km ?? days.reduce((s, d) => s + kmOf(d), 0)
    return {
      ...j, week_number: row.week_number, phase: j.phase || 'base', days, start,
      minutes: Math.round(minutes), km: Math.round(km * 10) / 10,
      // One scale for the whole route, minutes and kilometres alike.
      // The race itself is not training: race week shows as the easy week it is.
      load: j.unit === 'time' ? minutes / 8 : Math.max(0, km - days.reduce((s, d) => s + (d.type === 'race' ? kmOf(d) : 0), 0)),
    }
  })
}

/** The days worth looking forward to: tests, first-time distances and the finish. */
function milestonesOf(weeks) {
  const out = []
  for (const w of weeks) {
    for (const d of w.days) {
      if (d.type === 'race' || d.kind === 'goal_day') out.push({ kind: 'finish', km: d.trial_km ?? kmOf(d), date: d.date, week: w.week_number })
      else if (d.type === 'time_trial') out.push({ kind: 'test', km: d.trial_km ?? 5, date: d.date, week: w.week_number })
      else if (d.kind === 'milestone') out.push({ kind: 'first', km: kmOf(d), date: d.date, week: w.week_number })
    }
  }
  return out
}

/**
 * Two blocks of the same phase in a row are one stage to the runner: "Osnova"
 * followed by "Osnova" says nothing.
 */
function mergeSame(blocks) {
  const out = []
  for (const b of blocks) {
    const prev = out[out.length - 1]
    if (prev?.label !== b.label) out.push({ ...b })
    else Object.assign(prev, { to: b.to, weeks: prev.weeks + b.weeks, sessions: [...new Set([...prev.sessions, ...b.sessions])] })
  }
  return out
}

/**
 * @param {object} o
 * @param {Array}  o.plans     training_plans rows
 * @param {Array}  o.workouts  logged runs
 * @param {number} o.currentWeek
 * @param {string} o.today     ISO date
 * @returns {null | {weeks, stages, stage, milestones, next, finish, daysToFinish, doneRuns, doneKm, ended}}
 */
export function journey({ plans = [], workouts = [], currentWeek, today }) {
  if (!plans.length) return null
  const weeks = planWeeks(plans)
  const milestones = milestonesOf(weeks)
  const runs = workouts.filter((w) => Number(w.distance) > 0 && w.date >= weeks[0].start)
  const logged = new Set(runs.map((w) => w.date))
  const lastDay = addDaysISO(weeks[weeks.length - 1].start, 6)
  const ended = lastDay < today

  const stages = mergeSame(planBlocks(weeks)).map((b, index) => {
    const own = weeks.filter((w) => w.week_number >= b.from && w.week_number <= b.to)
    const planned = own.flatMap((w) => w.days).filter(isRun)
    const end = addDaysISO(own[own.length - 1].start, 6)
    return {
      ...b, index, start: own[0].start, end, list: own,
      state: end < today ? 'done' : own[0].start > today ? 'ahead' : 'now',
      planned: planned.length,
      done: planned.filter((d) => logged.has(d.date)).length,
      milestones: milestones.filter((m) => m.week >= b.from && m.week <= b.to),
    }
  })
  const stage = stages.find((s) => currentWeek >= s.from && currentWeek <= s.to) ?? stages[stages.length - 1]
  const finish = milestones.find((m) => m.kind === 'finish') ?? null
  return {
    weeks, stages, stage, milestones, finish, ended,
    next: milestones.find((m) => m.date >= today && !logged.has(m.date)) ?? null,
    daysToFinish: finish ? daysBetween(today, finish.date) : null,
    doneRuns: runs.length,
    doneKm: Math.round(runs.reduce((s, w) => s + Number(w.distance), 0)),
  }
}

export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)
}

/** Built before the workout library: none of its sessions has a kind. */
export const isEarlierPlan = (plans = []) =>
  plans.length > 0 && !plans.some((p) => (p.plan_json?.days ?? []).some((d) => d.kind))
