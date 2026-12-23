/**
 * long-extension.js — the long run past three hours, for slow marathoners.
 *
 * Three hours stays the limit every plan is built with. A runner whose limit
 * falls well short of the race may go up to 3.5 hours, only like this:
 *   - with planned walk breaks from the first minutes,
 *   - at most twice in a plan and never in the last three weeks,
 *   - only after a three-hour run they say they finished without pain.
 * Nobody confirms: the plan stays at three hours and says what that means.
 *
 * The owner's judgement (DECISIONS.md P8), TO BE CONFIRMED by a human coach:
 * Galloway goes further with walk breaks, Daniels stops at 2.5 hours, and no
 * trial compares them. Pure code, no AI call.
 */
import { rebuildDay } from './adapt.js'
import { nextLongRun } from './rules.js'

export const EXTENSION = {
  baseMin: 180,
  maxMin: 210,
  maxPerPlan: 2,
  /** The last weeks before the race, race week included, that never hold one. */
  freeWeeks: 3,
  /** Three hours cut down to whole kilometres is 171 to 180 minutes. */
  provedMin: 170,
  /** Only where three hours hold less than this. */
  belowKm: 28,
}

const RUN_MIN = 5
const WALK_MIN = 1
const WALK_PACE = 11 // min/km

/** Whole kilometres in `minutes` with a minute of walking after every five of running. */
export function runWalkKm(easyPace, minutes = EXTENSION.maxMin) {
  const kmPerBlock = RUN_MIN / easyPace + WALK_MIN / WALK_PACE
  return Math.floor((minutes / (RUN_MIN + WALK_MIN)) * kmPerBlock)
}

const minutesFor = (km, easyPace) => Math.round((km / (RUN_MIN / easyPace + WALK_MIN / WALK_PACE)) * (RUN_MIN + WALK_MIN))
const easyOf = (week) => Number(week.paces?.easy?.min_per_km ?? week.paces?.easy)
const longOf = (week) => (week.days || []).find((d) => d.type === 'long')
const longest = (week) => Math.max(0, ...(week.days || []).filter((d) => !['rest', 'race'].includes(d.type)).map((d) => Number(d.distance_km) || 0))

/**
 * Mark the long runs that may later grow: the last two at the three-hour
 * limit, with at least one such run before them.
 */
export function markExtensions(weeks, { raceKm, hasRace, longMaxMinutes, longMaxKm, againstAdvice = false }) {
  if (!(raceKm > 30) || !hasRace || againstAdvice || longMaxMinutes !== EXTENSION.baseMin || longMaxKm >= EXTENSION.belowKm) return weeks
  const atLimit = weeks.filter((w) => !w.is_recovery && w.week_number <= weeks.length - EXTENSION.freeWeeks && Number(longOf(w)?.distance_km) >= longMaxKm)
  const chosen = new Set(atLimit.slice(1).slice(-EXTENSION.maxPerPlan).map((w) => w.week_number))
  return weeks.map((w) => (chosen.has(w.week_number)
    ? { ...w, days: w.days.map((d) => (d.type === 'long' ? { ...d, long_option: true } : d)) }
    : w))
}

const setDay = (row, build) => {
  const days = row.plan_json.days.map((d) => (d.type === 'long' && (d.long_option || d.extended) ? build(d) : d))
  return {
    week_number: row.week_number,
    plan_json: { ...row.plan_json, days, target_volume_km: Math.round(days.reduce((s, d) => s + (Number(d.distance_km) || 0), 0)) },
  }
}

/**
 * Is there something to ask the runner? Yes when a three-hour run has been
 * logged since the plan began and a marked long run is still ahead.
 *
 * @returns {{run: object, weeks: number[]}|null}
 */
export function extensionOffer({ plans = [], workouts = [], currentWeek, planStart, resting = false }) {
  if (resting || !plans.length || !planStart) return null
  const total = plans[plans.length - 1].week_number
  const weeks = plans
    .filter((p) => p.week_number > currentWeek && p.week_number <= total - EXTENSION.freeWeeks && p.plan_json?.days?.some((d) => d.long_option))
    .map((p) => p.week_number)
  if (!weeks.length) return null
  const run = workouts.find((w) => w.date >= planStart && Number(w.distance) > 0 && Number(w.duration) >= EXTENSION.provedMin)
  return run ? { run, weeks } : null
}

/**
 * The runner's answer. Without pain the marked runs ahead grow to at most 3.5
 * hours of run-walk, never more than 10% past the longest run of the last four
 * weeks. With pain the marks go and the plan stays as it is.
 *
 * @returns {Array<{week_number, plan_json}>} the weeks to save
 */
export function answerExtension(plans, { weeks, painFree, age = null }) {
  const done = plans.filter((p) => p.plan_json?.days?.some((d) => d.extended)).length
  const rows = plans.map((p) => ({ week_number: p.week_number, plan_json: p.plan_json }))
  const changed = []
  let left = EXTENSION.maxPerPlan - done
  for (const n of weeks) {
    const i = rows.findIndex((r) => r.week_number === n)
    if (i === -1) continue
    const row = rows[i]
    const easy = easyOf(row.plan_json)
    const recent = Math.max(...rows.slice(Math.max(0, i - 4), i).map((r) => longest(r.plan_json)))
    const km = Math.min(runWalkKm(easy), nextLongRun(recent))
    const next = setDay(row, (d) => {
      const { long_option: _asked, ...day } = d
      return painFree && left > 0 && km > d.distance_km ? extendedDay(day, km, row.plan_json.paces, age) : day
    })
    if (next.plan_json.days.some((d) => d.extended)) left--
    rows[i] = next
    changed.push(next)
  }
  return changed
}

/** A long run past three hours: run-walk from the start, and its own limit in minutes. */
export function extendedDay(day, km, paces, age = null) {
  const easy = Number(paces?.easy?.min_per_km ?? paces?.easy)
  const size = Math.min(km, runWalkKm(easy))
  const minutes = Math.min(EXTENSION.maxMin, minutesFor(size, easy))
  return {
    ...rebuildDay({ ...day, extended: undefined }, { kind: 'long_walk_max', km: size, step: 0, paces, age }),
    duration_min: minutes, duration_range: { min: Math.round(minutes * 0.94), max: EXTENSION.maxMin }, extended: true,
  }
}

/** After an injury, an illness or any longer break: back to three hours, and no more asking. */
export function withdrawExtension(week, age = null) {
  if (!week?.days?.some((d) => d.type === 'long' && (d.long_option || d.extended))) return null
  return setDay({ plan_json: week }, (d) => {
    const { long_option: _asked, extended, ...day } = d
    return extended ? rebuildDay(day, { kind: 'long_walk', km: Math.floor(EXTENSION.baseMin / easyOf(week)), step: 0, paces: week.paces, age }) : day
  }).plan_json
}
