/**
 * Step 6 — BUILD.
 *
 * Decides, for each scenario, what the plan is FOR: how many weeks, where the
 * long run and the week are heading, when hard running may start, whether it
 * ends in a race, a test or simply a good week. How those weeks are shaped is
 * the coach's job in season.js (kilometres) and build-time.js (minutes).
 *
 * Builders only ever see the ADOPTED goal from feasibility. An unsafe goal
 * reaches this file only when the runner chose it against advice
 * (adopted.against_advice): the plan then stays easy, the long run grows as far
 * as the weeks allow, and the race day is run-walk.
 */
import { pacesFromVdot, predictRaceTime, racePaceFrom, PHASE_INTENT, SEASON_INTENT, DAYS } from '../periodization.js'
import {
  SCENARIO_RULES, DEFAULT_LOAD, OPEN_GOAL_WEEKS, openGoalMaxWeeks, OLDER_RUNNER_AGE, GENTLE_START_AGE,
  readinessFor, taperFor, longRunDurationCapKm, longRunMaxMinutes, WALK_BASE_30, WALK_BASE_35,
} from './rules.js'
import { pickRunDays } from './days.js'
import { buildTimePlan, buildWalkingPlan, ladderLength } from './build-time.js'
import { buildSeason, tierOf } from './season.js'
import { beginnerLadderName } from './progression.js'
import { markExtensions } from './long-extension.js'
import { goalModifiers, trialWeeksFor } from './goals.js'
import { withGoal } from './collect.js'
import { postRaceClocks } from './intensity.js'
import { addOptionalWork } from './optional-work.js'
import { formulaAge } from '../heart-rate.js'
import { SETTLE_WEEKS } from './assess.js'
import { levelAtLeast } from './limits.js'

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const round = Math.round

/** Below this weekly volume a returning runner is prescribed minutes, not km. */
const RETURN_TIME_BASED_BELOW_KM = 8

/** Easy pace for someone at the very start: never faster than 7:30/km. */
const BEGINNER_RUN_PACE = 7.5

/** Non-stop minutes at which a new runner moves from walk-run to kilometres. */
const CONTINUOUS_TARGET_MIN = 30

function intentFor(phase, isRecovery, testKm = null) {
  if (testKm) return 'lažji teden s preizkusom, ki pokaže, kaj je prinesel zadnji blok'
  if (isRecovery) return 'vsrkavanje zadnjih tednov treninga, da bo naslednji blok lahko trši'
  return SEASON_INTENT[phase] || PHASE_INTENT[phase] || PHASE_INTENT.base
}

