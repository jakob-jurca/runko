import { Circle, Path, Rect } from 'react-native-svg'
import { sessionShape } from '../../src/core/session-shape'
import { colors } from '../lib/theme'
import Measured from './Measured'

/**
 * The ridge line: Runko's mark, used as the way the app draws effort.
 * One session is effort over minutes, a season is load over weeks. The shapes
 * are the data; nothing here is decoration.
 */
const ORANGE = colors.primary
const f = (n) => n.toFixed(1)

/** Points of a stepped effort with short slopes, so it reads as terrain. */
function terrain(blocks, width, height) {
  const total = blocks.reduce((s, b) => s + b.min, 0)
  const x = (min) => (min / total) * width
  let at = 0
  return blocks.map((b, i) => {
    const slope = Math.min(b.min * 0.22, total * 0.012)
    const from = x(at + (i ? slope : 0))
    at += b.min
    const to = x(at - (i < blocks.length - 1 ? slope : 0))
    return { ...b, from, to, y: height - b.level * height }
  })
}

/** Effort of one session over its minutes. Hard parts are filled with orange. */
export function SessionRidge({ day, done = false, height = 56 }) {
  const blocks = sessionShape(day)
  if (!blocks.length) return null
  const top = 4
  // An easy run is a low line: no empty sky above it.
  const seen = Math.ceil((height - top) * Math.max(...blocks.map((b) => b.level))) + top
  return (
    <Measured height={seen}>
      {(W) => {
        const shape = terrain(blocks, W, height - top).map((b) => ({ ...b, y: b.y + top - (height - seen) }))
        const line = shape.map((b) => `${f(b.from)},${f(b.y)} L${f(b.to)},${f(b.y)}`).join(' L')
        return (
          <>
            <Path d={`M0,${seen} L${line} L${W},${seen} Z`} fill={colors.zinc[800]} />
            {shape.map((b, i) => {
              if (!b.hard) return null
              const before = shape[i - 1]
              const after = shape[i + 1]
              const left = before ? `${f(before.to)},${seen} L${f(before.to)},${f(before.y)}` : `0,${seen}`
              const right = after ? `${f(after.from)},${f(after.y)} L${f(after.from)},${seen}` : `${W},${seen}`
              return <Path key={i} fill={ORANGE} fillOpacity={done ? 0.25 : 0.2 + b.level * 0.45} d={`M${left} L${f(b.from)},${f(b.y)} L${f(b.to)},${f(b.y)} L${right} Z`} />
            })}
            <Path d={`M${line}`} fill="none" stroke={ORANGE} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          </>
        )
      }}
    </Measured>
  )
}

/**
 * The season: load per week as one route. Behind the runner it is orange,
 * ahead of them grey; tests are marked on the line and the finish at its end.
 */
export function SeasonRidge({ weeks, currentWeek, milestones = [], focus = null, height = 120, bleed = 0, label }) {
  const n = weeks.length
  if (n < 2) return null
  const top = 26
  const base = height - 2
  const peak = Math.max(...weeks.map((w) => w.load), 1)
  const nowIdx = Math.max(0, weeks.findIndex((w) => w.week_number === currentWeek))
  return (
    <Measured height={height} label={label} bleed={bleed}>
      {(W) => {
        const pts = weeks.map((w, i) => ({ x: (i / (n - 1)) * W, y: base - (0.12 + 0.88 * (w.load / peak)) * (base - top), week: w.week_number }))
        const path = (list) => list.map((p) => `${f(p.x)},${f(p.y)}`).join(' L')
        const lit = focus ? pts.filter((p) => p.week >= focus.from && p.week <= focus.to) : []
        const now = pts[nowIdx]
        const dotX = Math.min(W - 9, Math.max(9, now.x))
        return (
          <>
            <Path d={`M0,${height} L${path(pts)} L${W},${height} Z`} fill={colors.zinc[900]} />
            {nowIdx > 0 && <Path d={`M0,${height} L${path(pts.slice(0, nowIdx + 1))} L${f(now.x)},${height} Z`} fill={ORANGE} fillOpacity={0.16} />}
            {lit.length > 1 && <Path d={`M${f(lit[0].x)},${height} L${path(lit)} L${f(lit[lit.length - 1].x)},${height} Z`} fill={colors.zinc[50]} fillOpacity={0.09} />}
            <Path d={`M${path(pts.slice(nowIdx))}`} fill="none" stroke={colors.zinc[600]} strokeWidth={2} strokeLinejoin="round" />
            {nowIdx > 0 && <Path d={`M${path(pts.slice(0, nowIdx + 1))}`} fill="none" stroke={ORANGE} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />}
            {milestones.map((m) => {
              const p = pts.find((q) => q.week === m.week)
              if (!p || m.kind === 'first') return null
              return m.kind === 'finish'
                ? <Flag key={`${m.week}f`} x={Math.min(W - 2, p.x)} top={2} bottom={p.y} />
                : <Rect key={`${m.week}t`} x={p.x - 4} y={p.y - 4} width={8} height={8} fill={m.week < currentWeek ? ORANGE : colors.zinc[400]} transform={`rotate(45 ${f(p.x)} ${f(p.y)})`} />
            })}
            <Circle cx={dotX} cy={now.y} r={6.5} fill={colors.zinc[50]} stroke={colors.canvas} strokeWidth={3} />
          </>
        )
      }}
    </Measured>
  )
}

export function Flag({ x, top, bottom }) {
  return (
    <>
      <Rect x={x - 1} y={top} width={2} height={Math.max(0, bottom - top)} fill={colors.zinc[50]} />
      <Path d={`M${x + 1},${top} L${x - 14},${top + 6} L${x + 1},${top + 12} Z`} fill={colors.zinc[50]} />
    </>
  )
}
