/**
 * optional-work.js — what helps beside the running, always marked optional.
 *
 *   strength   once or twice a week, never within 48 h before a hard session,
 *              gone from the last two weeks before a race (Blagrove 2018,
 *              Llanos-Lagos 2024: better running economy)
 *   cross      for runners on three days or fewer: easy cycling, swimming or
 *              brisk walking on a free day, or one more easy run. FIRST pairs
 *              its three runs with two such sessions
 *
 * Notes only: no distance, no load, nothing to log.
 */
import { DAYS } from '../periodization.js'
import { HARD_TYPES } from './intensity.js'
import { t } from '../strings.js'

const at = (d) => DAYS.indexOf(d.day)
const isHard = (d) => HARD_TYPES.has(d.type) || d.type === 'long' || d.type === 'time_trial' || d.type === 'race'

export function addOptionalWork(weeks, { level, age = null, runDays }) {
  const raceWeek = weeks.findIndex((w) => w.days.some((d) => d.type === 'race'))
  const O = t.planning.optional
  const beginner = level === 'none' || level === 'beginner'
  return weeks.map((week, wi) => {
    if (week.unit === 'time' || (raceWeek !== -1 && wi >= raceWeek - 1)) return week
    const hard = week.days.filter(isHard).map(at)
    const clear = (d) => !hard.some((h) => (h - at(d) + 7) % 7 === 1)
    const rests = week.days.filter((d) => d.type === 'rest')
    const strengthDays = [...rests, ...(beginner ? [] : week.days.filter((d) => d.type === 'easy'))].filter(clear)
      .slice(0, (age ?? 0) >= 40 || ['base', 'strength', 'consistency'].includes(week.phase) ? 2 : 1)
      .map((d) => d.day)
    const cross = runDays <= 3
      ? rests.filter((d) => !strengthDays.includes(d.day) && !hard.includes(at(d) - 1)).slice(0, runDays <= 2 ? 2 : 1).map((d) => d.day)
      : []
    if (!strengthDays.length && !cross.length) return week
    return {
      ...week,
      days: week.days.map((d) => {
        if (strengthDays.includes(d.day)) return { ...d, strength_note: O.strength({ beginner, balance: (age ?? 0) >= 65 }) }
        if (cross.includes(d.day)) return { ...d, cross_note: O.cross(runDays) }
        return d
      }),
    }
  })
}
