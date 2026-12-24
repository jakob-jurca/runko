/**
 * The first four weeks, for every kind of runner.
 *
 * On 2026-12-24 a beginner whose longest run was 4 km got 6 km of hills as the
 * first workout. The rule against it existed, but was only checked for the
 * named personas, and none of them was that runner. This suite asks the same
 * questions of thousands of runners: every level, longest run, week, number of
 * days, goal and break. The rules are written out here, not imported from the
 * engine, so the engine is never checked against itself. Never loosen them to
 * pass.
 *
 * Every distance is the whole session: warm-up, main part and cool-down.
 */
import { runPlanningPipeline } from '../src/core/planning/index.js'
import { TODAY, sundayIn } from './personas/personas.mjs'
import { startFault } from '../src/core/plan-start.js'
import { t } from '../src/core/strings.js'
import { check, summary } from './harness.mjs'

console.log('\n=== THE FIRST FOUR WEEKS ===')

const HARD = new Set(['fartlek', 'hills', 'cruise', 'vo2', 'tempo', 'reps', 'race_pace', 'progression', 'sharpen', 'test'])
const isHard = (d) => HARD.has(d.kind) || ['tempo', 'interval', 'repetition', 'time_trial'].includes(d.type) || (d.hard_km ?? 0) > 0
const runsOf = (w) => w.days.filter((d) => !['rest', 'race', 'walk'].includes(d.type) && d.kind !== 'goal_day')

/** Has this runner settled into regular running? Said by what they told us, in plain numbers. */
const settled = (p) => {
  if (p.experience_months < 6) return false
  if (p.weekly_volume_km >= 25 && p.longest_run_km >= 10) return true
  const enough = p.weekly_volume_km >= 15 && p.longest_run_km >= 6
  return p.fitness_level === 'beginner' ? enough && p.experience_months >= 12 : enough || p.experience_months >= 24
}

const GOALS = [
  {}, ...[5, 10, 21.1, 42.2].map((km) => ({ target_distance_km: km })),
  ...[[5, 4], [5, 8], [10, 6], [10, 12], [21.1, 12], [42.2, 20]].map(([km, weeks]) => ({ target_distance_km: km, event_date: sundayIn(weeks) })),
  ...['kondicija', 'hitrost', 'zdravje', 'navada', 'glava', 'teza', 'baza'].map((main) => ({ goal_plan: { main, secondary: null, blockWeeks: 8, level: 1 } })),
  { goal_plan: { main: 'kondicija', secondary: 'hitrost', blockWeeks: 4, level: 3 } },
]
const DAYS_A_WEEK = [1, 2, 3, 4, 5, 6]

const faults = {}
const fault = (rule, runner, detail) => (faults[rule] ??= []).push(`${runner}: ${detail}`)
const seen = { plans: 0, km: 0, minutes: 0, unsettled: 0, experienced: 0, kinds: new Set() }

function plan(profile) {
  const run = (answers) => runPlanningPipeline({ profile, answers, today: TODAY })
  const first = run({})
  if (first.status !== 'needs_answers') return first
  return run(Object.fromEntries(first.questions.map((q) => [q.id, { returning: 'no', intent: 'build' }[q.id] ?? q.options?.[0]?.value])))
}

