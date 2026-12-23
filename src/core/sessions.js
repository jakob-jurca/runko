/**
 * sessions.js — the workout library.
 *
 * Every session a kilometre plan can hold: what it is made of, how it grows
 * from one appearance to the next (`step`), and the words that explain it.
 * planning/season.js decides WHICH session a week needs and how long the run
 * is; this file turns that into a day the card can render.
 *
 * A session always fits the distance it is given: the main set takes the
 * largest step that leaves a real warm-up and cool-down, the easy running
 * around it takes the rest. So the same function can rebuild a session after
 * its distance changed (an adapted week, a moved day).
 *
 * Progressions follow published plans (docs/PLAN-QUALITY.md): cruise intervals
 * and repetition limits after Daniels, tempo and 5 km work after Higdon.
 *
 * Pure. See ./README.md for the core rules.
 */
import { heartRateFor } from './heart-rate.js'
import { paceRange, formatPace, durationRange, racePaceFrom, PACE_LABELS } from './periodization.js'
import { SESSION_TEXT, LABELS, LINES, milestoneTitle, testTitle, goalDayTitle, longRaceNote } from './session-text.js'

const r1 = (n) => Math.round(n * 10) / 10
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

/** Jog and walk recoveries cover ground too: roughly easy pace, slower. */
const JOG = 1.25

/** Main sets by step, easiest first. */
const LADDER = {
  // [reps, seconds hard, seconds easy]
  cruise: [[3, 300, 90], [3, 360, 90], [4, 360, 90], [3, 480, 120], [4, 420, 90], [3, 600, 120], [4, 480, 120], [4, 600, 120], [3, 900, 180]],
  vo2: [[5, 120, 120], [6, 120, 120], [5, 180, 150], [6, 180, 150], [5, 240, 180], [6, 240, 180], [5, 300, 180]],
  fartlek: [[8, 60, 60], [10, 60, 60], [6, 120, 90], [12, 60, 60], [7, 120, 90], [5, 180, 90], [8, 120, 60]],
  hills: [[6, 30, 90], [8, 30, 90], [6, 45, 105], [8, 45, 105], [6, 60, 120], [8, 60, 120], [6, 90, 150], [8, 90, 150]],
  // [reps, metres, jog metres]
  reps: [[6, 200, 200], [8, 200, 200], [6, 300, 300], [6, 400, 400], [8, 400, 400], [10, 400, 400], [12, 400, 400]],
  // minutes without a break
  tempo: [12, 15, 18, 20, 22, 25, 28, 30, 35, 40],
  // [reps, seconds]
  strides: [[4, 20], [5, 20], [6, 20], [8, 20]],
  hill_strides: [[4, 10], [5, 10], [6, 10], [8, 10]],
  play: [[6, 30, 90], [6, 60, 120], [7, 60, 120], [8, 60, 90], [6, 90, 120], [8, 90, 120]],
}

/** Goal-pace sets by race distance: [reps, km, seconds easy]. */
const RACE_SETS = [
  { upTo: 7, sets: [[5, 0.6, 90], [5, 0.8, 120], [6, 0.8, 120], [5, 1, 120], [6, 1, 120]] },
  { upTo: 15, sets: [[3, 1, 90], [4, 1, 90], [5, 1, 90], [3, 2, 120], [6, 1, 75], [4, 2, 120], [3, 3, 150]] },
  { upTo: 30, sets: [[3, 1, 90], [2, 2, 120], [3, 2, 120], [2, 3, 150], [3, 3, 150], [2, 4, 180], [3, 4, 180], [2, 6, 180]] },
  { upTo: Infinity, sets: [[2, 2, 90], [2, 3, 120], [1, 8, 0], [2, 5, 120], [1, 10, 0], [1, 12, 0], [1, 14, 0], [1, 16, 0]] },
]
const raceSets = (km) => RACE_SETS.find((r) => (km || 10) <= r.upTo).sets

/** The training effort a goal pace corresponds to, for the heart-rate range. */
export const raceZoneKey = (km) => (!km || km <= 7 ? 'interval' : km <= 30 ? 'threshold' : 'marathon')

const speedText = (paces, key) => paceRange(paces[key] ?? paces.easy, key).label

