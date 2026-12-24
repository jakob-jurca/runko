import { sessionShape } from '../core/session-shape'

/**
 * The ridge line: Runko's mark, used as the way the app draws effort.
 * One session is effort over minutes, a season is load over weeks. The shapes
 * are the data; nothing here is decoration.
 */

const ORANGE = '#F97316'
const GREY = '#5F564E'

/** Points of a stepped effort with short slopes, so it reads as terrain. */
function terrain(blocks, width, height) {
  const total = blocks.reduce((s, b) => s + b.min, 0)
  const x = (min) => (min / total) * width
  const y = (level) => height - level * height
  let at = 0
  return blocks.map((b, i) => {
    const slope = Math.min(b.min * 0.22, total * 0.012)
    const from = x(at + (i ? slope : 0))
    at += b.min
    const to = x(at - (i < blocks.length - 1 ? slope : 0))
    return { ...b, from, to, y: y(b.level) }
  })
}

/** Effort of one session over its minutes. Hard parts are filled with orange. */
export function SessionRidge({ day, className = '', done = false }) {
  const blocks = sessionShape(day)
  if (!blocks.length) return null
  const W = 400
  const H = 84
  const top = 5
  const shape = terrain(blocks, W, H - top).map((b) => ({ ...b, y: b.y + top }))
  const line = shape.map((b) => `${b.from.toFixed(1)},${b.y.toFixed(1)} ${b.to.toFixed(1)},${b.y.toFixed(1)}`).join(' L')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={`block w-full ${className}`} aria-hidden>
      <path d={`M0,${H} L${line} L${W},${H} Z`} fill="#2E2925" />
      {shape.map((b, i) => {
        if (!b.hard) return null
        const before = shape[i - 1]
        const after = shape[i + 1]
        const left = before ? `${before.to.toFixed(1)},${H} ${before.to.toFixed(1)},${before.y.toFixed(1)}` : `0,${H}`
        const right = after ? `${after.from.toFixed(1)},${after.y.toFixed(1)} ${after.from.toFixed(1)},${H}` : `${W},${H}`
        return (
          <path key={i} fill={ORANGE} fillOpacity={done ? 0.25 : 0.2 + b.level * 0.45}
            d={`M${left} L${b.from.toFixed(1)},${b.y.toFixed(1)} L${b.to.toFixed(1)},${b.y.toFixed(1)} L${right} Z`} />
        )
      })}
      <path d={`M${line}`} fill="none" stroke={ORANGE} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/**
 * The season: load per week as one route. Behind the runner it is orange,
 * ahead of them grey; tests are marked on the line and the finish at its end.
 *
 * @param {Array}  weeks       journey().weeks
 * @param {number} currentWeek
 * @param {Array}  [milestones]
 * @param {{from: number, to: number}} [focus]  weeks to light up (an opened stage)
 */
export function SeasonRidge({ weeks, currentWeek, milestones = [], focus = null, height = 120, className = '', label }) {
  const n = weeks.length
  if (n < 2) return null
  const W = 1000
  const top = 26
  const base = height - 2
  // Race week is tiny on paper; the finish should still stand tall.
  const peak = Math.max(...weeks.map((w) => w.load), 1)
  const x = (i) => (i / (n - 1)) * W
  const y = (load) => base - (0.12 + 0.88 * (load / peak)) * (base - top)
  const pts = weeks.map((w, i) => ({ x: x(i), y: y(w.load), week: w.week_number }))
  const nowIdx = Math.max(0, weeks.findIndex((w) => w.week_number === currentWeek))
  const path = (list) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L')
  const lit = focus ? pts.filter((p) => p.week >= focus.from && p.week <= focus.to) : []
  const now = pts[nowIdx]
  const pct = (p) => `${(p.x / W) * 100}%`
  return (
    <div className={`relative ${className}`} style={{ height }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <path d={`M0,${height} L${path(pts)} L${W},${height} Z`} fill="#1D1A17" />
        {nowIdx > 0 && <path d={`M0,${height} L${path(pts.slice(0, nowIdx + 1))} L${now.x.toFixed(1)},${height} Z`} fill={ORANGE} fillOpacity="0.16" />}
        {lit.length > 1 && (
          <path d={`M${lit[0].x.toFixed(1)},${height} L${path(lit)} L${lit[lit.length - 1].x.toFixed(1)},${height} Z`} fill="#FAF6F1" fillOpacity="0.09" />
        )}
        <path d={`M${path(pts.slice(nowIdx))}`} fill="none" stroke={GREY} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {nowIdx > 0 && <path d={`M${path(pts.slice(0, nowIdx + 1))}`} fill="none" stroke={ORANGE} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
      </svg>
      {milestones.map((m) => {
        const p = pts.find((q) => q.week === m.week)
        if (!p || m.kind === 'first') return null
        const past = m.week < currentWeek
        return m.kind === 'finish' ? (
          <span key={`${m.week}f`} className="absolute w-0.5 -translate-x-full bg-zinc-50" style={{ left: pct(p), top: 2, height: p.y - 2 }} aria-hidden>
            <span className="absolute right-0 top-0 h-3 w-4 bg-zinc-50 [clip-path:polygon(0_50%,100%_0,100%_100%)]" />
          </span>
        ) : (
          <span key={`${m.week}t`} className={`absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 ${past ? 'bg-primary' : 'bg-zinc-400'}`} style={{ left: pct(p), top: p.y }} aria-hidden />
        )
      })}
      <span className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-canvas bg-zinc-50" style={{ left: pct(now), top: now.y }} aria-hidden />
    </div>
  )
}