/** Everything a builder needs about the runner's week and the adopted goal. */
function context(scenario, inputs, assessment, feasibility, limits, restrictions = {}) {
  const L = { ...DEFAULT_LOAD, ...(limits || {}) }
  const rules = SCENARIO_RULES[scenario]
  const adopted = feasibility.adopted_goal
  const goalInputs = withGoal(inputs, {
    distanceKm: adopted.distance_km, eventDate: adopted.event_date, targetTimeMin: adopted.target_time_min,
  })
  const g = goalInputs.goal
  const noBackToBack =
    !rules.backToBack ||
    Boolean(inputs.constraints.noBackToBack) ||
    (inputs.age ?? 0) >= OLDER_RUNNER_AGE ||
    (scenario === 'returning' && inputs.signals.injury)
  const available = inputs.constraints.availableDays ?? inputs.availableDays
  const runDays = pickRunDays({ count: feasibility.run_days, available, noBackToBack })

  const paces = pacesFromVdot(assessment.vdot)
  // A target time on the goal being built for sets the goal pace.
  const tg = feasibility.time_goal
  const sameGoal = adopted.distance_km === feasibility.original_goal.distance_km
  if (sameGoal && tg?.goal_pace_min_per_km && !adopted.against_advice) paces.goal = tg.goal_pace_min_per_km

  const hasEvent = Boolean(g.eventDate && g.weeksToEvent)
  // b04 r2: a stated weekly volume starts at 90%.
  const weekly = round((assessment.weekly_km ?? 0) * L.startVolumeFactor)
  const level = assessment.experience_level
  // No target time: goal-pace work uses the time today's fitness predicts.
  if (!paces.goal && g.distanceKm) {
    const minutes = predictRaceTime(assessment.vdot, g.distanceKm, assessment.weekly_km ?? 0)
    if (minutes) paces.goal = minutes / g.distanceKm
  }
  // Rounded as they are stored, so a session rebuilt later is the same session.
  for (const key of Object.keys(paces)) paces[key] = Math.round(paces[key] * 100) / 100
  const longMaxMinutes = L.longRunMaxMin ?? longRunMaxMinutes(g.distanceKm ?? 0)
  const goalPlan = inputs.goalPlan ?? null
  return {
    goalPlan,
    goalMods: goalPlan ? goalModifiers(goalPlan) : null,
    blockWeeks: goalPlan?.blockWeeks ?? null,
    rules, adopted, goal: g, runDays, available, noBackToBack, paces, hasEvent,
    needed: feasibility.weeks_needed_comfortable ?? 0,
    weekly,
    // What they run now, unscaled: targets grow from this, not from the 90% start.
    current: assessment.weekly_km ?? 0,
    level,
    shortRuns: (assessment.longest_km ?? 0) < 6,
    settling: (assessment.easy_weeks_first ?? 0) >= SETTLE_WEEKS,
    months: inputs.experienceMonths ?? assessment.experience_months ?? 0,
    injuryFree: inputs.safety?.injuryLast12m === false,
    limits: L,
    // p05 r8-9: the brisk-walking weeks before a BMI 30+ beginner's ladder.
    walkBase: L.walkBaseWeeks ? (L.walkBaseWeeks >= WALK_BASE_35.minutes.length ? WALK_BASE_35 : WALK_BASE_30) : null,
    longest: assessment.longest_km ?? round((assessment.weekly_km ?? 0) * 0.35),
    age: inputs.age,
    // Women's zones use Gulati when sex is known (heart-rate.js).
    hrAge: formulaAge(inputs.age, inputs.health?.sex),
    longMaxKm: longRunDurationCapKm(longMaxMinutes, paces.easy),
    longMaxMinutes,
    // The gate, an against-advice goal or an easy goal: no hard running at all.
    noHard: Boolean(restrictions.noHardSessions || adopted.against_advice || (goalPlan && goalModifiers(goalPlan).easyOnly)),
  }
}

/** A new runner earns threshold and interval work after about half a year (docs/PLAN-QUALITY.md, 10). */
const MONTHS_BEFORE_QUALITY = 6

/** The first week (0-based) that may hold hard running. */
function qualityFrom(ctx, { ranWeeks = 0 } = {}) {
  if (ctx.noHard) return Infinity
  const waits = [(ctx.limits.noIntensityWeeks ?? 0) - ranWeeks]
  if (tierOf(ctx.level) === 'beginner' || ctx.months < MONTHS_BEFORE_QUALITY) {
    waits.push(Math.max(4, Math.ceil((MONTHS_BEFORE_QUALITY - ctx.months) * 4.345)) - ranWeeks)
  }
  return Math.max(0, ...waits)
}

/** Everything season.js needs that does not depend on the scenario. */
function seasonBase(ctx, extra = {}) {
  return {
    runDays: ctx.runDays, paces: ctx.paces, age: ctx.age ?? null, hrAge: ctx.hrAge, level: ctx.level,
    injuryFree: ctx.injuryFree, limits: ctx.limits, longMaxKm: ctx.longMaxKm, intentFor,
    startWeekly: Math.max(ctx.weekly, 3), startLong: ctx.longest, currentWeekly: Math.max(ctx.current, 4),
    qualityFrom: qualityFrom(ctx), settling: ctx.settling, shortRuns: ctx.shortRuns, newer: ctx.months < 24 && !levelAtLeast(ctx.level, 'intermediate'), strides: ctx.goalMods?.strides !== false,
    raceKm: ctx.goal.distanceKm ?? null, race: null, returnWeeks: 0,
    ...extra,
  }
}

