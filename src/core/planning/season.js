/**
 * season.js — the coach's plan for the whole road to the goal, in kilometres.
 *
 * Replaces the capped week-by-week sequencer. A plan is thought out from the
 * top down, the way a coach does it (docs/PLAN-QUALITY.md):
 *
 *   1. blocks     the weeks are split into cycles that each build one thing
 *                 (base, strength, speed, threshold) and end in a test, then
 *                 the block for the race itself (build, sharpen, taper);
 *   2. trends     the long run and the week grow along a planned line, in
 *                 waves, with a lighter week every third or fourth;
 *   3. roles      each run day has its own job: quality, long, medium-long,
 *                 easy, recovery. Two runs are one quality and one long run;
 *   4. sessions   the block's theme picks the workout (sessions.js), and every
 *                 workout moves up its own progression each time it returns.
 *
 * Only two limits sit on top of the plan: no run of any kind, warm-up and
 * cool-down included, more than 10% (or 1 km) longer than the longest of the
 * last 30 days (Frandsen 2025; the first week: no longer at all), and no week
 * beyond the ordinary step over the biggest recent week. A clipped week never
 * lowers the weeks after it: the trend does not read them.
 */
import { DAYS, makeDay, restDay } from '../periodization.js'
import { heartRateFor } from '../heart-rate.js'
import { sessionDay, testDay, HARD_KINDS, raceZoneKey } from '../sessions.js'
import { SESSION_TEXT } from '../session-text.js'
import { hardGapDays, lastQualityDaysBeforeRace, qualityCap } from './intensity.js'
import { DEFAULT_LOAD, nextWeeklyLoad, nextLongRun } from './rules.js'

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1)
const idx = (day) => DAYS.indexOf(day)
const km = (d) => d.distance_km || 0

/** experience_level -> the four tiers the tables below use. */
export const tierOf = (level) =>
  level === 'none' || level === 'beginner' ? 'beginner' : level === 'elite' ? 'advanced' : level || 'novice'
const TIERS = ['beginner', 'novice', 'intermediate', 'advanced']

export const raceGroup = (raceKm) => (!raceKm ? null : raceKm <= 7 ? '5' : raceKm <= 15 ? '10' : raceKm <= 30 ? 'half' : 'marathon')

// ---------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------

/** Peak training week (km) and longest run by distance and tier, from published plans. */
const PEAK_WEEK = { 5: [20, 26, 40, 62], 10: [24, 31, 48, 72], half: [33, 40, 52, 80], marathon: [48, 58, 68, 98] }
const PEAK_LONG = { 5: [8, 11, 13, 17], 10: [11, 13, 16, 20], half: [17, 18, 20, 24], marathon: [30, 31, 32, 34] }

/**
 * Where the plan is heading: bounded by what the weeks allow, so a short plan
 * does not chase a number it can only reach by breaking the ordinary step.
 */
export function seasonTargets({ raceKm, tier, currentWeekly, currentLong, loadingWeeks, longMaxKm = Infinity, weeklyMaxKm = Infinity }) {
  const g = raceGroup(raceKm) ?? '10'
  const i = TIERS.indexOf(tier)
  const reach = Math.max(currentWeekly * (1 + 0.06 * loadingWeeks), currentWeekly + 1.3 * loadingWeeks)
  const weekly = Math.min(weeklyMaxKm, reach, Math.max(PEAK_WEEK[g][i], currentWeekly * 1.12))
  const long = Math.min(longMaxKm, Math.max(PEAK_LONG[g][i], Math.min(currentLong, PEAK_LONG[g][3])))
  return { weekly: Math.round(Math.max(weekly, Math.min(currentWeekly, weeklyMaxKm))), long: Math.max(3, Math.floor(long)) }
}

// ---------------------------------------------------------------------------
// 1. Blocks
// ---------------------------------------------------------------------------

/** Weeks of the race block (taper included) a distance asks for. */
const RACE_BLOCK = { 5: 8, 10: 11, half: 13, marathon: 17 }

/** Development cycles before it, in order, by how many there is room for. */
const CYCLES = {
  5: ['base', 'threshold', 'strength', 'speed', 'threshold'],
  10: ['base', 'speed', 'strength', 'threshold', 'speed'],
  half: ['base', 'speed', 'strength', 'threshold', 'speed'],
  marathon: ['base', 'speed', 'threshold', 'strength', 'threshold'],
}
const NEW_RUNNER_CYCLES = ['base', 'strength', 'speed', 'threshold', 'strength']

function cycleNames(group, k, tier) {
  if (tier === 'beginner') return Array.from({ length: k }, (_, i) => NEW_RUNNER_CYCLES[i % 5])
  const all = CYCLES[group]
  if (k === 1) return ['base']
  if (k === 2) return ['base', group === '5' ? 'threshold' : 'speed']
  if (k === 3) return group === '5' ? ['base', 'strength', 'threshold'] : ['base', 'speed', 'threshold']
  return Array.from({ length: k }, (_, i) => (i < 5 ? all[i] : all[1 + (i % 4)]))
}

function splitRaceBlock(weeks, { withBase }) {
  if (weeks <= 0) return []
  if (weeks === 1) return [{ phase: 'sharpen', weeks: 1 }]
  const sharpen = Math.max(1, Math.round(weeks * (withBase ? 0.32 : 0.42)))
  const base = withBase && weeks >= 5 ? Math.max(1, Math.round(weeks * 0.3)) : 0
  return [
    ...(base ? [{ phase: 'base', weeks: base }] : []),
    { phase: 'build', weeks: weeks - base - sharpen },
    { phase: 'sharpen', weeks: sharpen },
  ].filter((b) => b.weeks > 0)
}

/**
 * The blocks of a plan. Development cycles are whole multiples of the runner's
 * loading rhythm (3 weeks up, 1 lighter), so each ends in a lighter week.
 *
 * @returns {Array<{phase: string, weeks: number, cycle: boolean}>}
 */
export function planBlocks({ totalWeeks, raceKm, taperWeeks = 0, every = 4, tier = 'novice', returnWeeks = 0 }) {
  const group = raceGroup(raceKm)
  const lead0 = returnWeeks ? [{ phase: 'return', weeks: Math.min(returnWeeks, totalWeeks - taperWeeks - 2), cycle: false }] : []
  const left = totalWeeks - (lead0[0]?.weeks ?? 0)
  const taper = taperWeeks ? [{ phase: 'taper', weeks: taperWeeks, cycle: false }] : []
  // The lighter weeks are counted back from the taper, so the race block ends
  // with a full loading stretch and every cycle before it with a lighter week.
  let raceBlock = RACE_BLOCK[group]
  while ((raceBlock - taperWeeks) % every !== every - 1) raceBlock++
  if (left - raceBlock < every) raceBlock = left
  const lead = left - raceBlock
  const race = splitRaceBlock(raceBlock - taperWeeks, { withBase: lead === 0 && !returnWeeks }).map((b) => ({ ...b, cycle: false }))
  if (!lead) return [...lead0, ...race, ...taper]
  const units = Math.floor(lead / every)
  const k = Math.max(1, Math.min(units, Math.round(lead / 9)))
  const names = cycleNames(group, k, tier)
  // The odd weeks go to the first cycle, where the runner is still fresh.
  const cycles = names.map((phase, i) => ({
    phase, cycle: true, weeks: every * (Math.floor(units / k) + (i >= k - (units % k) ? 1 : 0)) + (i === 0 ? lead % every : 0),
  }))
  return [...lead0, ...cycles, ...race, ...taper]
}