function seg(kind, label, text, km, paceMin, hrKey, age, paceKey = hrKey) {
  return {
    kind, label, text, distance_km: r1(km), duration_min: Math.round(km * paceMin),
    pace: `${formatPace(paceMin)}/km`, pace_range: paceRange(paceMin, paceKey).label, pace_key: paceKey,
    hr: heartRateFor(age, { paceKey: hrKey }),
  }
}

/**
 * The largest main set, up to `step`, that fits a run of `km`: room for a real
 * warm-up and a cool-down and never more than `maxShare` of the run hard.
 */
function pick(list, step, km, size, maxShare = 0.62) {
  for (let i = Math.min(step, list.length - 1); i >= 0; i--) {
    const { main, hard } = size(list[i])
    if (km - main >= (km >= 6 ? 2.4 : 1.8) && hard <= km * maxShare) return { set: list[i], main, hard, step: i }
  }
  return null
}

const timed = (paces, key) => ([n, on, off]) => {
  const hard = (n * on) / 60 / paces[key]
  return { hard, main: hard + ((n - 1) * off) / 60 / (paces.easy * JOG) }
}

/** Warm-up, main set, cool-down around a main part of `main` km. */
function around({ km, main, mainSeg, paces, age }) {
  const left = Math.max(0.6, km - main)
  const warm = Math.max(0.5, Math.min(Math.round(left * 0.6 * 2) / 2, left - 0.5))
  const cool = Math.max(0.3, r1(left - warm))
  const easy = speedText(paces, 'easy')
  return [
    seg('warmup', LABELS.warmup, LINES.easyKm(warm, easy), warm, paces.easy, 'easy', age),
    mainSeg,
    seg('cooldown', LABELS.cooldown, LINES.cool(cool), cool, paces.easy, 'easy', age),
  ]
}

/** An easy run with something small at the end (strides, a few short hills). */
function easyPlus({ km, extraText, extraMin, paces, age }) {
  const extra = extraMin / (paces.easy * 1.1)
  const first = Math.max(1, r1(km - extra))
  return [
    seg('warmup', LABELS.easy, LINES.easyKm(first, speedText(paces, 'easy')), first, paces.easy, 'easy', age),
    { ...seg('main', LABELS.finish, extraText, Math.max(0.3, km - first), paces.easy * 1.1, 'easy', age), hr: null },
  ]
}

function lastPart({ km, part, text, paceKey, paceMin, hrKey, paces, age }) {
  const first = r1(km - part)
  return [
    seg('warmup', LABELS.easy, LINES.easyKm(first, speedText(paces, 'easy')), first, paces.easy, 'easy', age),
    seg('main', LABELS.finish, text, part, paceMin, hrKey, age, paceKey),
  ]
}

const reps3 = (kind, key, line) => (o) => {
  const p = pick(LADDER[kind], o.step, o.km, timed(o.paces, key))
  if (!p) return null
  const [n, on, off] = p.set
  const main = seg('main', LABELS.main, line(n, on, off, speedText(o.paces, key)), p.main, o.paces[key], key, o.age)
  return { hard: p.hard, step: p.step, segments: around({ ...o, main: p.main, mainSeg: { ...main, duration_min: Math.round((n * on + (n - 1) * off) / 60) } }) }
}