function raceOf(ctx, walkBreaks = false) {
  if (!ctx.hasEvent || !ctx.goal.distanceKm) return null
  // A goal trained for against advice is run-walk on the day, whoever runs it.
  return { day: ctx.goal.eventWeekday || 'Sunday', walkBreaks: walkBreaks || Boolean(ctx.adopted.against_advice) }
}

const taperOf = (ctx, weekly = ctx.weekly) => taperFor(ctx.goal.distanceKm, {
  level: ctx.level, peakKm: Math.max(weekly, readinessFor(ctx.goal.distanceKm)?.weeklyComf ?? 0),
})

/** Weeks of a plan: to the race, or long enough to get ready for the distance. */
function planLength(ctx) {
  if (ctx.hasEvent) return ctx.goal.weeksToEvent
  return clamp(ctx.needed || 12, OPEN_GOAL_WEEKS.min, openGoalMaxWeeks(ctx.goal.distanceKm))
}

/** An undated distance ends on its own day; a marathon does not (it needs a race). */
const endsOnGoalDay = (ctx) => !ctx.hasEvent && ctx.goal.distanceKm > 0 && ctx.goal.distanceKm <= 21.1

// ---------------------------------------------------------------------------
// The builders
// ---------------------------------------------------------------------------

const beginnerLadder = (ctx) => ({
  runPace: Math.max(ctx.paces.easy, BEGINNER_RUN_PACE),
  ladder: beginnerLadderName({ walkBaseWeeks: ctx.limits.walkBaseWeeks ?? 0, gentle: (ctx.age ?? 0) >= GENTLE_START_AGE }),
})

function completeBeginner(ctx) {
  const { runPace, ladder } = beginnerLadder(ctx)
  if (ctx.goalPlan) return goalBeginner(ctx, { runPace, ladder })
  if (ctx.goal.distanceKm && (ctx.hasEvent || ctx.goal.distanceKm > 5)) {
    const built = ladderThenSeason(ctx, { runPace, ladder })
    if (built) return built
  }
  // "5 km comfortably" means a session that long, non-stop; otherwise 30 min.
  const targetLongMin = ctx.goal.distanceKm ? clamp(round(ctx.goal.distanceKm * runPace), 30, 45) : 30
  const draft = buildTimePlan({
    // A heavier runner's ladder is longer (p05: 16-24 weeks), so the plan is too.
    totalWeeks: OPEN_GOAL_WEEKS.max + (ctx.walkBase ? ctx.walkBase.minutes.length + ladderLength(ladder) - ladderLength('standard') : 0), ladder, runDayCount: ctx.runDays.length, available: ctx.runDays,
    runPace, age: ctx.hrAge, targetLongMin, targetEasyMin: 30, walkBase: ctx.walkBase,
  })
  // Stop the week after the target is first reached: that is the programme.
  const done = draft.weeks.findIndex((w) =>
    w.days.some((d) => d.type === 'long' && d.walk_run?.continuous_min >= targetLongMin))
  const weeks = done === -1 ? draft.weeks : draft.weeks.slice(0, Math.min(draft.weeks.length, done + 2))
  return { unit: 'time', weeks }
}

/**
 * A complete beginner with a goal instead of a race: the walk-run ladder for
 * exactly the length of the block, as far up as it gets. Wherever it ends, the
 * runner has not failed a target: the block is its own length.
 */