/** One descriptor per week: its block, its place in it, whether it is lighter. */
function expand(blocks, { every, marathon, lastIsLoading = false }) {
  const weeks = []
  blocks.forEach((b, bi) => {
    for (let j = 0; j < b.weeks; j++) {
      weeks.push({ phase: b.phase, cycle: b.cycle, block: bi, week: j, weeks: b.weeks })
    }
  })
  const firstTaper = weeks.findIndex((w) => w.phase === 'taper')
  const end = firstTaper === -1 ? weeks.length : firstTaper
  const protect = firstTaper === -1 ? (lastIsLoading ? 1 : 0) : marathon ? 2 : 1
  let since = 0
  weeks.forEach((w, i) => {
    if (i >= end) return
    since++
    // With a taper: on the grid counted back from it. Without: every n-th week.
    const grid = firstTaper !== -1 ? (end - i) % every === 0 : since % every === 0
    // One loading week is not a block: the first lighter week then moves on.
    const due = (grid && since > 2) || (i === 2 && every > 3 && (end - 1) % every === 0 && firstTaper !== -1)
    if (due && i < end - protect) { w.recovery = true; since = 0 }
  })
  return weeks
}

// ---------------------------------------------------------------------------
// 4. Themes: which workout a block builds with
// ---------------------------------------------------------------------------

/**
 * single: the rotation for a week with one quality day
 * a / b:  the rotations of the two quality days
 * long:   the rotation of the long run
 */
const THEMES = {
  base: { single: ['hills', 'fartlek'], a: ['hills', 'fartlek'], b: ['tempo', 'progression'], long: ['long', 'long_rolling', 'long_lively'] },
  strength: { single: ['hills', 'progression'], a: ['hills', 'fartlek'], b: ['progression', 'cruise'], long: ['long_rolling', 'long', 'long_steady'] },
  speed: { single: ['vo2', 'reps'], a: ['vo2', 'reps'], b: ['tempo', 'cruise'], long: ['long', 'long_lively', 'long_rolling'] },
  threshold: { single: ['cruise', 'tempo'], a: ['cruise', 'tempo'], b: ['fartlek', 'hills'], long: ['long', 'long_steady', 'long_rolling'] },
  maintain: { single: ['cruise', 'hills', 'vo2', 'tempo', 'fartlek'], a: ['cruise', 'vo2', 'tempo', 'hills'], b: ['reps', 'progression', 'fartlek'], long: ['long', 'long_steady', 'long_rolling'] },
}
const RACE_THEMES = {
  5: {
    build: { single: ['vo2', 'cruise'], a: ['vo2', 'reps'], b: ['cruise', 'tempo'], long: ['long', 'long_steady', 'long_rolling'] },
    sharpen: { single: ['race_pace', 'reps'], a: ['race_pace'], b: ['reps', 'cruise'], long: ['long', 'long_lively'] },
  },
  10: {
    build: { single: ['cruise', 'vo2'], a: ['vo2', 'hills'], b: ['cruise', 'tempo'], long: ['long', 'long_steady', 'long_rolling'] },
    sharpen: { single: ['race_pace', 'vo2'], a: ['race_pace'], b: ['vo2', 'tempo'], long: ['long', 'long_steady'] },
  },
  half: {
    build: { single: ['cruise', 'vo2', 'race_pace', 'tempo'], a: ['cruise', 'tempo'], b: ['vo2', 'race_pace', 'fartlek'], long: ['long_steady', 'long', 'long_race'] },
    sharpen: { single: ['race_pace', 'tempo'], a: ['race_pace'], b: ['tempo', 'fartlek'], long: ['long', 'long_race'] },
  },
  marathon: {
    build: { single: ['cruise', 'hills', 'tempo'], a: ['cruise', 'tempo'], b: ['hills', 'vo2'], long: ['long', 'long_steady'] },
    sharpen: { single: ['race_pace', 'cruise'], a: ['race_pace'], b: ['cruise', 'tempo'], long: ['long_race', 'long_race', 'long'] },
  },
}
/** Before a runner is ready for hard work, and for plans that stay easy. */
const GENTLE = ['strides', 'rolling', 'play', 'hill_strides', 'lively']
const GENTLE_NO_STRIDES = ['rolling', 'lively', 'easy']
const GENTLE_LONG = ['long', 'long_rolling', 'long_lively']

const themeOf = (phase, group) => THEMES[phase] ?? RACE_THEMES[group ?? '10']?.[phase] ?? THEMES.base

/** Where on its progression a runner starts each workout. */
const FIRST_STEP = { beginner: 0, novice: 0, intermediate: 1, advanced: 2 }

/** Most hard running in one session: a share of the week, with a floor for small weeks. */
const HARD_CAP = {
  cruise: [0.15, 4.5], tempo: [0.15, 4.5], fartlek: [0.12, 4], vo2: [0.1, 3.6], hills: [0.08, 3], reps: [0.07, 2.4],
  race_pace: [0.2, 6], progression: [0.18, 5], sharpen: [0.1, 3],
}

function buildSession(o, weekKm) {
  let d = sessionDay(o)
  const cap = HARD_CAP[d.kind]
  if (!cap) return d
  // With two or three runs a week the one hard run may hold more (FIRST: 5-8 km of tempo).
  const few = o.runs <= 3 && ['cruise', 'tempo', 'vo2', 'race_pace'].includes(d.kind) ? 1.35 : 1
  const max = Math.max(cap[0] * weekKm, cap[1] * few)
  for (let s = d.step - 1; s >= 0 && d.hard_km > max; s--) d = sessionDay({ ...o, step: s })
  return d
}

// ---------------------------------------------------------------------------
// 3. Roles
// ---------------------------------------------------------------------------

/** Quality days a week can carry; one run a week is the long run, whatever it holds. */
const qualityCount = ({ days, tier, phase, age, group, injuryFree }) =>
  days <= 1 ? 0 : qualityCap({ level: tier, phase, age, runDays: days, injuryFree, marathon: group === 'marathon' })

const cyc = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 7 - d) }

/**
 * Which weekday carries what. The long run takes the weekend; quality goes as
 * far from it and from the other quality day as the week allows.
 */
export function placeRoles(runDays, wantQuality, gap) {
  const long = ['Sunday', 'Saturday'].find((d) => runDays.includes(d)) ?? runDays[runDays.length - 1]
  const others = runDays.filter((d) => d !== long)
  const spread = (set) => {
    const all = [...set, long].map(idx)
    let min = 9
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) min = Math.min(min, cyc(all[i], all[j]))
    return min
  }
  for (let n = Math.min(wantQuality, others.length); n >= 1; n--) {
    const sets = n === 1 ? others.map((d) => [d]) : others.flatMap((a, i) => others.slice(i + 1).map((b) => [a, b]))
    const best = sets.map((s) => ({ s, m: spread(s) })).filter((x) => x.m >= Math.min(gap, 3)).sort((a, b) => b.m - a.m)[0]
    if (best) return { long, quality: best.s, easy: others.filter((d) => !best.s.includes(d)), squeezed: false }
  }
  // Nowhere to put a hard day clear of the long run (weekend-only runners).
  const relaxed = others.slice().sort((a, b) => cyc(idx(b), idx(long)) - cyc(idx(a), idx(long)))[0]
  const clear = relaxed && cyc(idx(relaxed), idx(long)) >= 2
  return {
    long, quality: relaxed ? [relaxed] : [], easy: others.filter((d) => d !== relaxed),
    squeezed: Boolean(relaxed) && !clear,
  }
}