function inspect(profile, goal) {
  const r = plan({ pregnancy_status: 'none', pain_at_rest: false, injury_last_12m: false, weight: 70, ...profile, ...goal })
  const id = `${profile.fitness_level}, ${profile.experience_months} mo, ${profile.weekly_volume_km} km/wk, longest ${profile.longest_run_km}, ${profile.days_per_week} d, ${profile.age} y, break ${profile.break_days}, ${JSON.stringify(goal)}`
  if (r.status !== 'ready') return fault('gives a plan', id, r.status)
  seen.plans++
  const longest = profile.longest_run_km
  const regular = settled(profile)
  if (!regular) seen.unsettled++
  const before = []
  const weeks = r.weeks.slice(0, 4)
  weeks.forEach((w, i) => {
    const runs = runsOf(w)
    for (const d of runs) seen.kinds.add(d.kind ?? d.type)
    if ((w.unit ?? r.unit) === 'time') {
      seen.minutes++
      // Minutes: never longer on the feet than their longest run took, or half an hour of learning steps.
      const pace = r.planning.assessment.easy_pace_min_per_km
      const most = Math.max(45, longest * 1.1 * Math.max(pace, 7.5) + 10)
      for (const d of runs) if (d.duration_min > most) fault('no session longer than they can do', id, `week ${i + 1}: ${d.duration_min} min`)
      before.push(0)
    } else {
      seen.km++
      const known = Math.max(longest, ...before)
      // Week 1: nothing longer than their longest run (a run under 3 km is not planned).
      // After it: 10%, or the smallest whole step of 1 km.
      const most = i === 0 ? Math.max(3, longest) : Math.max(3, known * 1.1, known + 1)
      for (const d of runs) if (d.distance_km > most + 0.01) fault('no session longer than they can do', id, `week ${i + 1}: ${d.kind} ${d.distance_km} km, knows ${known}`)
      before.push(Math.max(0, ...runs.map((d) => d.distance_km)))
    }
    const hard = runs.filter(isHard)
    if (hard.length && !regular) fault('nothing hard before they have settled', id, `week ${i + 1}: ${hard.map((d) => `${d.kind} ${d.distance_km} km`)}`)
    if (hard.length && profile.break_days >= 28 && profile.experience_months < 24 && i < 2) fault('two easy weeks after a month off', id, `week ${i + 1}: ${hard.map((d) => d.kind)}`)
    if (profile.longest_run_km < 10) {
      if (hard.length > 1 && i < 2 && profile.experience_months < 24) fault('one hard session a week to begin with', id, `week ${i + 1}: ${hard.map((d) => d.kind)}`)
      for (const d of hard.filter((x) => x.kind !== 'test')) if (d.hard_km > d.distance_km * 0.62 + 0.1) fault('a hard session keeps its warm-up and cool-down', id, `week ${i + 1}: ${d.kind} ${d.hard_km} of ${d.distance_km} km`)
    }
    // Parts add up to the session: nothing is hidden outside the distance.
    for (const d of runs) {
      const parts = (d.segments ?? []).reduce((s, x) => s + (x.distance_km || 0), 0)
      if (!d.time_based && parts > d.distance_km + 0.35) fault('warm-up and cool-down are inside the distance', id, `week ${i + 1}: ${d.kind} parts ${parts.toFixed(1)} of ${d.distance_km} km`)
    }
  })
  // The other side: whoever is experienced does not wait.
  const strong = ['intermediate', 'advanced'].includes(profile.fitness_level) && profile.experience_months >= 36 && longest >= 12 && profile.weekly_volume_km >= 30
  if (strong && profile.break_days === 0 && profile.days_per_week >= 3 && goal.event_date && goal.target_distance_km <= 10) {
    seen.experienced++
    if (!weeks.slice(0, 2).some((w) => runsOf(w).some(isHard))) fault('experienced runners start with real work', id, 'nothing hard in two weeks')
  }
}

let n = 0
for (const fitness_level of ['beginner', 'intermediate', 'advanced'])
  for (const experience_months of [2, 5, 6, 9, 12, 24, 60])
    for (const longest_run_km of [2, 3, 3.5, 4, 5, 6, 7, 9, 12, 20])
      for (const perWeek of [1.3, 2.2, 3.5]) {
        const weekly_volume_km = Math.round(longest_run_km * perWeek)
        // Each runner meets six goals, a number of days, an age and a break; over the grid every pairing comes up.
        for (let k = 0; k < 6; k++, n++) {
          const goal = GOALS[(n * 7 + k) % GOALS.length]
          const break_days = n % 5 === 0 ? 28 : n % 11 === 0 ? 5 : 0
          inspect({ fitness_level, experience_months, longest_run_km, weekly_volume_km, days_per_week: DAYS_A_WEEK[n % 6], age: [30, 30, 17, 44, 56, 67][(n >> 2) % 6], break_days }, goal)
        }
      }

// Never ran, or hardly: these plans start in minutes.
for (const [experience_months, weekly_volume_km, longest_run_km] of [[0, 0, 0], [1, 2, 1], [3, 2, 2], [8, 2, 2], [36, 2, 2]])
  for (const goal of GOALS) for (const days_per_week of [2, 3, 5])
    inspect({ fitness_level: 'beginner', experience_months, weekly_volume_km, longest_run_km, days_per_week, age: 35, break_days: 0 }, goal)

// Experienced runners: the same questions, and they must not be held back.
for (const fitness_level of ['intermediate', 'advanced']) for (const [weekly_volume_km, longest_run_km] of [[30, 12], [45, 16], [70, 22]])
  for (const goal of GOALS) for (const days_per_week of [3, 4, 6])
    inspect({ fitness_level, experience_months: 60, weekly_volume_km, longest_run_km, days_per_week, age: 38, break_days: 0 }, goal)