function goalBeginner(ctx, { runPace, ladder }) {
  const total = ctx.blockWeeks
  const target = ctx.goalMods.continuousTargetMin
  const base = ctx.walkBase
  // A walking base longer than the block still comes first (p05 r8-9).
  const asked = base && total <= base.minutes.length ? base.minutes.length + 1 : total
  const draft = buildTimePlan({
    totalWeeks: asked, ladder, runDayCount: ctx.runDays.length, available: ctx.runDays,
    runPace, age: ctx.hrAge, targetLongMin: target, targetEasyMin: Math.min(30, target), walkBase: base,
  })
  return { unit: 'time', weeks: draft.weeks.slice(0, total) }
}

/**
 * Minutes first, kilometres after: the walk-run ladder until the runner holds
 * `continuousMin` without a break, then a whole season from exactly there to
 * race day. Returns null when the ladder would leave no room for a build.
 */
function ladderThenSeason(ctx, { runPace, ladder, continuousMin = CONTINUOUS_TARGET_MIN, ranBefore = false, ladderPhase }) {
  const totalWeeks = ctx.hasEvent ? ctx.goal.weeksToEvent : clamp(ctx.needed || 24, 16, 36)
  const taper = taperOf(ctx, 0)
  const draft = buildTimePlan({
    totalWeeks, ladder, runDayCount: Math.min(ctx.runDays.length, ranBefore ? 4 : 3), available: ctx.runDays,
    runPace, age: ctx.hrAge, targetLongMin: continuousMin, targetEasyMin: continuousMin, walkBase: ctx.walkBase,
    ...(ladderPhase ? { ladderPhase } : {}),
  })
  const ready = draft.weeks.findIndex((w) =>
    w.days.some((day) => day.walk_run?.continuous_min >= continuousMin))
  const remaining = totalWeeks - (ready + 1)
  if (ready === -1 || remaining < taper.weeks + 4) return null
  const timeWeeks = draft.weeks.slice(0, ready + 1)

  // Where the minutes left off, in kilometres.
  const last = timeWeeks[timeWeeks.length - 1].days.filter((day) => day.type !== 'rest')
  // The walked warm-up counts: a kilometre run replaces it with easy running.
  // Someone who ran before goes back to their own pace.
  const kmOf = (day) => (day.duration_min || 0) / ((ranBefore ? Math.min(runPace, ctx.paces.easy + 0.3) : runPace) + 0.7)
  const weeklyKm = Math.round(last.reduce((s, day) => s + kmOf(day), 0))
  const longestKm = Math.max(0, ...last.map((day) => (ranBefore ? Math.round : Math.floor)(kmOf(day))))
  // Their pace, not a VDOT guess: nobody who just learned to run holds 6:00/km.
  const paces = ranBefore ? ctx.paces : { ...ctx.paces, easy: runPace }
  const season = buildSeason(seasonBase(ctx, {
    mode: 'race', totalWeeks: remaining, paces, taper,
    startWeekly: weeklyKm, currentWeekly: weeklyKm, startLong: longestKm,
    longMaxKm: longRunDurationCapKm(ctx.longMaxMinutes, paces.easy),
    // Back from a break: four weeks of kilometres and strides before anything hard.
    qualityFrom: Math.max(ranBefore ? 4 : 0, qualityFrom(ctx, { ranWeeks: timeWeeks.length })),
    race: raceOf(ctx, Boolean(ctx.adopted.walk_breaks)), goalDay: endsOnGoalDay(ctx),
  }))
  return {
    unit: 'mixed', blocks: season.blocks,
    weeks: [
      ...timeWeeks,
      ...season.weeks.map((w, i) => ({ ...w, week_number: timeWeeks.length + i + 1 })),
    ],
  }
}