/** Split `total` km by weight into whole kilometres between lo and each cap. */
function share(total, items) {
  const out = items.map((x) => x.lo)
  let left = Math.round(total) - out.reduce((a, b) => a + b, 0)
  const weight = items.reduce((s, x) => s + x.w, 0)
  while (left > 0) {
    let best = -1
    let need = -Infinity
    items.forEach((x, i) => {
      if (out[i] >= x.hi) return
      const n = (total * x.w) / weight - out[i]
      if (n > need) { need = n; best = i }
    })
    if (best === -1) break
    out[best]++
    left--
  }
  return out
}

// ---------------------------------------------------------------------------
// The season
// ---------------------------------------------------------------------------

/**
 * Where the long run would start to crowd out the rest of the week. Wide on
 * purpose (Higdon's novices run 45-50%); a race of 21 km or more gets more.
 */
const LONG_SHARE = { 3: 0.5, 4: 0.42, 5: 0.37, 6: 0.32 }

/** The long run (and week) held between races, as a share of the peak. */
const STANDING_LONG = { 5: 0.85, 10: 0.85, half: 0.78, marathon: 0.72 }
/** Growth per loading week on the way there: well inside the 10% single-run limit. */
const LONG_CLIMB_KM = 0.6
const WEEK_CLIMB = 0.045

const TEST_KM = { base: 5, strength: 5, speed: 5, threshold: 10 }
const TUNE_UP = { 5: 3, 10: 5, half: 10, marathon: 21 }
/** A half marathon as a tune-up is for those with the week to carry it; others race 10 km. */
const tuneUpKm = (group, tier, runs) =>
  group === 'marathon' && (runs <= 3 || tier !== 'advanced') ? 10 : TUNE_UP[group]
const MILESTONES = [5, 10, 15, 20, 25, 30]

/**
 * @param {object} o
 * @param {number}   o.totalWeeks
 * @param {string}   o.mode         'race' | 'steady' (one phase, growing) | 'maintain' | 'speed'
 * @param {string}   [o.phase]      phase name of a steady plan
 * @param {number|null} o.raceKm
 * @param {{day: string, walkBreaks: boolean}|null} o.race - null: no race day
 * @param {boolean}  [o.goalDay]    end an undated distance plan with its own day
 * @param {string[]} o.runDays
 * @param {object}   o.paces
 * @param {number|null} o.age, o.hrAge
 * @param {string}   o.level        experience_level
 * @param {boolean}  [o.injuryFree]
 * @param {object}   o.limits
 * @param {number}   o.startWeekly, o.startLong, o.currentWeekly
 * @param {number}   o.longMaxKm
 * @param {object}   o.taper        taperFor()
 * @param {number}   [o.qualityFrom]  first week (0-based) with hard sessions; Infinity: never
 * @param {boolean}  [o.settling]     not settled into regular running yet (assess.js)
 * @param {boolean}  [o.newer]        less than two years of running, below intermediate
 * @param {boolean}  [o.shortRuns]    their own longest run is under 6 km
 * @param {number}   [o.returnWeeks]
 * @param {boolean}  [o.strides]    false: no pick-ups at all
 * @param {boolean}  [o.keepDays]   a habit: every chosen day, every week, however short
 * @param {boolean}  [o.testsAtEnds] a 5 km test in the first and last week
 * @param {number}   [o.peakWeekly], [o.peakLong] - targets of steady plans
 * @param {Function} o.intentFor
 */