/** kind -> { type, paceKey, intensity, build(o) -> {hard, segments, title?, ...} | null } */
const KINDS = {
  easy: { type: 'easy' },
  recovery: { type: 'easy' },
  medium: { type: 'easy' },
  rolling: { type: 'easy' },
  shakeout: {
    type: 'easy', variant: 'strides',
    build: (o) => ({ hard: 0, segments: easyPlus({ ...o, extraText: LINES.strides(3, 15), extraMin: 4 }) }),
  },
  strides: {
    type: 'easy', variant: 'strides',
    build: (o) => {
      const [n, s] = LADDER.strides[Math.min(o.step, 3)]
      return { hard: 0, segments: easyPlus({ ...o, extraText: LINES.strides(n, s), extraMin: (n * (s + 60)) / 60 }) }
    },
  },
  hill_strides: {
    type: 'easy', variant: 'strides',
    build: (o) => {
      const [n, s] = LADDER.hill_strides[Math.min(o.step, 3)]
      return { hard: 0, segments: easyPlus({ ...o, extraText: LINES.sprintsUp(n, s), extraMin: (n * (s + 75)) / 60 }) }
    },
  },
  play: {
    type: 'easy', variant: 'fartlek',
    build: (o) => {
      const p = pick(LADDER.play, o.step, o.km, timed(o.paces, 'easy'), 0.6)
      if (!p) return null
      const [n, on, off] = p.set
      const main = seg('main', LABELS.main, LINES.play(n, on, off), p.main, o.paces.easy, 'easy', o.age)
      return { hard: 0, segments: around({ ...o, main: p.main, mainSeg: { ...main, hr: null, pace_range: null } }) }
    },
  },
  lively: {
    type: 'easy', variant: 'progression',
    build: (o) => {
      const min = clamp(8 + 2 * o.step, 8, Math.max(8, Math.round((o.km * o.paces.easy) / 3)))
      return { hard: 0, segments: lastPart({ ...o, part: r1(min / o.paces.easy), text: LINES.lively(min), paceKey: 'easy', paceMin: o.paces.easy, hrKey: 'easy' }) }
    },
  },
  progression: {
    type: 'tempo', paceKey: 'marathon', intensity: 'moderate',
    build: (o) => {
      const part = clamp(2 + o.step, 2, Math.floor(o.km * 0.5))
      if (o.km - part < 2) return null
      return { hard: part, segments: lastPart({ ...o, part, text: LINES.steady(part, speedText(o.paces, 'marathon')), paceKey: 'marathon', paceMin: o.paces.marathon, hrKey: 'marathon' }) }
    },
  },
  fartlek: {
    type: 'interval', paceKey: 'threshold', intensity: 'hard',
    build: reps3('fartlek', 'threshold', (n, on, off) => LINES.play(n, on, off)),
  },
  hills: {
    type: 'interval', paceKey: 'interval', intensity: 'hard',
    build: (o) => {
      const r = reps3('hills', 'interval', (n, on) => LINES.uphill(n, on))(o)
      // Uphill the pace on the watch means nothing: effort only.
      return r && { ...r, segments: r.segments.map((s) => (s.kind === 'main' ? { ...s, pace: 'po občutku', pace_range: null } : s)) }
    },
  },
  cruise: {
    type: 'tempo', paceKey: 'threshold', intensity: 'hard',
    build: reps3('cruise', 'threshold', (n, on, off, pace) => LINES.time(n, on, pace, off)),
  },
  vo2: {
    type: 'interval', paceKey: 'interval', intensity: 'hard',
    build: reps3('vo2', 'interval', (n, on, off, pace) => LINES.time(n, on, pace, off)),
  },
  tempo: {
    type: 'tempo', paceKey: 'threshold', intensity: 'hard',
    build: (o) => {
      const p = pick(LADDER.tempo, o.step, o.km, (min) => ({ main: min / o.paces.threshold, hard: min / o.paces.threshold }))
      if (!p) return null
      const main = seg('main', LABELS.main, LINES.minutes(p.set, speedText(o.paces, 'threshold')), p.main, o.paces.threshold, 'threshold', o.age)
      return { hard: p.hard, step: p.step, segments: around({ ...o, main: p.main, mainSeg: { ...main, duration_min: p.set } }) }
    },
  },
  reps: {
    type: 'repetition', paceKey: 'repetition', intensity: 'hard',
    build: (o) => {
      const p = pick(LADDER.reps, o.step, o.km, ([n, m, j]) => ({ hard: (n * m) / 1000, main: (n * m + (n - 1) * j) / 1000 }), 0.45)
      if (!p) return null
      const [n, m, j] = p.set
      const main = seg('main', LABELS.main, LINES.metres(n, m, speedText(o.paces, 'repetition'), j), p.main, o.paces.repetition, 'repetition', o.age)
      return {
        hard: p.hard, step: p.step,
        segments: around({ ...o, main: p.main, mainSeg: { ...main, duration_min: Math.round(p.hard * o.paces.repetition + (p.main - p.hard) * o.paces.easy * JOG) } }),
      }
    },
  },
  race_pace: {
    type: 'tempo', paceKey: 'goal', intensity: 'hard',
    build: (o) => {
      const goal = o.paces.goal ?? o.paces.threshold
      const size = ([n, k, off]) => ({ hard: n * k, main: n * k + ((n - 1) * off) / 60 / (o.paces.easy * JOG) })
      // Too short for the first set of the ladder: two kilometres still teach the pace.
      const p = pick(raceSets(o.raceKm), o.step, o.km, size, 0.75) ?? pick([[2, 1, 120]], 0, o.km, size)
      if (!p) return null
      const [n, k, off] = p.set
      const pace = paceRange(goal, 'goal').label
      const text = n === 1 ? LINES.steady(k, pace) : LINES.km(n, k, pace, off)
      const main = seg('main', LABELS.main, text, p.main, goal, raceZoneKey(o.raceKm), o.age, 'goal')
      return { hard: p.hard, step: p.step, segments: around({ ...o, main: p.main, mainSeg: main }) }
    },
  },
  sharpen: {
    type: 'interval', paceKey: 'goal', intensity: 'hard',
    build: (o) => {
      const goal = Math.min(o.paces.goal ?? o.paces.threshold, o.paces.threshold)
      const p = pick([[4, 60, 120], [5, 60, 120], [5, 90, 120], [4, 120, 120]], o.step, o.km, ([n, on, off]) => {
        const hard = (n * on) / 60 / goal
        return { hard, main: hard + ((n - 1) * off) / 60 / (o.paces.easy * JOG) }
      })
      if (!p) return null
      const [n, on, off] = p.set
      const main = seg('main', LABELS.main, LINES.time(n, on, paceRange(goal, 'goal').label, off), p.main, goal, 'threshold', o.age, 'goal')
      return { hard: p.hard, step: p.step, segments: around({ ...o, main: p.main, mainSeg: main }) }
    },
  },
  long: { type: 'long' },
  long_walk: { type: 'long' },
  // Past three hours, only after a pain-free three-hour run (planning/long-extension.js).
  long_walk_max: { type: 'long' },
  long_rolling: { type: 'long' },
  milestone: {
    type: 'long', variant: 'milestone',
    build: (o) => ({ hard: 0, segments: [], title: milestoneTitle(o.km) }),
  },
  long_lively: {
    type: 'long', variant: 'progression',
    build: (o) => {
      const min = clamp(10 + 2 * o.step, 10, 20)
      return { hard: 0, segments: lastPart({ ...o, part: r1(min / o.paces.easy), text: LINES.lively(min), paceKey: 'easy', paceMin: o.paces.easy, hrKey: 'easy' }) }
    },
  },
  long_steady: {
    type: 'long', variant: 'progression', intensity: 'moderate',
    build: (o) => {
      const part = clamp(2 + o.step, 2, Math.max(2, Math.floor(o.km * 0.35)))
      return { hard: part, segments: lastPart({ ...o, part, text: LINES.steady(part, speedText(o.paces, 'marathon')), paceKey: 'marathon', paceMin: o.paces.marathon, hrKey: 'marathon' }) }
    },
  },
  long_race: {
    type: 'long', variant: 'mp_segments', intensity: 'moderate',
    build: (o) => {
      const goal = o.paces.goal ?? o.paces.marathon
      const marathon = (o.raceKm || 0) >= 40
      const part = marathon
        ? clamp(6 + 2 * o.step, 6, Math.min(Math.floor(o.km * 0.55), Math.floor(110 / goal)))
        : clamp(4 + Math.round(1.5 * o.step), 3, Math.min(8, Math.floor(o.km * 0.4)))
      return {
        hard: part, mp_km: part, note: longRaceNote(part),
        segments: lastPart({ ...o, part, text: LINES.steady(part, paceRange(goal, 'goal').label), paceKey: 'goal', paceMin: goal, hrKey: raceZoneKey(o.raceKm) }),
      }
    },
  },
}