function deadlineBeginner(ctx, assessment) {
  const walkBreaks = Boolean(ctx.adopted.walk_breaks) || (ctx.goal.distanceKm ?? 0) <= 10
  if (assessment.band === 'none') {
    const { runPace, ladder } = beginnerLadder(ctx)
    if (ctx.hasEvent && ctx.goal.distanceKm) {
      const built = ladderThenSeason(ctx, { runPace, ladder })
      if (built) return built
    }
    // No room for a build: the walk-run ladder as far as the date allows, then the event.
    const d = ctx.goal.distanceKm ?? 5
    const plan = buildTimePlan({
      totalWeeks: ctx.goal.weeksToEvent ?? 12, ladder,
      runDayCount: Math.min(3, ctx.runDays.length), available: ctx.runDays, runPace, age: ctx.hrAge,
      targetLongMin: clamp(round(d * 0.6 * runPace), 30, 75), targetEasyMin: 30, walkBase: ctx.walkBase,
      race: ctx.hasEvent ? { distanceKm: d, walkBreaks: true, day: ctx.goal.eventWeekday } : null,
    })
    return { unit: 'time', weeks: plan.weeks }
  }
  // Already runs a little: the whole time goes into arriving at the start well.
  return toDistance(ctx, { walkBreaks })
}

/** The road to a distance, dated or not. */
function toDistance(ctx, { walkBreaks = false, returnWeeks = 0 } = {}) {
  const season = buildSeason(seasonBase(ctx, {
    mode: 'race', totalWeeks: planLength(ctx), taper: taperOf(ctx), returnWeeks,
    race: raceOf(ctx, walkBreaks), goalDay: endsOnGoalDay(ctx),
  }))
  return { unit: 'distance', weeks: season.weeks, blocks: season.blocks }
}

/** No race: a block that grows gently, or with a goal, as far as the goal asks. */
function recreational(ctx) {
  const mod = ctx.goalMods
  const total = ctx.blockWeeks ?? SCENARIO_RULES.recreational.weeks
  const start = Math.max(ctx.weekly, 6)
  const now = Math.max(ctx.current, 6)
  const growth = mod?.peakWeekly ?? 1.3
  const peakWeekly = Math.max(now + 2, Math.min(round(now * growth), now + round(9 * growth)))
  const longStart = Math.max(3, ctx.longest || round(start * 0.35))
  let peakLong = Math.max(longStart + 1, Math.min(mod?.longCapKm ?? 16, round(longStart * (mod?.peakLong ?? 1.35))))
  let targetContinuousMin = null
  if (mod?.longRunKey) {
    // Longer without stopping: up a quarter for every four weeks of the block.
    const nowMin = longStart * ctx.paces.easy
    targetContinuousMin = Math.min(
      ctx.longMaxMinutes,
      Math.max(30, round(nowMin * (1 + 0.25 * (total / 4) + 0.15 * ((ctx.goalPlan.level ?? 1) - 1)))),
    )
    peakLong = Math.max(longStart + 1, Math.floor(targetContinuousMin / ctx.paces.easy))
  }
  const season = buildSeason(seasonBase(ctx, {
    mode: 'steady', phase: mod?.base ? 'base' : 'consistency', totalWeeks: total,
    startWeekly: start, startLong: longStart, peakWeekly, peakLong,
    qualityFrom: Infinity, testsAtEnds: Boolean(mod?.timeTrials),
    keepDays: Boolean(mod?.forgiving),
  }))
  return { unit: 'distance', weeks: season.weeks, blocks: season.blocks, target_continuous_min: targetContinuousMin }
}

/** The speed goal: a 5 km block between two tests, with no race and no taper. */
function speed(ctx) {
  // No race sets a goal pace, so "race pace" is what they could run over 5 km today.
  ctx.paces.goal ??= racePaceFrom(ctx.paces, 5)
  const season = buildSeason(seasonBase(ctx, {
    mode: 'speed', totalWeeks: ctx.blockWeeks, raceKm: 5, testsAtEnds: true,
  }))
  return { unit: 'distance', weeks: season.weeks, blocks: season.blocks }
}