export function buildSeason(o) {
  const L = { ...DEFAULT_LOAD, ...(o.limits || {}) }
  const every = L.recoveryEvery
  const tier = tierOf(o.level)
  const group = raceGroup(o.raceKm)
  const marathon = group === 'marathon'
  const gap = Math.max(2, hardGapDays(L.hardGapHours ?? 48))
  // Hard running that would start in the last two months before a race is not
  // worth starting: there is no time to learn it.
  const wait = o.qualityFrom ?? 0
  const late = (wait > 4 || (o.settling && wait > 0 && Boolean(o.race || o.goalDay))) && o.totalWeeks - wait < 8 && !(o.returnWeeks > 0)
  // One short run a week is too little to carry anything hard.
  const thin = o.runDays.length === 1 && (o.startLong ?? 0) < 8
  const qualityFrom = late || thin ? Infinity : o.qualityFrom ?? 0
  const ends = Boolean(o.race || o.goalDay)
  // Never more than a quarter of a short plan.
  const taperWeeks = ends ? Math.max(1, Math.min(o.taper?.weeks ?? 1, Math.round(o.totalWeeks / 5))) : 0

  const blocks = o.mode === 'race'
    ? planBlocks({ totalWeeks: o.totalWeeks, raceKm: o.raceKm, taperWeeks, every, tier, returnWeeks: o.returnWeeks })
    : o.mode === 'speed'
      ? splitRaceBlock(o.totalWeeks, { withBase: true })
      : [
          ...(o.returnWeeks ? [{ phase: 'return', weeks: Math.min(o.returnWeeks, o.totalWeeks) }] : []),
          { phase: o.phase ?? 'consistency', weeks: o.totalWeeks - Math.min(o.returnWeeks ?? 0, o.totalWeeks) },
        ].filter((b) => b.weeks > 0)
  const plan = expand(blocks, { every, marathon, lastIsLoading: o.mode === 'steady' })
  const total = plan.length
  const raceWeek = o.race ? total - 1 : -1
  const loading = plan.filter((w) => !w.recovery && w.phase !== 'taper').length

  // --- where it is going -------------------------------------------------------
  const startLong = Math.max(3, Math.min(o.startLong || Math.round(o.startWeekly * 0.35), o.longMaxKm))
  const target = o.mode === 'race' || o.mode === 'speed'
    ? seasonTargets({
        raceKm: o.raceKm ?? 5, tier: tier === 'beginner' && total >= 40 ? 'novice' : tier,
        currentWeekly: o.currentWeekly, currentLong: startLong, loadingWeeks: loading,
        longMaxKm: o.longMaxKm, weeklyMaxKm: L.weeklyMaxKm,
      })
    : { weekly: Math.min(o.peakWeekly, L.weeklyMaxKm ?? Infinity), long: Math.min(o.peakLong, o.longMaxKm) }
  // Most of a year leaves room for one more step in the long run (Fokkema 2020:
  // longer long runs, faster half marathons, no more injuries).
  if (o.mode === 'race' && total >= 36 && !marathon && tier !== 'beginner') {
    target.long = Math.min(o.longMaxKm, target.long + (group === '5' ? 2 : 1))
    if (group !== 'half') target.weekly = Math.min(L.weeklyMaxKm ?? Infinity, Math.round(target.weekly * 1.1))
  }
  // A half marathon asks for time on the feet, not for a distance: about two hours
  // before the last step, which is 16-17 km for slow runners (Higdon's novices: 16 km).
  // With most of a year to get there a slow runner may add a quarter of an hour.
  if (o.mode === 'race' && group === 'half') target.long = Math.min(target.long, Math.max(16, Math.round((total >= 36 ? 135 : 120) / o.paces.easy)))
  // One run a week has nothing beside it: half a kilometre a week is plenty.
  if (o.runDays.length === 1) target.long = Math.min(target.long, Math.round(startLong + 0.5 * loading))
  // From 50 on the peak is a little lower, the lighter weeks do the rest.
  const ageFactor = (o.age ?? 0) >= 60 ? 0.92 : (o.age ?? 0) >= 50 ? 0.95 : 1
  // Marathon peaks are published for five or six runs; three or four carry a little less.
  const daysFactor = marathon && o.runDays.length <= 4 && tier !== 'beginner' ? 0.94 : 1
  if (o.mode === 'race') target.weekly = Math.max(o.startWeekly, Math.round(target.weekly * ageFactor * daysFactor))
  target.long = Math.max(startLong, target.long)
  // A long run held short by the clock (slow marathoners) is not made up for
  // with ever more midweek kilometres.
  if (marathon && o.mode === 'race' && target.long < 28) target.weekly = Math.max(o.startWeekly, Math.min(target.weekly, Math.round(target.long * 2.2)))
  const lead = blocks.reduce((s, b) => s + (b.cycle || b.phase === 'return' ? b.weeks : 0), 0)
  // Cycles before the race block. A long run that the runner can already build
  // to in three or four months is not spread over a year: it climbs at an
  // ordinary coaching pace to a "standing" long run, holds there in waves while
  // the cycles change what the hard day does, and the race block adds the rest
  // (DECISIONS.md P6; Higdon HM3: 10 to 16 km in 11 weeks; his base plan holds).
  // Whoever starts below 40% of the peak has further to go and climbs more slowly: no plateau, every cycle
  // goes on where the last one stopped, up to nine tenths of the peak (DECISIONS.md P8).
  const slowClimb = lead >= 16 && startLong <= 0.4 * target.long && o.raceKm > 15 && o.runDays.length > 1
  const standing = slowClimb ? 0.9 : STANDING_LONG[group ?? '10']
  const mid = lead && o.mode === 'race'
    ? {
        long: Math.max(startLong, Math.min(target.long, Math.max(standing * target.long, lerp(startLong, target.long, 0.5)))),
        weekly: Math.max(o.startWeekly, Math.min(target.weekly, Math.max(standing * target.weekly, lerp(o.startWeekly, target.weekly, 0.5)))),
      }
    : null
  const pace = (tier === 'beginner' ? 0.7 : 1) * ((o.age ?? 0) >= 60 ? 0.8 : 1)
  const end = total - taperWeeks // first taper week
  // A one-week taper is short: the week before it is already lighter, so the
  // longest run is about two weeks out (taperFor: preTaperLong).
  // Always: a new longest run or the biggest week a week before the race brings
  // nothing that race day could still use, only tired legs (Bosquet 2007).
  const easeWeek = ends && taperWeeks === 1 && end >= 2 && !plan[end - 1].recovery ? end - 1 : -1
  const lastLoading = plan.reduce((m, w, i) => (i < end && !w.recovery && i !== easeWeek ? i : m), 0)
  const trend = (i, key, from) => {
    const to = target[key]
    if (o.mode === 'maintain') return to
    if (mid && i < lead) {
      const evenly = lerp(from, mid[key], (i / Math.max(1, lead - 1)) ** 0.85)
      if (o.runDays.length === 1 || slowClimb) return evenly // one run: the run itself changes, not its length
      const done = plan.slice(0, i).filter((w) => !w.recovery && w.phase !== 'return').length
      const climb = key === 'long' ? from + LONG_CLIMB_KM * pace * done : from * (1 + WEEK_CLIMB * pace) ** done
      // With months to spare every cycle stands a step higher than the one
      // before; the race block then starts a little lower and builds past it.
      const rise = lead >= 16 ? (key === 'long' ? [0.9, 1.13] : [0.93, 1.06]) : [0.95, 1]
      return Math.max(Math.min(evenly, mid[key]), Math.min(climb, to * 0.94, mid[key] * lerp(...rise, i / Math.max(1, lead - 1))))
    }
    // A marathon long run held short by the clock gets there early and comes back
    // there several times: the only way left to practise the last hours.
    const soon = key === 'long' && marathon && to < 28 && o.mode === 'race' ? 0.6 : 1
    if (mid) return lerp(mid[key], to, (i - lead + 1) / Math.max(1, (lastLoading - lead + 1) * soon))
    return lerp(from, to, i / Math.max(1, lastLoading * soon))
  }
  // Waves: each loading rhythm starts a little under the line and ends on it.
  const wave = (i) => {
    if (i === lastLoading || i === 0) return 1
    let up = 0
    for (let j = i - 1; j >= 0 && !plan[j].recovery; j--) up++
    return [0.93, 0.97, 1, 1][Math.min(up, 3)]
  }
  // Marathon block: a big long run every other week, the last one before the taper.
  const bigLong = new Set()
  if (marathon) {
    for (let i = lastLoading, big = true; i >= lead; i--) {
      if (plan[i].recovery) { big = true; continue }
      if (big) bigLong.add(i)
      big = !big
    }
  }

  // --- week by week ---------------------------------------------------------------
  const weeks = []
  const longs = [] // longest training run of each week
  const volumes = [] // loading weeks
  // Speed is new to them: it starts by feel, not by the watch.
  let afterHalf = -1 // the week after a half marathon tune-up is easy
  const lateStart = qualityFrom > 0 && Number.isFinite(qualityFrom)
  let firstHard = 0
  let joined = 0 // most run days a loading week has had
  const steps = {} // appearances of each workout
  const turn = {} // rotation counters
  const reached = new Set(MILESTONES.filter((m) => m <= startLong))
  const usualMin = Math.max(tier === 'beginner' ? 2 : 3, Math.round(20 / o.paces.easy))
  const next = (key, list) => { const i = turn[key] ?? 0; turn[key] = i + 1; return list[i % list.length] }
  const step = (kind) => {
    const n = steps[kind] ?? FIRST_STEP[tier]
    steps[kind] = n + 1
    return n
  }
  const last = {} // the step each workout was last run at
  // Up to ten weeks to the race: goal pace every other loading week from the
  // second on, for whoever may run hard at all (specific work first; docs/PLAN-QUALITY.md).
  const short = o.mode === 'race' && total <= 10 && ends && tier !== 'beginner' && o.runDays.length > 1 && !(qualityFrom > 0)
  let lastRacePace = -1
  const make = (day, kind, distance, weekKm, opts = {}) => {
    const spec = { day, kind, km: distance, step: opts.step ?? step(kind), paces: o.paces, age: o.hrAge, raceKm: o.raceKm, runs: o.runDays.length }
    let d = buildSession(spec, weekKm)
    // At the ceiling of what the week can carry the set changes shape instead of repeating.
    if (opts.step === undefined && HARD_CAP[d.kind] && d.step > 0 && d.step === last[d.kind]) d = buildSession({ ...spec, step: d.step - 1 }, weekKm)
    if (HARD_CAP[d.kind]) last[d.kind] = d.step
    return d
  }

  /** One run a week: the run itself has to change. */
  const onlyRun = (w, taper, hard, theme) => {
    if (w.recovery || taper) return next('onlyEasy', ['long', 'strides', 'rolling'])
    if (!hard) return next('only', ['long', 'long_rolling', 'strides', 'long_lively', 'play', 'hill_strides'])
    const k = turn.only ?? 0
    turn.only = k + 1
    return k % 2 ? next(`only:${w.phase}`, theme.single) : next('onlyLong', ['long_rolling', 'long_steady', 'long', 'long_lively'])
  }

  /** The wanted workout, or the next one of the block that fits this distance. */
  const makeQuality = (day, kinds, distance, weekKm, opts) => {
    for (const kind of kinds) {
      const before = steps[kind]
      const d = make(day, kind, distance, weekKm, opts)
      if (d.kind === kind) return d
      if (before === undefined) delete steps[kind]
      else steps[kind] = before
    }
    return make(day, 'strides', distance, weekKm)
  }

  for (let i = 0; i < total; i++) {
    const w = plan[i]
    const n = o.runDays.length
    const taper = w.phase === 'taper'
    const isRace = i === raceWeek
    const hardOk = i >= qualityFrom && w.phase !== 'return' && i !== afterHalf
    const recent = Math.max(0, ...longs.slice(-4), i < 4 ? startLong : 0)
    const longLimit = Math.min(o.longMaxKm, i === 0 ? startLong : Math.max(recent, nextLongRun(recent)))
    // The same limit for every run of the week, not only the long one.
    const runMax = Math.max(3, Math.floor(longLimit))
    const easyMin = Math.min(usualMin, runMax)
    const refWeek = Math.max(0, ...volumes.slice(-4), volumes.length < 4 ? o.startWeekly : 0)
    const weekLimit = Math.min(L.weeklyMaxKm ?? Infinity, volumes.length ? nextWeeklyLoad(refWeek, 'distance', L) : Math.max(o.startWeekly, 3))
    const top = [...volumes].sort((a, b) => b - a).slice(0, 3)
    const peakRef = top.length ? top.reduce((a, b) => a + b, 0) / top.length : o.startWeekly
    const peakLong = Math.max(startLong, ...longs)
    // Short of time: the long run builds every week until it is long enough to alternate.
    const behind = peakLong < 26 && longLimit < trend(i, 'long', startLong)

    if (isRace) {
      weeks.push(raceWeekOf(o, { i, w, factor: o.taper.factors[o.taper.factors.length - 1], peakRef, peakLong, hardOk, easyMin, make, before: weeks.at(-1) }))
      continue
    }

    // -- sizes -----------------------------------------------------------------------
    const lineLong = trend(i, 'long', startLong)
    const lineWeek = trend(i, 'weekly', o.startWeekly)
    let long
    let week
    if (taper) {
      const t = i - end + (o.taper.factors.length - taperWeeks)
      long = Math.max(3, Math.round(peakLong * (o.taper.longFactors[t] ?? 0.5)))
      week = Math.round(peakRef * o.taper.factors[t])
    } else if (w.recovery) {
      long = Math.max(3, Math.round(lineLong * L.recoveryLongFactor))
      week = Math.round((volumes.length ? volumes[volumes.length - 1] : o.startWeekly) * L.recoveryFactor)
    } else {
      const swing = o.mode === 'maintain' ? [1, 0.85, 0.94][i % 3] : wave(i)
      long = Math.round(lineLong * (marathon && i >= lead && lineLong > 18 && !behind ? (bigLong.has(i) && i !== afterHalf ? 1 : 0.72) : swing))
      week = Math.round(lineWeek * (o.mode === 'maintain' ? [1, 0.96, 0.98][i % 3] : wave(i)))
      if (i === easeWeek) {
        long = Math.min(long, Math.round(peakLong * (o.taper.preTaperLong ?? 0.8)), Math.max(3, longs.at(-1) - 1))
        week = Math.round(Math.min(week, volumes.at(-1) ?? week) * 0.82)
      }
    }
    long = clamp(Math.min(long, longLimit), Math.min(3, longLimit), Infinity)
    if (n === 1) week = long
    week = Math.min(week, weekLimit)
    if (o.keepDays && n > 1) {
      week = Math.max(week, Math.min(weekLimit, Math.max(o.currentWeekly, week), easyMin * n + (w.recovery ? 0 : 1)))
      long = Math.min(long, Math.max(3, week - easyMin * (n - 1)))
    }
    // With three runs or more the long run stays in proportion to the week.
    const inProportion = marathon ? (n <= 4 ? 0.57 : 0.53) : LONG_SHARE[clamp(Math.floor(week / 6), 3, Math.min(n, 6))] + (group === 'half' ? 0.04 : 0)
    if (n >= 3 && !taper) long = Math.min(long, Math.max(Math.round(week * inProportion), Math.min(4, long)))
    if (n > 1) long = Math.min(long, Math.max(3, week - easyMin))
    // Three runs before a marathon: 13 km midweek and an easy one are the most a working week holds beside the long run.
    if (marathon && n === 3 && !taper) week = Math.min(week, long + 13 + Math.max(easyMin, Math.min(9, Math.round(long * 0.45))))
    const lineRef = Math.max(long, Math.min(lineLong, longLimit) * (w.recovery || taper ? 0.8 : 1))

    // -- roles ------------------------------------------------------------------------
    // Days join as the week grows: three real runs beat five short jogs.
    const qualityMin = hardOk && !w.recovery ? Math.min(runMax, tier === 'beginner' ? 5 : 6 + (tier === 'advanced' ? 1 : 0) + (w.phase === 'sharpen' ? (group === 'half' ? 2 : 1) : 0) + clamp(Math.floor((week - 30) / 10), 0, 3), Math.max(easyMin, week - long)) : easyMin
    // A day that has joined stays: a runner's week does not change shape back and forth.
    const joinAt = Math.max(easyMin, 3)
    // From the fourth run on, each one has to be worth lacing up for.
    const room = Math.max(Math.min(3, 1 + Math.floor((week - long) / joinAt)), 1 + Math.floor((week - long) / Math.max(joinAt, 4)))
    // Short runs only (longest under 6 km): what two runs may not hold goes into a third, never into a longer one.
    const third = o.shortRuns && runMax < 6 && n > 2 && !w.recovery && !taper && room < 3 && week - long > easyMin && long + 2 * easyMin <= Math.max(weekLimit, o.currentWeekly ?? 0)
    const count = n === 1 ? 1 : third ? 3 : o.keepDays && week >= easyMin * n ? n : clamp(!w.recovery && !taper ? Math.max(room, Math.min(joined, 1 + Math.ceil((week - long) / Math.max(joinAt, 4)))) : room, 2, n)
    if (!w.recovery && !taper) joined = Math.max(joined, count)
    const days = count === n ? o.runDays : fewerDays(o.runDays, count)
    // Three runs before a marathon: beside a big long run one hard day is enough.
    // And beside an easy one too: three big runs a week leave no room for two hard ones.
    const spare = marathon && count === 3 ? 1 : Infinity
    const wantQ = hardOk && !w.recovery ? Math.min(spare, qualityCount({ days: count, tier, phase: w.phase, age: o.age, group, injuryFree: o.injuryFree })) : Math.min(1, count - 1)
    const roles = placeRoles(days, taper ? Math.min(1, wantQ) : wantQ, gap)
    // Weekend-only: the hard day changes sides from week to week.
    const loadingPair = roles.squeezed && hardOk && !w.recovery && !taper
    const swap = loadingPair && ((turn.squeeze = (turn.squeeze ?? 0) + 1) % 2 === 0 || i === lastLoading)
    // Two days in a row: after a hard Saturday the Sunday run is shorter, before a long Sunday the Saturday is.
    if (loadingPair && !swap) long = Math.max(Math.min(long, 6), Math.round(long * 0.75))
    const easyRoles = easyKinds(roles, count)
    const cap = (f) => Math.max(easyMin, Math.min(long, Math.floor(lineRef * f)))
    const twoRuns = count === 2
    const items = [
      ...roles.quality.map(() => ({ w: twoRuns ? 1 : count === 3 ? 2 : 1.35, lo: Math.min(qualityMin, Math.max(easyMin, Math.floor((week - long - easyRoles.length * easyMin) / roles.quality.length))), hi: Math.min(runMax, marathon && count === 3 ? 13 : 16, Math.max(cap(count === 3 ? 0.9 : 0.8), qualityMin, hardOk && !w.recovery ? Math.min(6, lineRef) : 0)) })),
      ...easyRoles.map((r) => ({ w: { medium: 1.4, easy: 1, recovery: 0.6 }[r.role], lo: easyMin, hi: cap(r.role === 'medium' ? 0.85 : r.role === 'recovery' ? 0.5 : 0.75) })),
    ]
    const wanted = twoRuns ? Math.min(week - long, Math.max(easyMin, Math.round(lineRef * (w.recovery ? 0.5 : (swap ? 0.45 : lerp(0.78, 0.62, (lineRef - 6) / 10)))))) : week - long
    const sizes = share(Math.max(wanted, items.length * easyMin), items)
    // Little time to the race: the run at goal pace gets the kilometre, not the second hard one.
    if (short && i > (total <= 5 ? 0 : 2) && i !== easeWeek && hardOk && !w.recovery && roles.quality.length > 1 && sizes[1] >= 6 && sizes[0] === sizes[1] && sizes[0] < runMax) { sizes[0]++; sizes[1]-- }
    // Fast 200s on day one need a proper warm-up: a kilometre more, still under what the runner is used to.
    if (short && i === 0 && hardOk && roles.quality.length && sizes[0] < Math.min(6, runMax) && long + sizes.reduce((a, b) => a + b, 0) < o.currentWeekly) sizes[0]++
    const weekKm = long + sizes.reduce((a, b) => a + b, 0)

    // -- sessions ----------------------------------------------------------------------
    const out = new Map()
    const theme = themeOf(w.phase, group)
    const gentle = o.keepDays && count > 2 ? ['rolling', 'lively'] : o.strides === false ? GENTLE_NO_STRIDES : GENTLE
    let hardLong = false
    const longKind = () => {
      if (n === 1 && o.strides !== false) return onlyRun(w, taper, hardOk && tier !== 'beginner', theme)
      if (o.strides === false) return next('longEasy', ['long', 'long_rolling'])
      if (!hardOk || w.recovery || taper) return taper ? 'long' : w.recovery ? next('longLighter', ['long', 'long', 'long_rolling']) : next('longGentle', GENTLE_LONG)
      if (roles.squeezed) return swap ? next(`long:${w.phase}`, theme.long.includes('long_race') ? ['long_race', 'long_steady'] : ['long_steady']) : 'long'
      if (marathon && i >= lead && !bigLong.has(i) && !behind) return 'long'
      const kind = next(`long:${w.phase}`, theme.long)
      // Newly settled: one hard session a week is enough to begin with.
      if (o.newer && i < 2 && ['long_steady', 'long_race'].includes(kind)) return 'long_lively'
      // Teenagers get their hard work once a week, never inside the long run.
      return (tier === 'beginner' || (o.age ?? 99) < 18) && kind.startsWith('long_') && kind !== 'long_rolling' ? 'long_lively' : kind
    }
    let lk = longKind()
    // Whoever will walk part of a long race practises it (Galloway: the breaks start in the first minutes).
    if (o.race && o.raceKm > 15 && !w.recovery && !taper && long >= 8 &&
      ((o.race.walkBreaks && i % 2 === 1) || (marathon && target.long < 0.65 * o.raceKm && lk === 'long' && long >= 15))) lk = 'long_walk'
    const newMilestone = MILESTONES.filter((m) => long === m || (long > m && !reached.has(m))).pop()
    if (newMilestone && !reached.has(newMilestone) && !w.recovery && !taper) {
      MILESTONES.filter((m) => m <= newMilestone).forEach((m) => reached.add(m))
      out.set(roles.long, make(roles.long, long === newMilestone ? 'milestone' : lk, long, weekKm))
    } else {
      out.set(roles.long, make(roles.long, long < 4 ? 'long' : lk, long, weekKm))
    }
    hardLong = out.get(roles.long).hard_km > 0

    roles.quality.forEach((day, q) => {
      let kind
      const dist = sizes[q]
      if (!hardOk) kind = w.recovery || taper ? (o.keepDays && count > 2 ? 'rolling' : o.strides === false ? 'easy' : 'strides') : next('gentle', gentle)
      else if (firstHard < 2 && lateStart && !w.recovery && !taper) kind = ['fartlek', 'hills'][firstHard++]
      else if (w.recovery) kind = count >= 4 && tier !== 'beginner' ? 'play' : 'strides'
      else if (taper) kind = 'race_pace'
      else if (roles.squeezed) kind = swap ? 'strides' : next(`q:${w.phase}`, theme.single)
      // Two runs, and the long one holds race pace: the other one is easy.
      else if (count === 2 && lk === 'long_race') kind = 'strides'
      // Three runs a week: beside the longest run before a marathon, or one
      // that already holds race pace, the rest is easy.
      else if (marathon && count === 3 && (i === lastLoading || lk === 'long_race')) kind = 'strides'
      else if (roles.quality.length === 1) kind = next(`q:${w.phase}`, theme.single)
      // Race pace in the long run already is the week's second hard session.
      else if (q === 1 && lk === 'long_race') kind = 'strides'
      else kind = next(`q${q}:${w.phase}`, q === 0 ? theme.a : theme.b)
      if (short && q === 0 && hardOk && !w.recovery && !taper && !swap && lk !== 'long_race' && i > 0 && (i === easeWeek || i - lastRacePace >= 2)) kind = 'race_pace'
      const others = taper && HARD_KINDS.has(kind) ? ['sharpen'] : HARD_KINDS.has(kind) ? [...(roles.quality.length === 1 ? theme.single : q === 0 ? theme.a : theme.b), 'tempo', 'fartlek', 'hills', 'vo2'].filter((k) => k !== kind && ![...out.values()].some((d) => d.kind === k)) : []
      const twice = [...out.values()].some((d) => d.kind === kind) && others.length
      out.set(day, makeQuality(day, twice ? others : [kind, ...others], dist, weekKm, kind === 'race_pace' && (taper || i === easeWeek) ? { step: clamp((steps.race_pace ?? 2) - 2, 0, marathon ? 3 : 1) } : {}))
      if (['race_pace', 'long_race'].includes(out.get(day).kind) || lk === 'long_race') lastRacePace = i
    })
    // One hard thing too many: a steady finish does not follow two quality days.
    if (hardLong && roles.quality.length >= 2 && (o.age ?? 0) >= 45) {
      out.set(roles.long, make(roles.long, 'long_lively', long, weekKm))
    }

    // Four runs or more: about three quarters of the week stays easy.
    if (count >= 4) {
      const hardShare = () => [...out.values()].reduce((sum, d) => sum + (d.hard_km || 0), 0) / weekKm
      for (const day of [...roles.quality].reverse()) {
        for (let d = out.get(day); hardShare() > 0.27 && d.step > 0 && HARD_KINDS.has(d.kind);) {
          const lighter = sessionDay({ day, kind: d.kind, km: d.distance_km, step: d.step - 1, paces: o.paces, age: o.hrAge, raceKm: o.raceKm })
          if (lighter.kind !== d.kind || lighter.step >= d.step) break
          d = lighter
          last[d.kind] = d.step
          out.set(day, d)
        }
      }
      if (hardShare() > 0.27 && hardLong) out.set(roles.long, make(roles.long, 'long_lively', long, weekKm))
    }

    const hardIdx = [...roles.quality, roles.long].map(idx)
    const taken = new Set([...out.values()].map((d) => d.kind))
    let stridesLeft = o.strides === false || (w.phase === 'return' && i < 2) || count < 3 || w.recovery ? 0 : 1
    easyRoles.forEach((r, e) => {
      const dist = sizes[roles.quality.length + e]
      // A medium-long run has to be longer than an easy one to deserve the name.
      let kind = r.role === 'medium' && dist < Math.max(7, long * 0.5) ? 'easy' : r.role
      if (kind === 'easy' && stridesLeft && hardOk && !hardIdx.includes(idx(r.day) + 1) && dist >= 3) { kind = i % 3 === 1 || taken.has('strides') ? 'rolling' : 'strides'; stridesLeft-- }
      else if (kind === 'easy' && count >= 3 && !hardOk && e === 0 && o.strides !== false && i % 2 === 1 && dist >= 3 && !taken.has('rolling')) kind = 'rolling'
      // Lighter weeks are not copies of each other either.
      else if (kind === 'easy' && w.recovery && count >= 3 && e === 0 && o.strides !== false && (turn.lighter = (turn.lighter ?? 0) + 1) % 2 === 0) kind = 'rolling'
      out.set(r.day, make(r.day, kind, dist, weekKm, kind === 'strides' ? { step: Math.min(3, 1 + Math.floor(i / 6)) } : {}))
    })

    // -- tests and tune-ups ----------------------------------------------------------------
    const testKm = testFor(o, { i, w, plan, total, end, group, hardOk, longLimit, qualityFrom })
    let test = null
    if (testKm >= 21) afterHalf = i + 1
    if (testKm) test = putTest(out, roles, { testKm, o, longLimit, long, sizes, late: !w.cycle, week, easyMin })
    if (o.goalDay && i === total - 1) test = goalDay(out, roles, { o, hardOk })

    const list = DAYS.map((d) => out.get(d) ?? restDay(d))
    const actual = list.reduce((s, d) => s + km(d), 0)
    if (!w.recovery && !taper) volumes.push(actual)
    longs.push(Math.max(0, ...list.filter((d) => d.kind !== 'goal_day').map(km)))
    weeks.push(weekRecord(o, { i, w, list, actual, week, test }))
  }
  return { weeks: annotate(weeks, o, blocks), blocks, target }
}