/** Sessions that are hard work: they need easier days around them. */
export const HARD_KINDS = new Set(['fartlek', 'hills', 'cruise', 'vo2', 'tempo', 'reps', 'race_pace', 'progression', 'sharpen'])
export const isKnownKind = (kind) => Boolean(KINDS[kind])

/**
 * One session as a stored day.
 *
 * @param {object} o
 * @param {string} o.day
 * @param {string} o.kind
 * @param {number} [o.step] - how far along its own progression the session is
 * @param {number} o.km - whole kilometres
 * @param {object} o.paces
 * @param {number|null} o.age - for heart rates
 * @param {number|null} [o.raceKm]
 * @returns {object} the day; falls back to an easy run with strides (or a plain
 *   long run) when the distance is too short for the session asked for
 */
export function sessionDay({ day, kind, step = 0, km, paces, age = null, raceKm = null }) {
  const def = KINDS[kind] ?? KINDS.easy
  const o = { km, step: Math.max(0, Math.round(step)), paces, age, raceKm }
  const built = def.build ? def.build(o) : { hard: 0, segments: [] }
  if (!built) return sessionDay({ day, kind: km >= 4 ? 'strides' : 'easy', step: 0, km, paces, age, raceKm })
  const text = SESSION_TEXT[kind] ?? SESSION_TEXT.easy
  const paceKey = def.paceKey ?? 'easy'
  const paceMin = paces[paceKey] ?? paces.easy
  const segments = built.segments
  const duration = segments.length ? segments.reduce((s, x) => s + x.duration_min, 0) : Math.round(km * paces.easy)
  const intensity = def.intensity ?? 'easy'
  return {
    day,
    type: def.type,
    kind,
    step: built.step ?? o.step,
    ...(def.variant ? { variant: def.variant } : {}),
    title: built.title ?? text.title,
    distance_km: km,
    hard_km: r1(built.hard || 0),
    duration_min: duration,
    duration_range: durationRange(duration),
    pace: `${formatPace(paceMin)}/km`,
    pace_range: paceRange(paceMin, paceKey).label,
    pace_key: paceKey,
    pace_label: PACE_LABELS[paceKey],
    intensity,
    hr: heartRateFor(age, { paceKey: paceKey === 'goal' ? raceZoneKey(raceKm) : paceKey }),
    segments,
    is_segmented: segments.length > 0,
    ...(built.note ? { note: built.note } : {}),
    ...(built.mp_km ? { mp_km: built.mp_km } : {}),
    ...(raceKm && ['race_pace', 'long_race', 'sharpen'].includes(kind) ? { race_km: raceKm } : {}),
    purpose: text.purpose,
    how: text.how,
    why: text.why,
  }
}

