/**
 * intensity.js — how much hard running a week holds, and how far apart.
 *
 * Principles 1, 8 and 12 of docs/PLAN-QUALITY.md. season.js places the
 * sessions; the numbers it asks for live here:
 *
 *   quality days   none for a new runner; one on 2 or 3 days (the other key
 *                  run is the long one); two on 4 days or more for trained
 *                  runners in the blocks that build speed; FIRST's three key
 *                  runs for a trained marathoner on 3 days
 *   age            one quality day from 60 (three days of recovery), one
 *                  under 18 (AAP: variety and recovery before load)
 *   gap            48 h by default, 60 h at 50-59, 72 h from 60
 *   race week      the last quality session 4 (5-10 km) or 6 (longer) days out
 */

export const HARD_TYPES = new Set(['tempo', 'interval', 'repetition'])

/** Blocks that carry two different quality days; base and strength carry one or two by volume of days. */
const RACING = new Set(['build', 'sharpen', 'speed', 'threshold'])

/**
 * Quality days for a loading week.
 * @param {object} o
 * @param {string} o.level       experience_level
 * @param {string} o.phase
 * @param {number|null} [o.age]
 * @param {number} o.runDays     runs in THIS week
 * @param {boolean} [o.injuryFree] no running injury in the last 12 months
 * @param {boolean} [o.marathon]
 */
export function qualityCap({ level, phase, age = null, runDays = 4, injuryFree = false, marathon = false }) {
  const trained = ['intermediate', 'advanced', 'elite'].includes(level)
  const top = ['advanced', 'elite'].includes(level)
  const racing = RACING.has(phase)
  let n = 1
  if (runDays === 3 && racing && injuryFree && (top || (trained && marathon))) n = 2
  if (runDays === 4 && racing && trained) n = 2
  if (runDays >= 5 && (trained || (racing && level === 'novice'))) n = 2
  // Holding form takes intensity, not much of it (Hickson 1985): one day, two from six runs.
  if (phase === 'maintain') n = runDays >= 6 && trained ? 2 : 1
  if (age !== null && (age >= 60 || age < 18)) n = 1
  return n
}

/** The minimum whole days between two hard sessions (b05 r3-4). */
export function hardGapDays(hours = 48) {
  return Math.max(1, Math.ceil(hours / 24))
}

/** Days before the race by which the last quality session must be done (b05 r29). */
export function lastQualityDaysBeforeRace(distanceKm) {
  return distanceKm > 10 ? 6 : 4
}

/** b06 r25-29: the clocks after a race (days), longer from 50. */
export function postRaceClocks(raceKm, age = null) {
  const older = age !== null && age >= 50 ? 1.25 : 1
  return {
    no_intensity_days: Math.ceil(Math.ceil(raceKm / 3) * older),
    load_back_days: Math.ceil(Math.ceil(raceKm / 1.609) * older),
    no_running_days: raceKm >= 40 ? 2 : 0,
    week_fractions: raceKm >= 40 ? [0.3, 0.5, 0.7, 0.85] : null,
  }
}