/** Keep the long-run day and the days that spread best around it. */
function fewerDays(runDays, count) {
  const long = ['Sunday', 'Saturday'].find((d) => runDays.includes(d)) ?? runDays[runDays.length - 1]
  const others = runDays.filter((d) => d !== long)
  let best = null
  const walk = (start, picked) => {
    if (picked.length === count - 1) {
      const all = [...picked, long].map(idx).sort((a, b) => a - b)
      const gaps = all.map((d, k) => (k ? d - all[k - 1] : d + 7 - all[all.length - 1]))
      const score = Math.min(...gaps) * 10 - Math.max(...gaps)
      if (!best || score > best.score) best = { score, days: [...picked, long] }
      return
    }
    for (let i = start; i < others.length; i++) walk(i + 1, [...picked, others[i]])
  }
  walk(0, [])
  return DAYS.filter((d) => best.days.includes(d))
}

/** Easy days get their own jobs: a medium-long run, a recovery jog, easy runs. */
function easyKinds(roles, count) {
  const hard = [...roles.quality, roles.long].map(idx)
  const list = roles.easy.map((day) => ({ day, role: 'easy' }))
  if (count >= 4 && list.length) {
    // Not right before the long run, not right after a hard day if avoidable.
    const cost = (r) =>
      (cyc(idx(r.day), idx(roles.long)) === 1 ? 4 : 0) +
      (hard.includes((idx(r.day) + 6) % 7) ? 2 : 0) + (hard.includes((idx(r.day) + 1) % 7) ? 1 : 0)
    const pick = [...list].sort((a, b) => cost(a) - cost(b))[0]
    if (cost(pick) < 4) pick.role = 'medium'
  }
  if (count >= 5) {
    const after = list.find((r) => r.role === 'easy' && hard.includes((idx(r.day) + 6) % 7))
    if (after) after.role = 'recovery'
  }
  return list
}