/** Same fitness, different weeks: flat volume, rotating workouts, waves in the long run. */
function maintenance(ctx) {
  // Keeping form means keeping today's kilometres, unless a safety rule lowers the start.
  const volume = Math.max(ctx.limits.startVolumeFactor >= 0.9 ? ctx.current : ctx.weekly, 10)
  const long = Math.max(3, Math.min(ctx.longest || round(volume * 0.3), ctx.longMaxKm))
  const season = buildSeason(seasonBase(ctx, {
    mode: 'maintain', phase: 'maintain', totalWeeks: ctx.blockWeeks ?? SCENARIO_RULES.maintenance.weeks,
    startWeekly: volume, startLong: long, peakWeekly: volume, peakLong: long,
  }))
  return { unit: 'distance', weeks: season.weeks, blocks: season.blocks }
}

/**
 * p03 section 2.8: a postpartum runner starts on the Goom table; with BMI over
 * 30 the gentle ladder stands in for its "half the running time" version (r25).
 */
function postpartumLadder(inputs) {
  if (inputs.safety?.pregnancyStatus !== 'postpartum') return inputs.signals?.injury ? 'injury' : 'returning'
  return (inputs.health?.bmi ?? 0) > 30 ? 'gentle' : 'postpartum'
}

function returning(ctx, assessment, feasibility, inputs) {
  // b07 r15 / p06 r28: no quality until the return period is over.
  const easyWeeks = Math.max(ctx.limits.noIntensityWeeks ?? 0, SCENARIO_RULES.returning.noIntensityWeeks)
  ctx.limits.noIntensityWeeks = easyWeeks
  const d = ctx.goal.distanceKm

  if (Math.min(ctx.current, ctx.weekly) < RETURN_TIME_BASED_BELOW_KM) {
    // Back from (almost) nothing: minutes and a short walk-run bridge first.
    const runPace = Math.max(ctx.paces.easy, 7)
    const ladder = postpartumLadder(inputs)
    if (d && (ctx.hasEvent || d > 5)) {
      const built = ladderThenSeason(ctx, { runPace, ladder, ranBefore: true, ladderPhase: 'return', continuousMin: 25 })
      if (built) return built
    }
    const plan = buildTimePlan({
      totalWeeks: ctx.hasEvent ? ctx.goal.weeksToEvent : ctx.blockWeeks ?? SCENARIO_RULES.returning.weeks,
      ladder, runDayCount: Math.min(ctx.runDays.length, 4), available: ctx.runDays,
      runPace, age: ctx.hrAge, targetLongMin: d ? clamp(round(d * runPace * 0.8), 30, 90) : 45, targetEasyMin: 35,
      race: ctx.hasEvent && d
        ? { distanceKm: d, walkBreaks: Boolean(ctx.adopted.against_advice), day: ctx.goal.eventWeekday }
        : null,
      ladderPhase: 'return',
    })
    return { unit: 'time', weeks: plan.weeks }
  }
  // The long run restarts in step with the week, not from the old longest run.
  ctx.longest = Math.max(3, Math.min(ctx.longest, round(ctx.weekly * (ctx.runDays.length <= 2 ? 0.6 : 0.45))))
  if (d) return toDistance(ctx, { returnWeeks: Math.min(easyWeeks, 8) })
  const total = ctx.blockWeeks ?? SCENARIO_RULES.returning.weeks
  const season = buildSeason(seasonBase(ctx, {
    mode: 'steady', phase: 'base', totalWeeks: total, returnWeeks: Math.min(easyWeeks, total),
    peakWeekly: Math.max(ctx.current, Math.min(ctx.weekly * 2, ctx.weekly + 15)),
    peakLong: Math.max(ctx.longest + 2, Math.min(16, round(ctx.longest * 1.8))),
  }))
  return { unit: 'distance', weeks: season.weeks, blocks: season.blocks }
}

// ---------------------------------------------------------------------------

/**
 * @returns {{unit: 'time'|'distance'|'mixed', weeks: Array, run_days: string[], paces: object}}
 *   'mixed': minutes first (walk-run), kilometres later; each week has its own `unit`.
 */
