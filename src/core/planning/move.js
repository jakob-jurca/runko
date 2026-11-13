/**
 * move.js — move a session to another day of the same week (AUDIT F4).
 *
 * Pure code, no AI call. Missing a Tuesday used to mean "missed" and then an
 * AI adaptation; now the runner can put the session on a free day instead.
 *
 * Rules (the spacing the plan was built with, planning/days.js):
 *  - the session moves onto a REST day of the same week, today or later;
 *  - a session already logged and a race do not move (a missed session from
 *    earlier in the week may: that is the point);
 *  - a hard session (tempo, intervals, repetitions, long run, time trial)
 *    never lands next to another hard session;
 *  - if the week had no two run days in a row, the move may not create one
 *    (the runner, or the scenario, asked for spacing).
 */

export const HARD_TYPES = ['tempo', 'interval', 'repetition', 'long', 'time_trial', 'race']
const isRun = (d) => d && d.type !== 'rest'
const isHard = (d) => d && HARD_TYPES.includes(d.type)

/** Swap the content of two days, keeping each slot's weekday name. */
export function moveSession(days, from, to) {
  const out = days.map((d) => ({ ...d }))
  const { day: fromName, ...fromBody } = out[from]
  const { day: toName, ...toBody } = out[to]
  out[to] = { ...fromBody, day: toName, moved_from: fromName }
  out[from] = { ...toBody, day: fromName }
  return out
}

function noAdjacentRuns(days) {
  for (let i = 1; i < days.length; i++) if (isRun(days[i]) && isRun(days[i - 1])) return false
  return true
}

function hardSpaced(days) {
  for (let i = 1; i < days.length; i++) if (isHard(days[i]) && isHard(days[i - 1])) return false
  return true
}

/**
 * The days a session may move to.
 * @param {Array} days - the week's 7 days, Monday first
 * @param {number} from - index of the session
 * @param {{dates: string[], today: string, logged: Set<string>}} ctx
 * @returns {number[]} indices of allowed target days
 */
export function moveTargets(days, from, { dates, today, logged = new Set() }) {
  const source = days[from]
  if (!isRun(source) || source.type === 'race') return []
  if (logged.has(dates[from])) return []
  const spaced = noAdjacentRuns(days)
  const targets = []
  for (let to = 0; to < days.length; to++) {
    if (to === from || days[to].type !== 'rest' || dates[to] < today) continue
    const next = moveSession(days, from, to)
    if (!hardSpaced(next)) continue
    if (spaced && !noAdjacentRuns(next)) continue
    targets.push(to)
  }
  return targets
}