/** The test this week holds, in km, or null. */
function testFor(o, { i, w, plan, total, end, group, hardOk, longLimit, qualityFrom }) {
  if (o.testsAtEnds) return i === 0 || i === total - 1 ? 5 : null
  if (o.mode !== 'race' || !hardOk || !w.recovery) return null
  if (qualityFrom > 0 && i < qualityFrom + 2) return null // first learn to run hard
  const fits = (km) => (km <= longLimit && (km < 10 || o.runDays.length > 1 && longLimit >= 12.5) ? km : km > 10 && longLimit >= 10 ? 10 : longLimit >= 5 ? 5 : null)
  // The end of a development cycle.
  if (w.cycle && w.week === w.weeks - 1) {
    // With one run a week a test costs the only run: after the base and before the race block.
    if (o.runDays.length === 1 && (w.phase === 'strength' || w.phase === 'speed')) return null
    return fits(TEST_KM[w.phase] ?? 5)
  }
  // Long races without cycles: threshold and race pace should not wait until week 10-14 for a real number.
  // A short test in the first lighter week from the fourth on sets the paces (DECISIONS.md P8).
  if (!w.cycle && !plan.some((x) => x.cycle) && (group === 'half' || group === 'marathon') && total - i >= 12 && i >= 3 &&
    !plan.slice(3, i).some((x) => x.recovery)) return fits(5)
  // The last lighter week of a race block: a tune-up, two to six weeks out.
  const later = plan.slice(i + 1, end).some((x) => x.recovery)
  const out = total - 1 - i
  if (!w.cycle && !later && out >= 3 && out <= 7 && total >= 8) return fits(tuneUpKm(group, tierOf(o.level), o.runDays.length))
  return null
}

