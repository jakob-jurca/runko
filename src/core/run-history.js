/**
 * run-history.js — logged runs grouped by calendar week with totals (AUDIT F2).
 * Pure, no I/O. Weeks start on Monday (dates.js startOfWeekISO).
 */
import { startOfWeekISO } from './dates.js'

/** Minutes per km, or null for a missed session / missing numbers. */
export function paceOf(run) {
  const km = Number(run.distance)
  const min = Number(run.duration)
  return km > 0 && min > 0 ? min / km : null
}

/**
 * @param {Array<{date: string, distance: number, duration: number}>} runs - newest first
 * @returns {Array<{weekStart: string, runs: Array, km: number, minutes: number, count: number}>} newest week first
 */
export function groupByWeek(runs = []) {
  const weeks = new Map()
  for (const run of runs) {
    const key = startOfWeekISO(new Date(`${run.date}T12:00:00`))
    if (!weeks.has(key)) weeks.set(key, { weekStart: key, runs: [], km: 0, minutes: 0, count: 0 })
    const w = weeks.get(key)
    w.runs.push(run)
    if (Number(run.distance) > 0) {
      w.km += Number(run.distance)
      w.minutes += Number(run.duration) || 0
      w.count += 1
    }
  }
  return [...weeks.values()]
    .map((w) => ({ ...w, km: Math.round(w.km * 10) / 10, minutes: Math.round(w.minutes) }))
    .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))
}
