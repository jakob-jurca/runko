import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CaretLeft } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { climb as climbOf, PLACES } from '../core/climb'
import { getClimbInput } from '../core/habit'
import { dayMonthShortSl } from '../core/dates'
import { formatDateSl } from '../core/subscription'
import { metres, t } from '../core/strings'
import { LegRidge, legOf, WeekMarks, weekLine } from '../components/Climb'
import { PlanSkeleton } from '../components/Skeletons'
import { clock } from '../web/feel'
import { track } from '../web/track'

const C = t.climb

/** /vzpon — everything the runner has gathered so far. */
export default function Vzpon() {
  const { profile } = useAuth()
  const [input, setInput] = useState(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let live = true
    setFailed(false)
    getClimbInput(profile.id).then((i) => live && setInput(i)).catch(() => live && setFailed(true))
    track(profile.id, 'climb')
    return () => { live = false }
  }, [profile.id, tries])
  const c = useMemo(() => (input ? climbOf(input) : null), [input])

  if (failed) {
    return (
      <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="leading-relaxed text-zinc-300">{C.loadFailed}</p>
        <button onClick={() => setTries((n) => n + 1)} className="btn-primary mt-6">{t.auth.retry}</button>
      </main>
    )
  }
  if (!c) return <PlanSkeleton />
  const leg = legOf(c.height)
  return (
    <main className="mx-auto max-w-xl px-5 pb-12 pt-[max(1rem,env(safe-area-inset-top))] lg:px-0 lg:pt-8">
      <Link to="/" className="inline-flex min-h-[44px] items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200"><CaretLeft size={16} /> {t.nav.home}</Link>
      <h1 className="mt-2 text-5xl leading-[0.95]">{C.pageTitle}</h1>
      <p className="display mt-5 text-5xl text-primary-light">{metres(c.height)} m</p>
      <p className="mt-2 leading-relaxed text-zinc-300">
        {c.place && `${C.now(c.place)} `}
        {c.next ? `${c.next.name}, ${metres(c.next.m)} m, je ${C.daysTo(c.daysToNext)}.`.replace(', je še', ': še') : C.top}
      </p>
      <LegRidge share={leg.share} index={leg.index} height={132} className="-mx-5 mt-3 sm:mx-0" />

      <section className="mt-9" aria-labelledby="weeks-title">
        <h2 id="weeks-title" className="display text-2xl">{C.weeksTitle}</h2>
        <dl className="mt-4 grid grid-cols-3 gap-3">
          {[['streak', c.streak], ['best', c.bestStreak], ['kept', c.keptWeeks]].map(([k, n]) => (
            <div key={k} className="flex flex-col-reverse justify-end">
              <dt className="mt-1 text-sm leading-snug text-zinc-400">{C.figures[k]}</dt>
              <dd className="display text-4xl text-zinc-50">{n}</dd>
            </div>
          ))}
        </dl>
        {c.week && (
          <div className="mt-5 rounded-card bg-surface p-4">
            <WeekMarks climb={c} />
            <p className="mt-3 text-sm text-zinc-300">{weekLine(c)}</p>
          </div>
        )}
        <WeekStrip weeks={c.weeks.slice(-16)} />
        <p className="mt-3 max-w-[60ch] leading-relaxed text-zinc-400">{C.weeksBody}</p>
      </section>

      <Places climb={c} />

      <section className="mt-10" aria-labelledby="records-title">
        <h2 id="records-title" className="display text-2xl">{C.recordsTitle}</h2>
        {c.records.length ? (
          <dl className="mt-3 divide-y divide-surface-line border-y border-surface-line">
            {c.records.map((r) => (
              <div key={r.id} className="flex items-baseline gap-3 py-3.5">
                <dt className="flex-1 text-zinc-200">{C.records[r.id]}<span className="block text-sm text-zinc-400">{formatDateSl(r.date)}</span></dt>
                <dd className="display text-2xl text-zinc-50">{r.id === 'longest' ? `${String(r.value).replace('.', ',')} km` : clock(r.value)}</dd>
              </div>
            ))}
          </dl>
        ) : <p className="mt-2 max-w-[60ch] leading-relaxed text-zinc-300">{C.recordsEmpty}</p>}
        {c.runs > 0 && <Link to="/teki" className="link">{C.totals(c.runs, c.km)}</Link>}
      </section>

      <section className="mt-10" aria-labelledby="how-title">
        <h2 id="how-title" className="display text-2xl">{C.howTitle}</h2>
        <ul className="mt-3 max-w-[60ch] space-y-2.5 leading-relaxed text-zinc-300">
          {C.how.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </main>
  )
}

const WEEK_TONES = { kept: 'h-8 bg-primary', open: 'h-5 bg-primary/40', paused: 'h-5 bg-zinc-500', missed: 'h-2 bg-zinc-700', neutral: 'h-2 bg-zinc-700' }

/** One bar per week, oldest first. */
function WeekStrip({ weeks }) {
  if (weeks.length < 3) return null
  return (
    <ol className="mt-5 flex h-8 items-end gap-1">
      {weeks.map((w) => (
        <li key={w.start} className={`max-w-[28px] flex-1 rounded-full ${WEEK_TONES[w.state]}`}>
          <span className="sr-only">{dayMonthShortSl(w.start)}: {C.weekStates[w.state]}</span>
        </li>
      ))}
    </ol>
  )
}

/** The ladder: the last places reached, the next few, the rest on request. */
function Places({ climb: c }) {
  const [all, setAll] = useState(false)
  const n = c.places.length
  const list = PLACES.map((p, i) => ({ ...p, i, date: c.places[i]?.date })).filter(({ i }) => all || (i >= n - 3 && i < n + 3)).reverse()
  return (
    <section className="mt-10" aria-labelledby="places-title">
      <h2 id="places-title" className="display text-2xl">{C.placesTitle}</h2>
      <ol className="mt-4">
        {list.map((p, row) => {
          const reached = p.i < n
          return (
            <li key={p.name} className="relative flex min-h-[56px] items-center gap-4">
              {row < list.length - 1 && <span className={`absolute left-[7px] top-1/2 h-full w-0.5 ${reached ? 'bg-primary' : 'bg-zinc-800'}`} aria-hidden />}
              <span className={`relative h-4 w-4 shrink-0 rounded-full ${reached ? 'bg-primary' : p.i === n ? 'bg-canvas ring-2 ring-inset ring-zinc-50' : 'bg-canvas ring-2 ring-inset ring-zinc-600'}`} aria-hidden />
              <span className="flex-1 py-2">
                <span className={`block font-semibold ${reached || p.i === n ? 'text-zinc-50' : 'text-zinc-400'}`}>{p.name}</span>
                {(reached || p.i === n) && <span className="block text-sm text-zinc-400">{reached ? formatDateSl(p.date) : C.daysTo(c.daysToNext)}</span>}
              </span>
              <span className={`display text-xl ${reached ? 'text-zinc-50' : 'text-zinc-400'}`}>{metres(p.m)} m</span>
            </li>
          )
        })}
      </ol>
      <button onClick={() => setAll((v) => !v)} className="link">{all ? C.showLess : C.showAll}</button>
    </section>
  )
}