function putTest(out, roles, { testKm, o, longLimit, long, sizes, late: test10Done, week, easyMin }) {
  const onLong = testKm >= 10 || !roles.quality.length || roles.squeezed
  const day = onLong ? roles.long : roles.quality[0]
  const room = onLong ? Math.min(longLimit, Math.max(testKm, testKm + (testKm >= 10 ? 2 : o.runDays.length === 1 && test10Done ? 4 : 3))) : Math.max(testKm + 2, Math.min(sizes[0], testKm + 4))
  const totalKm = Math.max(testKm, Math.min(room, Math.max(longLimit, testKm)))
  out.set(day, testDay({ day, testKm, totalKm, paces: o.paces, age: o.hrAge }))
  // It is still a lighter week: what the test adds comes off the other runs.
  let over = [...out.values()].reduce((s, d) => s + km(d), 0) - week
  for (const [d, s] of [...out].filter(([d]) => d !== day).sort((a, b) => km(b[1]) - km(a[1]))) {
    // The long run stays the longest of them.
    const least = d === roles.long ? Math.max(...[...out].filter(([x]) => x !== d && x !== day).map(([, x]) => km(x)), Math.round(km(s) * 0.7)) : Math.round(km(s) * 0.7)
    const cut = Math.min(over, km(s) - Math.max(easyMin, least))
    if (cut < 1) continue
    out.set(d, sessionDay({ day: d, kind: s.kind, step: s.step ?? 0, km: km(s) - Math.floor(cut), paces: o.paces, age: o.hrAge }))
    over -= Math.floor(cut)
  }
  // The rest of the week is easy, so the legs are fresh.
  for (const [d, s] of out) {
    if (d === day) continue
    if (HARD_KINDS.has(s.kind) || s.kind === 'play') out.set(d, sessionDay({ day: d, kind: 'strides', step: 0, km: Math.max(3, Math.min(s.distance_km, onLong ? long : s.distance_km)), paces: o.paces, age: o.hrAge }))
  }
  return testKm
}

