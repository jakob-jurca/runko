/**
 * plan-words.js — the words of a plan.
 *
 * Every session's text comes from the workout library (session-text.js): it is
 * the same expert explanation every time, and it always matches the session.
 * The one AI call per plan writes what only it can: an intro for this runner
 * and a short note for each block of the season (core/ai.js). Without the AI
 * the built-in texts below make the plan complete.
 *
 * Pure: no network, no React.
 */
import { t } from './strings.js'
import { BLOCK_TEXT, WEEK_LINES } from './session-text.js'
import { withoutBodyTargets, isBodyGoal } from './planning/goals.js'

const runsOf = (week) => (week?.days || []).filter((d) => d.type !== 'rest')
const kmOf = (d) => Number(d?.distance_km) || 0

/**
 * The season as its blocks, in order.
 *
 * @param {Array} weeks - plan weeks: {week_number, phase, block?, is_recovery, days, ...}
 * @returns {Array<{index, phase, label, from, to, weeks, longest_km, peak_km, tests: Array, sessions: string[]}>}
 */
export function planBlocks(weeks = []) {
  const blocks = []
  let last = null
  for (const w of weeks) {
    const key = w.block ? `${w.phase}:${w.block.index}` : w.phase
    if (!last || last.key !== key) {
      last = {
        key, index: blocks.length, phase: w.phase, label: t.plan.phases[w.phase] || t.plan.phases.base,
        from: w.week_number, to: w.week_number, weeks: 0, longest_km: 0, peak_km: 0, peak_min: 0, tests: [], titles: new Map(),
      }
      blocks.push(last)
    }
    last.to = w.week_number
    last.weeks++
    last.note ??= w.block?.note
    last.peak_km = Math.max(last.peak_km, w.unit === 'time' ? 0 : Number(w.target_volume_km) || 0)
    last.peak_min = Math.max(last.peak_min, w.unit === 'time' ? Number(w.target_minutes) || 0 : 0)
    for (const d of runsOf(w)) {
      if (d.type === 'race') { last.race_km = kmOf(d); continue }
      if (d.type === 'time_trial') last.tests.push({ week: w.week_number, km: d.trial_km ?? 5 })
      else {
        last.longest_km = Math.max(last.longest_km, kmOf(d))
        if (d.kind && (d.hard_km > 0 || !['easy', 'recovery', 'long', 'medium'].includes(d.kind))) last.titles.set(d.kind, d.title)
      }
    }
  }
  return blocks.map(({ key: _key, titles, note, ...b }) => ({ ...b, note: note || BLOCK_TEXT[b.phase] || BLOCK_TEXT.base, sessions: [...titles.values()] }))
}

/** One plain line about what this week asks for. */
export function weekFocus(week) {
  const runs = runsOf(week)
  const race = runs.find((d) => d.type === 'race')
  if (race) return WEEK_LINES.race
  const trial = runs.find((d) => d.type === 'time_trial')
  if (trial) return trial.kind === 'goal_day' ? WEEK_LINES.goalDay : WEEK_LINES.test(trial.trial_km ?? 5)
  if (week.phase === 'taper') return WEEK_LINES.taper
  if (week.is_recovery) return WEEK_LINES.recovery
  if (week.unit === 'time') return WEEK_LINES.minutes(week.target_minutes)
  const milestone = runs.find((d) => d.kind === 'milestone')
  if (milestone) return WEEK_LINES.milestone(kmOf(milestone))
  const long = runs.find((d) => d.type === 'long')
  const key = runs.find((d) => d.type !== 'long' && d.hard_km > 0) ?? runs.find((d) => d.variant === 'strides')
  if (key && long) return WEEK_LINES.pair(key.title, kmOf(long), long.hard_km > 0)
  if (long) return WEEK_LINES.long(kmOf(long))
  return WEEK_LINES.easy
}

export function cleanText(s, max = 300) {
  if (typeof s !== 'string') return ''
  // Strip any markdown the model reached for; these render as plain text.
  const text = s.replace(/[*_`#]/g, '').replace(/\s*[—–]\s+/g, ', ').replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  // Never stop in the middle of a sentence.
  const cut = text.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  return end > max * 0.4 ? cut.slice(0, end + 1) : ''
}

/** Race day of a plan built against advice: the app's own words, never the model's. */
const AGAINST_ADVICE_RACE = {
  how: 'Od prvega kilometra izmenjuj tek in hojo, na primer 4 minute teka in 1 minuto hoje, in ostani v pogovornem tempu. ' +
    'Na čas se ne oziraj. Če se pojavi bolečina, ki se stopnjuje, odstopi.',
  why: 'Priprava je bila krajša, kot bi bilo varno za tek v celoti. Izmenjava teka in hoje ter zadržan tempo sta način, da prideš do cilja brez poškodbe.',
}
const WALK_BREAKS_RACE = {
  how: 'Začni počasneje, kot se ti zdi potrebno, in hodi, kadar zmanjka sape. Hoja je del načrta, ne poraz.',
}

/**
 * The calculated plan with its words. Only text is taken from the AI: a
 * number, a day or a session it returns has nowhere to go.
 *
 * @param {object} skeleton
 * @param {object} [ai] - { intro?, blocks?: [{block, note}] }
 * @returns {{weeks: Array, intro: string}}
 */
export function mergeDescriptions(skeleton, ai = {}) {
  // A body-composition goal never reads a weight or a calorie, whatever the model wrote.
  const clean = isBodyGoal(skeleton.goal_plan)
    ? (text, max) => withoutBodyTargets(cleanText(text, max))
    : cleanText
  const written = new Map((Array.isArray(ai?.blocks) ? ai.blocks : []).map((b) => [Number(b?.block), b?.note]))
  const blocks = planBlocks(skeleton.weeks)
  const weeks = skeleton.weeks.map((week) => {
    const block = blocks.find((b) => week.week_number >= b.from && week.week_number <= b.to)
    return {
      ...week,
      focus: weekFocus(week),
      block: {
        ...week.block, index: block.index, count: blocks.length, week: week.week_number - block.from + 1, weeks: block.weeks,
        note: clean(written.get(block.index + 1), 260) || block.note,
      },
      days: week.days.map((day) => {
        if (day.type !== 'race') return day
        if (day.against_advice) return { ...day, ...AGAINST_ADVICE_RACE }
        return day.walk_breaks ? { ...day, ...WALK_BREAKS_RACE } : day
      }),
    }
  })
  return { weeks, intro: clean(ai?.intro, 700) || skeleton.explain?.intro || '' }
}
