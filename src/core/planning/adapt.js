/**
 * adapt.js — change sessions of a plan that already exists. Pure code.
 *
 *  - easeWeek: the weekly adaptation. The AI only says, per day, "keep",
 *    "shorter", "easier" or "rest"; the session itself is rebuilt from the
 *    workout library, so an adapted week is still a coached week.
 *  - repaceWeeks: after a test or a race the remaining weeks get the paces
 *    the runner has just shown (docs/PLAN-QUALITY.md: tests between blocks).
 */
import { sessionDay, testDay, isKnownKind, HARD_KINDS } from '../sessions.js'
import { heartRateFor } from '../heart-rate.js'
import { extendedDay } from './long-extension.js'
import { restDay, vdotFromRace, pacesFromVdot, predictRaceTime, paceRange, racePaceFrom, formatPace, VDOT_MIN, VDOT_MAX } from '../periodization.js'

const kmOf = (d) => Number(d?.distance_km) || 0
const plain = (paces) => Object.fromEntries(Object.entries(paces || {}).map(([k, v]) => [k, v?.min_per_km ?? v]))
const FIXED = new Set(['race', 'time_trial', 'rest'])

/** True when the day can be rebuilt from the library. */
export const isLibraryDay = (day) => Boolean(day?.kind) && !day.time_based && !FIXED.has(day.type) && isKnownKind(day.kind)

/** The same day with another distance, kind, step or paces; its notes stay. */
export function rebuildDay(day, { kind = day.kind, km = kmOf(day), step = day.step ?? 0, paces, age = null, raceKm = day.race_km ?? null }) {
  const built = sessionDay({ day: day.day, kind, step, km, paces: plain(paces), age, raceKm })
  const { strength_note, cross_note, moved_from, health_break, optional_variety } = day
  // A shortened long run is no longer one that may grow past three hours.
  const long_option = day.long_option && km === kmOf(day) ? true : undefined
  const kept = Object.fromEntries(Object.entries({ strength_note, cross_note, moved_from, health_break, optional_variety, long_option }).filter(([, v]) => v !== undefined))
  return { ...built, ...kept }
}

/** What an easier version of a session is: the long run stays long, only calmer. */
const easierKind = (kind) => (kind.startsWith('long') || kind === 'milestone' ? 'long' : HARD_KINDS.has(kind) ? 'strides' : 'easy')

/**
 * @param {object} week - stored plan_json with library days
 * @param {Array<{day: string, change: string, distance_km?: number}>} proposed
 * @returns {{days: Array, changed: boolean}}
 */
export function easeWeek(week, proposed, { age = null } = {}) {
  const wanted = new Map((Array.isArray(proposed) ? proposed : []).map((p) => [p?.day, p]))
  const days = (week.days || []).map((d) => {
    const p = wanted.get(d.day)
    if (!p || !isLibraryDay(d)) return d
    if (p.change === 'rest') {
      // The long run is the week's one fixed point: it may shrink, never vanish.
      return d.type === 'long' ? rebuildDay(d, { kind: 'long', km: Math.max(3, Math.round(kmOf(d) * 0.6)), paces: week.paces, age }) : restDay(d.day)
    }
    const asked = Number(p.distance_km)
    const shorter = Math.round(Math.min(kmOf(d), Math.max(kmOf(d) * 0.5, asked > 0 ? asked : kmOf(d) * 0.75, 2)))
    if (p.change === 'easier') return rebuildDay(d, { kind: easierKind(d.kind), km: asked > 0 ? shorter : kmOf(d), step: 0, paces: week.paces, age })
    if (p.change === 'shorter' && shorter < kmOf(d)) return rebuildDay(d, { km: shorter, step: Math.max(0, (d.step ?? 0) - 1), paces: week.paces, age })
    return d
  })
  return { days, changed: days.some((d, i) => d !== week.days[i]) }
}

/** The runner's shape from a test or race; null when the result cannot be right. */
export function vdotFromResult(distanceKm, minutes) {
  const vdot = vdotFromRace(Number(distanceKm), Number(minutes))
  return Number.isFinite(vdot) && vdot >= VDOT_MIN && vdot <= VDOT_MAX ? Math.round(vdot * 10) / 10 : null
}

/** One test never moves the paces further than this: about 10 s/km at once. */
const MAX_STEP = 3

/**
 * New paces for the weeks still ahead, from a test result.
 *
 * @param {Array<{week_number: number, plan_json: object}>} rows
 * @param {{fromWeek: number, distanceKm: number, minutes: number, age?: number|null}} result
 * @returns {{changed: Array<{week_number, plan_json}>, vdot: number, before: number}|null}
 */
export function repaceWeeks(rows, { fromWeek, distanceKm, minutes, age = null }) {
  const measured = vdotFromResult(distanceKm, minutes)
  const first = rows.find((r) => r.week_number >= fromWeek)?.plan_json
  const before = Number(first?.vdot)
  if (!measured || !before) return null
  const vdot = Math.round(Math.min(before + MAX_STEP, Math.max(before - MAX_STEP, measured)) * 10) / 10
  if (Math.abs(vdot - before) < 0.5) return null

  const paces = pacesFromVdot(vdot)
  const goalKm = Number(first.target_distance_km) || null
  // A target time keeps its pace; without one the goal is what the runner can run now.
  const target = first.goal_assessment?.target_time_min
  const old = plain(first.paces)
  if (target && old.goal) paces.goal = old.goal
  else if (goalKm) paces.goal = predictRaceTime(vdot, goalKm, Number(first.target_volume_km) || null) / goalKm
  else if (old.goal) paces.goal = racePaceFrom(paces, 5) // the speed goal: 5 km pace
  const stored = Object.fromEntries(Object.entries(paces).map(([k, v]) => [k, { ...first.paces?.[k], min_per_km: Math.round(v * 100) / 100, label: formatPace(v) }]))

  const changed = rows
    .filter((r) => r.week_number >= fromWeek && (r.plan_json?.days || []).some((d) => isLibraryDay(d) || d.type === 'race'))
    .map((r) => ({
      week_number: r.week_number,
      plan_json: {
        ...r.plan_json, vdot, vdot_source: 'test', paces: stored,
        days: r.plan_json.days.map((d) => {
          if (d.type === 'race' && d.pace_key === 'goal') {
            const min = Math.round(kmOf(d) * paces.goal)
            return {
              ...d, duration_min: min, duration_range: { min: Math.round(min * 0.96), max: Math.round(min * 1.08) },
              pace: `${formatPace(paces.goal)}/km`, pace_range: paceRange(paces.goal, 'goal').label,
            }
          }
          if (d.kind === 'test') return testDay({ day: d.day, testKm: d.trial_km, totalKm: kmOf(d), paces, age })
          if (d.extended) return extendedDay(d, kmOf(d), paces, age)
          return isLibraryDay(d) && d.health_break !== 'return' ? rebuildDay(d, { paces, age, raceKm: d.race_km ?? goalKm }) : d
        }),
      },
    }))
  return changed.length ? { changed, vdot, before } : null
}

/** Heart rates for a stored day built before the runner's age was known. */
export function withHeartRates(day, { paces, age }) {
  if (!age || day.hr || day.type === 'rest') return day
  if (day.extended) return extendedDay(day, kmOf(day), paces, age)
  if (isLibraryDay(day)) return rebuildDay(day, { paces, age })
  return { ...day, hr: heartRateFor(age, { paceKey: day.pace_key, intensity: day.intensity }) }
}
