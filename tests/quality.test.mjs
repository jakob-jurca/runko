/**
 * Plan quality — would an experienced coach give this plan to this runner?
 *
 * The other suites check that a plan is safe. This one checks that it is good:
 * the briefs in tests/quality/runners.mjs were written before the engine, and
 * the general rules below hold for every runner. Never loosen either to pass.
 */
import { RUNNERS } from './quality/runners.mjs'
import { planFor } from './quality/print.mjs'
import { HARD_KINDS } from '../src/core/sessions.js'
import { racePaceFrom } from '../src/core/periodization.js'
import { check as suiteCheck, summary } from './harness.mjs'

let passed = 0
const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const failures = []
const check = (id, label, ok, detail = '') => {
  if (ok) passed++
  else failures.push(`${id}: ${label}${detail !== '' ? ` (${detail})` : ''}`)
}

const isRun = (d) => d.type !== 'rest' && d.type !== 'race' && !d.optional
const runs = (w) => w.days.filter(isRun)
const longOf = (w) => Math.max(0, ...runs(w).filter((d) => d.kind !== 'goal_day').map((d) => d.distance_km || 0))
const main = (d) => (d.segments || []).filter((s) => s.kind === 'main').map((s) => s.text).join('|')
const kindOf = (d) => d.kind ?? d.type
const isHard = (d) => HARD_KINDS.has(kindOf(d)) || ['test', 'goal_day'].includes(kindOf(d)) || (d.type === 'long' && d.hard_km > 0)
const signature = (d) => `${kindOf(d)}/${d.distance_km}/${d.duration_min}/${main(d)}`
/** Two runs a runner would call the same: same kind, same main set, within 10%. */
const nearlySame = (a, b) =>
  kindOf(a) === kindOf(b) && main(a) === main(b) &&
  Math.abs((a.duration_min || 0) - (b.duration_min || 0)) <= 0.1 * Math.max(a.duration_min || 0, b.duration_min || 0)
/** Plain easy running may repeat when a week has four runs or more; learning steps and walks may too. */
const mayRepeat = (d, n) => (['easy', 'recovery'].includes(kindOf(d)) && n >= 4) || ['walk', 'walk_run_learn', 'walk_run_confirm'].includes(kindOf(d))