// The runner it was found on, exactly, with every goal and number of days.
for (const days_per_week of DAYS_A_WEEK) for (const goal of GOALS)
  inspect({ fitness_level: 'beginner', experience_months: 6, longest_run_km: 4, weekly_volume_km: 10, days_per_week, age: 30, break_days: 0 }, goal)

check(`the grid is wide enough (${seen.plans} plans, ${seen.km} weeks in km, ${seen.minutes} in minutes, ${seen.unsettled} new runners, ${seen.experienced} experienced, ${seen.kinds.size} kinds of session)`,
  seen.plans > 3500 && seen.km > 5000 && seen.minutes > 300 && seen.unsettled > 1000 && seen.experienced > 20 && seen.kinds.size >= 18)
for (const rule of ['gives a plan', 'no session longer than they can do', 'nothing hard before they have settled', 'two easy weeks after a month off', 'one hard session a week to begin with', 'a hard session keeps its warm-up and cool-down', 'warm-up and cool-down are inside the distance', 'experienced runners start with real work']) {
  const list = faults[rule] ?? []
  check(`${rule} (${list.length} faults)`, list.length === 0)
  for (const f of list.slice(0, 6)) console.log(`       ${f}`)
}

// --- the runner it was found on ------------------------------------------------
console.log('\nThe runner it was found on (longest 4 km, 10 km a week, three days):')
{
  const { weeks } = plan({ fitness_level: 'beginner', experience_months: 6, longest_run_km: 4, weekly_volume_km: 10, days_per_week: 3, target_distance_km: 5, pregnancy_status: 'none', pain_at_rest: false, injury_last_12m: false, break_days: 0, age: 30, weight: 70 })
  const kms = weeks.map((w) => runsOf(w).map((d) => d.distance_km))
  check(`starts with the week they already run: ${kms[0].join(' + ')} km`, kms[0].length === 3 && kms[0].reduce((a, b) => a + b, 0) === 10 && Math.max(...kms[0]) <= 4)
  check('no hard session in the first four weeks', !weeks.slice(0, 4).some((w) => runsOf(w).some(isHard)))
  check('still gets past 5 km before the goal', Math.max(...kms.slice(0, -1).flat()) > 5)
}

// --- a stored plan with the fault ---------------------------------------------
console.log('\nA stored plan that starts too hard:')
const beginner = { fitness_level: 'beginner', experience_months: 6, longest_run_km: 4, weekly_volume_km: 10, days_per_week: 3, target_distance_km: 5, pregnancy_status: 'none', pain_at_rest: false, injury_last_12m: false, age: 30, weight: 70 }
const rowsOf = (profile) => plan(profile).weeks.map((w) => ({ week_number: w.week_number, created_at: '2026-12-21T10:00:00Z', plan_json: w }))
const swap = (rows, week, day, d) => rows.map((r) => (r.week_number !== week ? r : { ...r, plan_json: { ...r.plan_json, days: r.plan_json.days.map((x, i) => (i === day ? { ...x, ...d } : x)) } }))
const good = rowsOf(beginner)
const tooLong = swap(good, 1, 3, { type: 'interval', kind: 'hills', distance_km: 6, hard_km: 0.5 })
const today = '2026-12-21'
check('a plan from the present engine has none', startFault({ plans: good, today }) === null)
check('6 km of hills for a 4 km runner is found', JSON.stringify(startFault({ plans: tooLong, today })) === JSON.stringify({ reason: 'long', km: 6, known: 4, date: '2026-12-24' }))
check('a hard session of a length they know is found too', startFault({ plans: swap(good, 1, 3, { type: 'interval', kind: 'hills', distance_km: 4, hard_km: 0.5 }), today })?.reason === 'hard')
check('once it is behind them there is nothing to say', startFault({ plans: tooLong, today: '2026-12-25' }) === null)
check('someone who has run 6 km since is only told about the hard part', startFault({ plans: tooLong, workouts: [{ date: '2026-12-20', distance: 6 }], today })?.reason === 'hard')
const strong = rowsOf({ ...beginner, fitness_level: 'intermediate', experience_months: 60, weekly_volume_km: 45, longest_run_km: 16, days_per_week: 5, target_distance_km: 10 })
check('an experienced runner with hard sessions from week one is left alone', strong[0].plan_json.days.some(isHard) && startFault({ plans: strong, today }) === null)
check('no plan, or one without a record, is left alone', startFault({ plans: [], today }) === null && startFault({ plans: [{ week_number: 1, plan_json: { days: [] } }], today }) === null)
check('the note says both numbers', t.onboarding.startFault.long(6, 4).includes('6 km') && t.onboarding.startFault.long(6, 4).includes('4 km'))

export default summary('first-weeks')