/** An undated plan ends on its own day, not in the middle of nowhere. */
function goalDay(out, roles, { o, hardOk }) {
  out.set(roles.long, testDay({
    day: roles.long, testKm: o.raceKm > 15 ? Math.floor(o.raceKm) : o.raceKm, totalKm: o.raceKm > 15 ? Math.floor(o.raceKm) : o.raceKm,
    paces: o.paces, age: o.hrAge, goalDay: true, goalPace: Boolean(hardOk && o.paces.goal && tierOf(o.level) !== 'beginner'),
  }))
  return o.raceKm
}

function raceWeekOf(o, { i, w, factor, peakRef, hardOk, easyMin, make, peakLong, before }) {
  const raceIdx = idx(o.race.day)
  const n = o.runDays.length
  // A shakeout the day before only for those who run most days anyway.
  let days = o.runDays.filter((d) => idx(d) < raceIdx && (raceIdx - idx(d) >= 2 || n >= 5))
  // Lighter than the week before, run for run (Bosquet 2007: volume keeps falling to race day).
  const lastWeek = (before?.days ?? []).filter((d) => km(d) > 0)
  // Race week never brings a day the runner has not been running.
  if (lastWeek.length > 1) days = days.slice(-(lastWeek.length - 1))
  const otherRuns = lastWeek.filter((d) => d.type !== 'long').map(km)
  const most = otherRuns.length ? Math.max(...otherRuns) : 10
  /** That day's run a week earlier: two days before the race is no time for a longer one. */
  const usual = (d) => km(lastWeek.find((x) => x.day === d) ?? { distance_km: most })
  // Weekend-only runners: a few easy kilometres the day before beat a week off.
  if (!days.length) days = o.runDays.filter((d) => idx(d) === raceIdx - 1)
  const budget = Math.round(Math.min(peakRef * factor, lastWeek.length ? lastWeek.reduce((s, d) => s + km(d), 0) * 0.85 : Infinity))
  const each = Math.max(3, easyMin)
  days = days.slice(-Math.max(1, Math.min(days.length, Math.floor(budget / each) || 1)))
  const sizes = share(Math.max(budget, days.length * each), days.map((d) => ({
    w: raceIdx - idx(d) === 1 ? 0.5 : 1, lo: raceIdx - idx(d) === 1 ? 3 : each, hi: raceIdx - idx(d) === 1 ? 4 : raceIdx - idx(d) === 2 ? Math.max(3, Math.min(5, most, usual(d))) : Math.max(each, Math.min(n >= 5 ? 10 : 8, most, raceIdx - idx(d) <= 3 ? (n >= 5 ? 8 : 6) : 10, Math.round(peakLong * 0.45))),
  })))
  const sharpDay = hardOk && !o.race.walkBreaks ? days.findLast((d) => raceIdx - idx(d) >= Math.min(lastQualityDaysBeforeRace(o.raceKm), 4)) : null
  const out = new Map()
  days.forEach((d, k) => {
    const near = raceIdx - idx(d)
    const kind = d === sharpDay && sizes[k] >= 4 ? 'sharpen' : near <= 2 ? (o.strides === false ? 'easy' : 'shakeout') : k === 0 && o.strides !== false && !hardOk ? 'strides' : 'easy'
    out.set(d, make(d, kind, sizes[k], budget, { step: 1 }))
  })
  out.set(o.race.day, raceDay(o))
  const list = DAYS.map((d) => out.get(d) ?? restDay(d))
  return weekRecord(o, { i, w, list, actual: list.reduce((s, d) => s + (d.type === 'race' ? 0 : km(d)), 0), week: budget, test: null })
}

function raceDay(o) {
  const key = o.paces.goal && !o.race.walkBreaks ? 'goal' : 'easy'
  const text = SESSION_TEXT.race
  const base = makeDay({ day: o.race.day, type: 'race', distanceKm: o.raceKm, paceKey: key, paces: o.paces, intensity: 'race' })
  const hr = heartRateFor(o.hrAge, { paceKey: key === 'goal' ? raceZoneKey(o.raceKm) : key })
  const d = { ...base, kind: 'race', hr, segments: [], is_segmented: false, purpose: text.purpose, how: text.how, why: text.why }
  if (!o.race.walkBreaks) return { ...d, duration_range: { min: Math.round(d.duration_min * 0.96), max: Math.round(d.duration_min * 1.08) } }
  const duration = Math.round(o.raceKm * o.paces.easy * 1.1)
  return {
    ...d, walk_breaks: true, pace_key: 'easy', pace: 'pogovorni tempo, s hojo po potrebi', pace_range: null, intensity: 'easy',
    duration_min: duration, duration_range: { min: Math.round(duration * 0.93), max: Math.round(duration * 1.12) },
  }
}

const HARD_TYPES = new Set(['tempo', 'interval', 'repetition', 'time_trial'])

function weekRecord(o, { i, w, list, actual, week, test }) {
  return {
    week_number: i + 1,
    phase: w.phase,
    is_recovery: Boolean(w.recovery),
    unit: 'distance',
    target_volume_km: Math.round(list.reduce((s, d) => s + km(d), 0)),
    planned_volume_km: Math.max(week, Math.round(actual)),
    intent: o.intentFor(w.phase, Boolean(w.recovery), test),
    allow_hard: list.some((d) => HARD_TYPES.has(d.type)),
    block: { index: w.block, week: w.week + 1, weeks: w.weeks },
    ...(test ? { test_km: test } : {}),
    days: list,
  }
}

function annotate(weeks, o, blocks) {
  return weeks.map((w) => ({ ...w, block: { ...w.block, count: blocks.length } }))
}