for (const r of RUNNERS) {
  const p = planFor(r)
  const { id, want } = r
  check(id, 'has a plan', p.status === 'ready' && p.weeks?.length > 0, p.status)
  if (!p.weeks?.length) continue
  const weeks = p.weeks
  const race = weeks.at(-1).days.some((d) => d.type === 'race')
  const raceKm = weeks.at(-1).days.find((d) => d.type === 'race')?.distance_km ?? 0
  const training = race ? weeks.slice(0, -1) : weeks
  const volume = (w) => runs(w).reduce((s, d) => s + (d.distance_km || 0), 0)
  const all = weeks.flatMap(runs)

  // --- the brief ------------------------------------------------------------------
  const range = (label, value, [lo, hi]) => check(id, label, value >= lo && value <= hi, `${value}, wanted ${lo}-${hi}`)
  if (want.weeks) check(id, 'length', weeks.length === want.weeks, weeks.length)
  check(id, 'run days', Math.max(...weeks.map((w) => w.days.filter((d) => d.type !== 'rest').length)) <= want.days)
  if (want.peakLong) range('longest run', Math.max(...training.map(longOf)), want.peakLong)
  if (want.peakWeek) range('biggest week', Math.max(...training.map(volume)), want.peakWeek)
  if (want.blocks) check(id, 'phases', new Set(weeks.map((w) => w.phase)).size >= want.blocks, new Set(weeks.map((w) => w.phase)).size)
  if (want.kinds) check(id, 'kinds of session', new Set(all.map(kindOf)).size >= want.kinds, new Set(all.map(kindOf)).size)
  if (want.milestones) {
    const n = all.filter((d) => ['test', 'milestone', 'time_milestone', 'goal_day'].includes(kindOf(d))).length
    check(id, 'milestones', n >= want.milestones, n)
  }
  if (want.race) check(id, 'ends on race day after a taper', race && weeks.at(-1).phase === 'taper')
  const hardRuns = all.filter(isHard)
  if (want.quality === 'none') check(id, 'easy only', !hardRuns.length && !all.some((d) => ['strides', 'hill_strides'].includes(kindOf(d))))
  // A test at the end of an easy block is part of the brief, not hard training.
  if (want.quality === 'gentle') check(id, 'no hard training', !hardRuns.filter((d) => !['test', 'goal_day'].includes(d.kind)).length, hardRuns.map(kindOf).join())
  if (want.quality === 'full') check(id, 'real quality work', new Set(hardRuns.map(kindOf)).size >= 3, [...new Set(hardRuns.map(kindOf))].join())
  if (want.racePace) check(id, 'practises race pace', all.some((d) => ['race_pace', 'long_race'].includes(kindOf(d))))
  // A long horizon is used, not stretched: whoever can already run half the
  // peak is at three quarters of it by the middle of the year at the latest,
  // and no quarter of a year goes by without a new longest run before the race.
  if (want.race && weeks.length >= 36 && want.days > 1) {
    const longs = training.map(longOf)
    const peak = Math.max(...longs)
    const at = (share) => longs.findIndex((v) => v >= share * peak) + 1
    const from = weeks.findIndex((w) => w.unit !== 'time' && longOf(w) >= 3)
    check(id, 'the long run grows from the start', at(0.6) - from <= 21, `60% of ${peak} km in week ${at(0.6)}`)
    check(id, 'long run at 75% of its peak in time', at(0.75) <= weeks.length * (from > 0 || longs[0] < 0.4 * peak ? 0.75 : 0.5), `week ${at(0.75)} of ${weeks.length}`)
    let best = 0
    let since = 0
    let dry = 0
    longs.forEach((v) => { if (v > best) { best = v; since = 0 } else since++; if (best < peak) dry = Math.max(dry, since) })
    // For a 5 or 10 km race the long run is not what decides the result; it may be held.
    if (r.profile.target_distance_km > 15) check(id, 'no stretch without a new longest run', dry <= 15, `${dry} weeks`)
  }
  if (want.advice === 'days') check(id, 'says the chosen days limit the goal', /tek(a|e|i|ov)? na teden|(tretji|še en|drugi) (lahkoten )?tek/i.test(p.planning?.explain?.intro ?? ''))

  // --- true of every plan -------------------------------------------------------------
  weeks.forEach((w) => {
    const list = runs(w)
    for (let a = 0; a < list.length; a++) {
      for (let b = a + 1; b < list.length; b++) {
        if (mayRepeat(list[a], list.length) || w.phase === 'taper' || w.phase === 'walk') continue
        check(id, `week ${w.week_number}: two runs alike`, !nearlySame(list[a], list[b]), `${signature(list[a])} = ${signature(list[b])}`)
      }
    }
    const hard = w.days.map((d) => (isHard(d) ? 1 : 0))
    check(id, `week ${w.week_number}: hard days apart`, !hard.some((h, i) => h && hard[i + 1]))
  })
  const print = (w) => runs(w).map(signature).sort().join('+')
  for (let i = 1; i < training.length; i++) {
    if (training[i].phase === 'walk') continue
    check(id, `week ${i + 1} repeats the one before`, print(training[i]) !== print(training[i - 1]))
  }
  // Any week may come back later in the year, but not again and again.
  const seen = {}
  training.forEach((w) => { seen[print(w)] = (seen[print(w)] || 0) + 1 })
  check(id, 'no week more than twice', Math.max(...Object.values(seen)) <= 2, Math.max(...Object.values(seen)))
  // Loading stretches end in a lighter week.
  let stretch = 0
  let longest = 0
  training.forEach((w) => { stretch = w.is_recovery || w.phase === 'taper' || w.unit === 'time' ? 0 : stretch + 1; longest = Math.max(longest, stretch) })
  check(id, 'a lighter week at least every fifth', longest <= 4, longest)
  // Development: each quarter of a long plan goes further than the one before.
  const km = training.filter((w) => w.phase !== 'taper' && w.unit !== 'time')
  if (km.length >= 16 && want.days > 1) {
    const q = [0, 1, 2, 3].map((k) => km.slice(Math.floor((k * km.length) / 4), Math.floor(((k + 1) * km.length) / 4)))
    const best = q.map((part) => Math.max(...part.map(volume)))
    best.slice(1).forEach((v, k) => check(id, `quarter ${k + 2} builds on quarter ${k + 1}`, v >= best[k], best.join(' → ')))
  }
  // The same workout comes back harder: the last one asks more than the first.
  // (Keeping form is the one goal that asks for no progress.)
  for (const kind of id.startsWith('maintain') ? [] : ['cruise', 'vo2', 'tempo', 'race_pace']) {
    const list = training.filter((w) => w.phase !== 'taper').flatMap(runs).filter((d) => d.kind === kind)
    if (list.length >= 3) check(id, `${kind} progresses`, Math.max(...list.slice(1).map((d) => d.hard_km)) > list[0].hard_km, list.map((d) => d.hard_km).join())
  }
  // Two hard runs never fill a whole two-day week without the long run being easy enough.
  const byWeek = training.filter((w) => runs(w).length >= 4 && w.unit !== 'time')
  byWeek.forEach((w) => {
    const share = runs(w).reduce((s, d) => s + (d.kind === 'test' ? 0 : d.hard_km || 0), 0) / Math.max(1, volume(w))
    check(id, `week ${w.week_number}: mostly easy`, share <= 0.3, share.toFixed(2))
  })
  // The verdict and the plan agree: a goal called possible is prepared for.
  const need = p.planning?.feasibility?.requirements?.long_run_min_km
  if (['feasible', 'stretch'].includes(p.verdict) && need) {
    const got = Math.max(...training.map(longOf))
    const timeOnly = weeks.every((w) => w.unit === 'time')
    if (!timeOnly) check(id, 'reaches the long run its verdict promises', got >= need - 0.5, `${got} of ${need} km`)
  }
  // Paces agree with each other: the shorter the race, the faster; harder effort, faster pace.
  const pace = Object.fromEntries(Object.entries(p.skeleton?.paces ?? {}).map(([k, v]) => [k, v.min_per_km]))
  const order = [racePaceFrom(pace, 5), racePaceFrom(pace, 10), racePaceFrom(pace, 21.1), racePaceFrom(pace, 42.2)]
  check(id, 'race paces in order', order.every((v, i) => !i || v > order[i - 1]) && pace.easy > pace.marathon && pace.marathon > pace.threshold && pace.threshold > pace.interval, order.map((v) => v.toFixed(2)).join())
  const goalKm = p.skeleton?.target_distance_km
  if (r.profile.target_time_min && pace.goal) check(id, 'trains near the pace it asks for', Math.abs(racePaceFrom(pace, goalKm) / pace.goal - 1) <= 0.05, `${racePaceFrom(pace, goalKm).toFixed(2)} for ${pace.goal}`)
  // A test is run at the runner's race pace over that distance, never slower than threshold for 10 km or less.
  for (const d of all.filter((x) => x.kind === 'test')) {
    const m = d.segments.find((s) => s.kind === 'main')
    check(id, `test over ${d.trial_km} km at race pace`, Math.abs(m.duration_min / d.trial_km / racePaceFrom(pace, d.trial_km) - 1) < 0.04, m.duration_min)
  }
  if (race && weeks.at(-1).unit !== 'time' && weeks.length >= 6) {
    const before = weeks.slice(0, -1).filter((w) => w.unit !== 'time')
    const tune = runs(weeks.at(-1)).map((d) => d.distance_km || 0)
    // Race week is the lightest: no run in it is longer than the longest easy run the week before.
    if (before.length) {
      const others = runs(before.at(-1)).filter((d) => d.type !== 'long').map((d) => d.distance_km || 0)
      check(id, 'race-week runs stay short', !tune.length || !others.length || Math.max(...tune) <= Math.max(5, ...others), `${tune.join()} after ${others.join()}`)
      check(id, 'race week is lighter', tune.reduce((a, b) => a + b, 0) <= volume(before.at(-1)), tune.join())
    }
    // The longest run is not in the last week but one, once the distance has been covered.
    const peak = Math.max(...before.map(longOf))
    const first = before.findIndex((w) => longOf(w) === peak)
    if (peak > raceKm) check(id, 'longest run about two weeks out', first < before.length - 1, `week ${before[first].week_number}`)
  }
  // Nothing new right before the race: the biggest week and the longest run are at
  // least two weeks behind it, however short the plan is.
  if (race && weeks.length >= 4) {
    const size = (w) => (w.unit === 'time' ? 0 : volume(w))
    const lastWeek = weeks.at(-2)
    const earlier = weeks.slice(0, -2)
    if (lastWeek.unit === 'time') {
      const minutes = (w) => runs(w).reduce((s, d) => s + d.duration_min, 0)
      const top = (w) => Math.max(0, ...runs(w).map((d) => d.walk_run?.run_min_total ?? 0))
      check(id, 'week before the race is not the biggest', minutes(lastWeek) < Math.max(...earlier.map(minutes)), minutes(lastWeek))
      check(id, 'nothing new the week before the race', top(lastWeek) <= Math.max(...earlier.map(top)), top(lastWeek))
    } else {
      check(id, 'week before the race is not the biggest', size(lastWeek) < Math.max(...earlier.map(size)), size(lastWeek))
      check(id, 'no longest run the week before the race', longOf(lastWeek) < Math.max(...earlier.map(longOf)) || longOf(lastWeek) <= 5, longOf(lastWeek))
    }
  }
  // Ten weeks or fewer: the race pace is practised, by whoever may run hard.
  if (race && weeks.length <= 10 && want.quality === 'full' && want.days > 1) {
    const n = weeks.slice(0, -1).filter((w) => runs(w).some((d) => ['race_pace', 'long_race'].includes(kindOf(d)))).length
    check(id, 'race pace in a short plan', n >= Math.min(3, Math.floor(weeks.length / 2)), `${n} weeks`)
  }
  // A new runner's year keeps moving: never two months without a longer long run.
  if (weeks.length >= 40 && raceKm > 15 && ['half-52w-2d-beginner', 'mar-52w-beginner', 'half-zero-52w'].includes(id)) {
    let best = 0, since = 0, dry = 0
    const upTo = Math.max(...training.map(longOf))
    training.forEach((w) => { const v = longOf(w); if (v > best) { best = v; since = 0 } else since++; if (best < upTo - 1) dry = Math.max(dry, since) })
    check(id, 'the long run never stalls for two months', dry <= 8, `${dry} weeks`)
  }
  // BMI 30 and over (Bertelsen 2018, Nielsen 2013): a small first week and small steps.
  const bmi = r.profile.weight / (r.profile.height_cm / 100) ** 2
  if (bmi >= 30 && weeks.some((w) => w.phase === 'walk_run')) {
    const ladder = weeks.filter((w) => w.phase === 'walk_run')
    const minutes = (w) => runs(w).reduce((s, d) => s + (d.walk_run?.run_min_total ?? 0), 0)
    const bout = (w) => Math.max(...runs(w).map((d) => d.walk_run?.run_sec ?? 0))
    check(id, 'at most 25 minutes of running in the first week', minutes(ladder[0]) <= 25, minutes(ladder[0]))
    check(id, 'bouts grow by two minutes at most until six', ladder.slice(1).every((w, i) => bout(w) > 360 || bout(w) - bout(ladder[i]) <= 120))
    check(id, 'steps are repeated', new Set(ladder.map(bout)).size <= ladder.length * 0.65, `${new Set(ladder.map(bout)).size} steps in ${ladder.length} weeks`)
  }
  // Keeping form is one hard session and the long run, not three.
  if (id.startsWith('maintain')) check(id, 'one hard session a week', training.every((w) => runs(w).filter((d) => HARD_KINDS.has(d.kind)).length <= 1))
  // No sentence in the intro sells what the plan does not hold.
  if (raceKm > 30 && p.verdict !== 'unsafe' && Math.max(...training.map(longOf)) < 0.6 * raceKm) check(id, 'says how far the longest run is', /Najdaljši tek/.test(p.planning.explain.intro))
  // Two days in a row: a hard first day never goes with a full long run, and the runner is told why.
  const at = [...new Set(training.filter((w) => runs(w).length === 2).flatMap((w) => runs(w).map((d) => DAY_ORDER.indexOf(d.day))))].sort((a, b) => a - b)
  if (want.days === 2 && at.length === 2 && at[1] - at[0] === 1) {
    const top = Math.max(...training.map(longOf))
    const both = training.filter((w) => runs(w).length === 2 && isHard(runs(w)[0]) && longOf(w) > 0.8 * top)
    check(id, 'no hard Saturday before a full long run', !both.length, both.map((w) => w.week_number).join())
    check(id, 'says what two days in a row cost', /dva dni zapored/.test(p.planning.explain.intro))
  }
  // Three runs before a marathon: one hard run beside the long one, and none beside the longest.
  if (raceKm > 30 && want.days === 3) {
    const midweek = (w) => runs(w).filter((d) => d.day !== 'Sunday')
    check(id, 'one hard midweek run at most', training.every((w) => midweek(w).filter(isHard).length <= 1))
    check(id, 'midweek runs stay under 14 km', training.every((w) => midweek(w).every((d) => d.distance_km < 14)))
    const biggest = training.reduce((a, b) => (longOf(b) > longOf(a) ? b : a))
    check(id, 'the longest run stands alone', !midweek(biggest).some(isHard))
  }
  // Every session can say what it is for.
  check(id, 'every session has a purpose', all.every((d) => d.purpose && d.why), all.filter((d) => !d.purpose || !d.why).map(kindOf).slice(0, 3).join())
  check(id, 'no empty run', all.every((d) => d.time_based || d.distance_km >= 2))
}

// One line per runner: five thousand separate lines would bury the other suites.
console.log('\n=== PLAN QUALITY ===')
failures.forEach((f) => console.log(`       ${f}`))
RUNNERS.forEach(({ id }) => suiteCheck(id, !failures.some((f) => f.startsWith(`${id}:`))))
suiteCheck(`${passed + failures.length} expectations checked`, passed > 4000)

export default summary('quality')
