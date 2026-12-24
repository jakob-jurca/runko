import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { climb as climbOf, heightAtEnd, DAY_M } from '../core/climb'
import { getClimbInput, savePrefs } from '../core/habit'
import { addDaysISO, weekdayLongSl } from '../core/dates'
import { daysBetween, planWeeks } from '../core/journey'
import { metres, t } from '../core/strings'
import { sessionSize } from '../components/WorkoutCard'
import { LegRidge, legOf } from '../components/Climb'
import { FullScreenSpinner } from '../components/Spinner'
import { buzz, useTravel } from '../web/feel'

const S = t.start

/** /zacetek — right after the first plan is built: the first metres and one choice. */
export default function Start() {
  const { profile } = useAuth()
  const [input, setInput] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    getClimbInput(profile.id).then(setInput).catch(() => setFailed(true))
  }, [profile.id])
  // Nothing to celebrate without a plan; never a dead end.
  if (failed || (input && !input.plans.length)) return <Navigate to="/" replace />
  if (!input) return <FullScreenSpinner />
  return <Ready input={input} userId={profile.id} />
}

function Ready({ input, userId }) {
  const navigate = useNavigate()
  const c = climbOf(input)
  const shown = useTravel(0, c.height, { ms: 1800, delay: 300 })
  const leg = legOf(shown)
  const weeks = planWeeks(input.plans)
  const days = weeks.flatMap((w) => w.days)
  const first = days.find((d) => d.type !== 'rest' && d.date >= c.today && !input.workouts.some((w) => w.date === d.date && Number(w.distance) > 0))
  const race = days.find((d) => d.type === 'race' || d.kind === 'goal_day')
  const end = heightAtEnd(c, race?.date ?? addDaysISO(weeks[weeks.length - 1].start, 6))
  const [when, setWhen] = useState(null)

  useEffect(() => {
    const timer = setTimeout(() => buzz('big'), 300)
    return () => clearTimeout(timer)
  }, [])

  const choose = (minute) => {
    buzz('tap')
    setWhen(minute)
    savePrefs(userId, { minute_of_day: minute }).catch(() => {})
  }

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))]">
      <p className="display text-3xl text-primary-light">{metres(shown)} m</p>
      <LegRidge share={leg.share} index={leg.index} height={132} className="-mx-5 mt-2 sm:mx-0" />
      <h1 className="mt-7 text-5xl leading-[0.95] text-zinc-50 animate-rise">{S.title}</h1>
      <p className="mt-4 leading-relaxed text-zinc-200 animate-rise [animation-delay:80ms]">
        {c.runs > 0 ? S.past(c.runs) : S.first} {t.climb.rule(DAY_M)} {t.climb.forecast(race ? t.climb.onGoalDay : t.climb.onPlanEnd, metres(end.height), end.place)}
      </p>
      {first && (
        <section className="mt-7 border-t border-surface-line pt-5">
          <h2 className="text-sm font-semibold text-zinc-400">{S.firstSession}</h2>
          <p className="display mt-1.5 text-2xl text-zinc-50">{first.title}</p>
          <p className="mt-1 text-zinc-300">{[daysBetween(c.today, first.date) < 2 ? t.journey.inDays(daysBetween(c.today, first.date)) : weekdayLongSl(first.date), sessionSize(first)[0]].filter(Boolean).join(', ')}</p>
        </section>
      )}
      <section className="mb-8 mt-6 border-t border-surface-line pt-5" aria-labelledby="when-title">
        <h2 id="when-title" className="font-semibold text-zinc-100">{S.when}</h2>
        <div className="mt-3 grid grid-cols-4 gap-1.5" role="group" aria-labelledby="when-title">
          {S.times.map(([minute, label]) => (
            <button key={minute} type="button" className="chip !px-1" aria-pressed={when === minute} onClick={() => choose(minute)}>{label}</button>
          ))}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400" aria-live="polite">{S.whenHint}</p>
      </section>
      <button onClick={() => navigate('/', { replace: true })} className="btn-primary mt-auto w-full">{S.go}</button>
    </main>
  )
}