export function buildPlan(scenario, inputs, assessment, feasibility, restrictions = {}, limits = null) {
  const ctx = context(scenario, inputs, assessment, feasibility, limits, restrictions)
  let built
  if (restrictions.walkOnly) {
    // p05 r4: walking only until a clinician agrees.
    const walking = buildWalkingPlan({
      available: inputs.constraints.availableDays ?? inputs.availableDays, age: ctx.hrAge,
      days: inputs.constraints.maxRunDays ?? inputs.daysPerWeek ?? undefined,
    }).weeks
    built = { unit: 'time', weeks: ctx.blockWeeks ? walking.slice(0, ctx.blockWeeks) : walking }
  } else switch (scenario) {
    case 'complete_beginner': built = completeBeginner(ctx); break
    case 'beginner_with_deadline': built = deadlineBeginner(ctx, assessment); break
    case 'recreational': built = recreational(ctx); break
    case 'maintenance': built = maintenance(ctx); break
    case 'short_race': built = ctx.goalPlan?.main === 'hitrost' ? speed(ctx) : toDistance(ctx); break
    // b02: a beginner's marathon is run-walk (walk breaks on race day).
    case 'long_race': built = toDistance(ctx, { walkBreaks: ctx.goal.distanceKm >= 42 && tierOf(ctx.level) === 'beginner' }); break
    case 'returning': built = returning(ctx, assessment, feasibility, inputs); break
    default: throw new Error(`Unknown scenario: ${scenario}`)
  }

  let weeks = built.weeks.map((w) => ({
    ...w,
    intent: w.intent || intentFor(w.phase, w.is_recovery),
    allow_hard: Boolean(w.allow_hard),
  }))
  weeks = markExtensions(weeks, {
    raceKm: ctx.goal.distanceKm, hasRace: ctx.hasEvent, longMaxMinutes: ctx.longMaxMinutes, longMaxKm: ctx.longMaxKm,
    againstAdvice: Boolean(ctx.adopted.against_advice),
  })
  weeks = addOptionalWork(weeks, { level: ctx.level, age: inputs.age, runDays: ctx.runDays.length })
  // Pick-ups in a goal block are a choice, never a duty.
  if (ctx.goalMods?.strides === 'optional') {
    weeks = weeks.map((w) => ({
      ...w, days: w.days.map((d) => (['strides', 'fartlek'].includes(d.variant) ? { ...d, optional_variety: true } : d)),
    }))
  }

  return {
    unit: built.unit,
    weeks,
    goal_meta: ctx.goalPlan
      ? {
          trial_weeks: ctx.goalMods.timeTrials && built.unit === 'distance' ? trialWeeksFor(weeks.length) : [],
          target_continuous_min: built.target_continuous_min ?? (built.unit === 'time' ? ctx.goalMods.continuousTargetMin : null),
        }
      : null,
    run_days: ctx.runDays,
    no_back_to_back: ctx.noBackToBack,
    paces: ctx.paces,
    goal_pace_key: 'goal',
    race_day: ctx.hasEvent ? ctx.goal.eventWeekday : null,
    // b06 r25-29: what to do after the race.
    post_race: ctx.hasEvent && ctx.goal.distanceKm ? postRaceClocks(ctx.goal.distanceKm, inputs.age) : null,
    walk_only: Boolean(restrictions.walkOnly),
    walk_base_weeks: restrictions.walkOnly ? 0 : ctx.walkBase?.minutes.length ?? 0,
    // The road in cycles, for the explanation: [{phase, weeks}].
    blocks: (built.blocks ?? []).map(({ phase, weeks: n }) => ({ phase, weeks: n })),
    // Mixed plans: the first week prescribed in kilometres.
    distance_from_week: built.unit === 'mixed' ? weeks.find((w) => w.unit === 'distance')?.week_number ?? null : null,
  }
}

export { DAYS }