/**
 * A test over 5 or 10 km (a local race does just as well), or the day a plan
 * without a race date ends on. The pace is today's race pace over the distance,
 * a guide for the first kilometre: a test is run by effort.
 */
export function testDay({ day, testKm, totalKm, paces, age = null, goalDay = false, goalPace = false }) {
  const km = Math.max(Math.round(testKm), Math.round(totalKm))
  const extra = km - Math.round(testKm)
  const fast = !goalDay || goalPace
  const pace = goalDay ? (goalPace ? paces.goal : paces.easy) : racePaceFrom(paces, testKm)
  const hrKey = fast ? raceZoneKey(testKm) : 'easy'
  const warm = Math.ceil(extra * 0.6)
  const cool = extra - warm
  const easy = speedText(paces, 'easy')
  const text = SESSION_TEXT[goalDay ? 'goal_day' : 'test']
  const segments = [
    ...(warm ? [seg('warmup', LABELS.warmup, LINES.easyKm(warm, easy), warm, paces.easy, 'easy', age)] : []),
    seg('main', LABELS.test, fast ? LINES.bestEffort(testKm, paceRange(pace, 'goal').label) : LINES.steady(testKm, easy), testKm, pace, hrKey, age),
    ...(cool ? [seg('cooldown', LABELS.cooldown, LINES.cool(cool), cool, paces.easy, 'easy', age)] : []),
  ]
  const duration = segments.reduce((s, x) => s + x.duration_min, 0)
  return {
    day, type: 'time_trial', kind: goalDay ? 'goal_day' : 'test', variant: 'time_trial', trial_km: testKm,
    title: goalDay ? goalDayTitle(testKm) : testTitle(testKm),
    distance_km: km, hard_km: fast ? testKm : 0, duration_min: duration, duration_range: durationRange(duration),
    pace: `${formatPace(pace)}/km`, pace_range: null, pace_key: hrKey, intensity: fast ? 'hard' : 'easy',
    hr: heartRateFor(age, { paceKey: hrKey }), segments, is_segmented: true,
    purpose: text.purpose, how: goalDay && goalPace ? text.howFast : text.how, why: text.why,
  }
}
