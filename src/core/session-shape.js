/**
 * session-shape.js — a session as effort over time, for the profile drawn on
 * the Today card (components/Ridge.jsx).
 *
 * Read from the segments the plan already stores, so the drawing can never
 * disagree with the text next to it. Pure: no React.
 */

/** Effort 0-1 by pace key: how high the line goes. */
const LEVEL = { easy: 0.26, long: 0.26, recovery: 0.2, marathon: 0.5, goal: 0.68, threshold: 0.7, interval: 0.88, repetition: 1 }
const WALK = 0.1
const JOG = 0.18

const num = (s) => Number(String(s).replace(',', '.'))

/** "1:30" -> 1.5, "2" with unit "min" -> 2, "30" with "s" -> 0.5, metres and km by pace. */
function toMinutes(value, unit, paceMin) {
  if (value.includes(':')) {
    const [m, s] = value.split(':').map(Number)
    return m + s / 60
  }
  const n = num(value)
  if (unit === 's') return n / 60
  if (unit === 'm') return (n / 1000) * paceMin
  if (unit === 'km') return n * paceMin
  return n
}

/** "4:29/km" -> 4.48; null when there is no pace to read. */
function paceMinutes(pace) {
  const m = /(\d+):(\d\d)/.exec(pace || '')
  return m ? Number(m[1]) + Number(m[2]) / 60 : null
}

/** "6 × 2 min pri ..." -> {n, work}; null for one continuous effort. */
function repeatsOf(segment) {
  const m = /(\d+) × (\d+(?:[:,]\d+)?) ?(min|s|km|m)\b/.exec(segment.text || '')
  if (!m) return null
  const n = Number(m[1])
  const work = toMinutes(m[2], m[3], paceMinutes(segment.pace) ?? 5)
  return n > 1 && work > 0 ? { n, work } : null
}

/**
 * @param {object} day - a plan day
 * @returns {Array<{min: number, level: number, hard: boolean}>} in order; [] for rest
 */
export function sessionShape(day) {
  if (!day || day.type === 'rest') return []
  const total = Number(day.duration_min) || (Number(day.distance_km) || 0) * 6
  if (!(total > 0)) return []

  const wr = day.walk_run
  if (wr) {
    const out = [{ min: wr.warmup_min ?? 5, level: WALK, hard: false }]
    if (wr.repeats) {
      for (let i = 0; i < wr.repeats; i++) {
        out.push({ min: wr.run_sec / 60, level: 0.5, hard: true })
        if (i < wr.repeats - 1) out.push({ min: wr.walk_sec / 60, level: WALK, hard: false })
      }
    } else out.push({ min: wr.continuous_min ?? wr.run_min_total ?? 15, level: 0.4, hard: true })
    out.push({ min: wr.cooldown_min ?? 5, level: WALK, hard: false })
    return out
  }
  if (day.type === 'walk') return [{ min: total, level: 0.2, hard: false }]
  if (day.type === 'race') return [{ min: total * 0.7, level: 0.72, hard: true }, { min: total * 0.3, level: 0.95, hard: true }]

  const segments = day.segments || []
  if (!segments.length) {
    // Rolling routes roll; everything else is one even, easy effort.
    if (/rolling/.test(day.kind || '')) {
      return [0.2, 0.36, 0.22, 0.42, 0.24, 0.38, 0.22].map((level) => ({ min: total / 7, level, hard: false }))
    }
    return [{ min: total, level: LEVEL[day.pace_key] ?? LEVEL.easy, hard: false }]
  }

  return segments.flatMap((s) => {
    const min = Number(s.duration_min) || (Number(s.distance_km) || 1) * 6
    if (s.kind !== 'main') return [{ min, level: s.kind === 'cooldown' ? 0.2 : LEVEL.easy, hard: false }]
    const reps = repeatsOf(s)
    const strides = day.variant === 'strides' || /strides/.test(day.kind || '')
    const level = strides ? 0.75 : s.pace_key === 'easy' ? 0.4 : LEVEL[s.pace_key] ?? 0.6
    if (!reps) return [{ min, level, hard: true }]
    const rest = Math.max(0.3, (min - reps.n * reps.work) / (reps.n - 1))
    return Array.from({ length: reps.n * 2 - 1 }, (_, i) =>
      i % 2 ? { min: rest, level: JOG, hard: false } : { min: Math.max(0.5, reps.work), level, hard: true })
  })
}
