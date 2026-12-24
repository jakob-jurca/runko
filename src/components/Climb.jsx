import { useId } from 'react'
import { Link } from 'react-router-dom'
import { CaretRight, Check, Pause } from '@phosphor-icons/react'
import { PLACES, DAY_M } from '../core/climb'
import { addDaysISO, weekdayLongSl } from '../core/dates'
import { metres, t } from '../core/strings'
import { useTravel, note } from '../web/feel'

const C = t.climb

/**
 * The stretch between two places as terrain. Every leg has its own shape,
 * made from the place it leads to, and the runner's part of it is orange.
 */
function legPoints(index, W, H) {
  const n = 9
  const rand = (i) => {
    const v = Math.sin((index + 1) * 97.13 + i * 41.7) * 10_000
    return v - Math.floor(v)
  }
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = i / n
    const bump = i === 0 || i === n ? 0 : (rand(i) - 0.5) * 0.2
    return { x: p * W, y: H - (0.08 + 0.78 * Math.max(0, p ** 1.25 + bump)) * H }
  })
}

const yAt = (pts, x) => {
  const i = Math.max(1, pts.findIndex((p) => p.x >= x))
  const [a, b] = [pts[i - 1], pts[i]]
  return a.y + ((x - a.x) / (b.x - a.x || 1)) * (b.y - a.y)
}

/** @param {number} share 0..1 of the way  @param {number} index which place it leads to */
export function LegRidge({ share, index, height = 96, className = '' }) {
  const id = useId()
  const W = 400
  const pts = legPoints(index, W, height)
  const x = Math.min(1, Math.max(0.012, share)) * W
  const y = yAt(pts, x)
  const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L')
  const top = pts[pts.length - 1]
  return (
    <div className={`relative ${className}`} style={{ height }} aria-hidden>
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <defs><clipPath id={id}><rect x="0" y="0" width={x} height={height} /></clipPath></defs>
        <path d={`M0,${height} L${line} L${W},${height} Z`} fill="#26221E" />
        <path d={`M${line}`} fill="none" stroke="#5F564E" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <g clipPath={`url(#${id})`}>
          <path d={`M0,${height} L${line} L${W},${height} Z`} fill="#F97316" fillOpacity="0.2" />
          <path d={`M${line}`} fill="none" stroke="#F97316" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      <span className="absolute right-0 w-0.5 bg-zinc-50" style={{ top: Math.max(0, top.y - 16), height: 16 }}>
        <span className="absolute right-0 top-0 h-2.5 w-3.5 bg-zinc-50 [clip-path:polygon(0_50%,100%_0,100%_100%)]" />
      </span>
      <span className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-canvas bg-zinc-50" style={{ left: `clamp(8px, ${(x / W) * 100}%, calc(100% - 8px))`, top: y }} />
    </div>
  )
}

/** Where a height sits between two places. */
export function legOf(height) {
  const index = PLACES.findIndex((p) => p.m > height)
  if (index < 0) return { index: PLACES.length - 1, share: 1 }
  const from = PLACES[index - 1]?.m ?? 0
  return { index, share: (height - from) / (PLACES[index].m - from) }
}

const DAY_LETTERS = ['P', 'T', 'S', 'Č', 'P', 'S', 'N']

/** Seven days: by the plan (orange), still ahead (ring), not done (quiet). Never red. */
export function WeekMarks({ climb: c, className = '' }) {
  if (!c.week) return null
  return (
    <ol className={`grid grid-cols-7 gap-1 ${className}`}>
      {DAY_LETTERS.map((letter, i) => {
        const date = addDaysISO(c.week.start, i)
        const day = c.days.get(date)
        const isToday = date === c.today
        const planned = c.planned.get(date)
        const state = day ? (day.kind === 'run' || day.kind === 'extra' ? 'run' : 'rest') : date < c.today ? 'past' : 'ahead'
        return (
          <li key={date} className="flex flex-col items-center gap-1.5">
            <span className={`text-xs ${isToday ? 'font-semibold text-zinc-50' : 'text-zinc-400'}`} aria-hidden>{letter}</span>
            <span
              role="img"
              aria-label={`${weekdayLongSl(date)}: ${C.marks[state]}`}
              className={`flex h-8 w-8 items-center justify-center rounded-full ${
                state === 'run' ? 'bg-primary text-canvas' : state === 'rest' ? 'bg-primary/25 text-primary-light' : 'bg-surface-raised text-zinc-500'
              } ${isToday ? 'ring-2 ring-zinc-50 ring-offset-2 ring-offset-surface' : ''}`}
            >
              {day ? (state === 'run' ? <Check size={15} weight="bold" /> : <Pause size={13} weight="fill" />) : state === 'ahead' && planned && planned.type !== 'rest' ? <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" /> : null}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Vzpon on the Today screen: height, the next place, this week. */
export function ClimbCard({ climb: c, userId }) {
  const key = `runko_height_${userId}`
  const seen = Number(note.get(key))
  const start = seen > 0 && seen < c.height ? seen : c.height
  const shown = useTravel(start, c.height)
  if (Math.round(shown) === c.height) note.set(key, c.height)
  const leg = legOf(shown)
  return (
    <Link to="/vzpon" className="mt-8 block overflow-hidden rounded-card bg-surface transition hover:bg-surface-raised active:scale-[0.99]">
      <div className="flex items-start justify-between gap-4 p-5 pb-0">
        <div>
          <h2 className="text-sm font-semibold text-zinc-400">{C.title}</h2>
          <p className="display mt-1 text-4xl text-zinc-50">{metres(Math.round(shown))} m</p>
        </div>
        {c.next && (
          <p className="pt-0.5 text-right text-sm leading-snug text-zinc-300">
            <span className="font-semibold text-zinc-50">{c.next.name}</span>, {metres(c.next.m)} m
            <span className="block text-zinc-400">{C.daysTo(c.daysToNext)}</span>
          </p>
        )}
      </div>
      <LegRidge share={leg.share} index={leg.index} height={84} className="mt-1" />
      <div className="bg-surface-raised px-4 pb-4 pt-3">
        <WeekMarks climb={c} />
        <p className="mt-3 flex items-center justify-between gap-3 text-sm text-zinc-300">
          <span>{weekLine(c)}</span>
          <CaretRight size={16} className="shrink-0 text-zinc-400" aria-hidden />
        </p>
      </div>
    </Link>
  )
}

/** One honest sentence about the week. */
export function weekLine(c) {
  const w = c.week
  if (!w) return C.rule(DAY_M)
  if (w.state === 'paused') return C.weekPaused
  if (w.state === 'kept') return c.streak > 1 ? C.streak(c.streak) : C.weekKept
  const left = w.need - w.ran
  if (left > 0 && w.planned > 0) return C.weekLeft(left)
  return C.rule(DAY_M)
}
