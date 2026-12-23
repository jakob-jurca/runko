import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CaretDown, Check } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { currentWeekNumber, getActiveBreak, getWorkouts, todayISO } from '../core/db'
import { dayMonthShortSl, fullDateSl } from '../core/dates'
import { getHydratedPlans } from '../core/plan'
import { journey, daysBetween } from '../core/journey'
import { PlanSkeleton } from '../components/Skeletons'
import { SeasonRidge } from '../components/Ridge'
import WorkoutCard from '../components/WorkoutCard'
import { HealthBreakButton, HealthBreakNotice } from '../components/HealthBreak'
import { milestoneText } from './Dashboard'
import { t } from '../core/strings'

const J = t.journey
const comma = (n) => String(n).replace('.', ',')

/**
 * The plan as a road: the whole season as one line with the runner on it, then
 * its stages in order. The current stage is open; every other one opens on a
 * tap, down to the single session.
 */
export default function Plan() {
  const { profile } = useAuth()
  const [plans, setPlans] = useState([])
  const [loading, setLoading] = useState(true)
  const [workouts, setWorkouts] = useState([])
  const [healthBreak, setHealthBreak] = useState(null)
  // A failed load is not "no plan" (same bug as the Dashboard, U4).
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(false)
    getActiveBreak(profile.id)
      .then((b) => !cancelled && setHealthBreak(b))
      .catch(() => {})
    // Done marks are a bonus: the plan shows without them.
    getWorkouts(profile.id, { limit: 200 })
      .then((rows) => !cancelled && setWorkouts(rows))
      .catch(() => {})
    getHydratedPlans(profile)
      .then((rows) => !cancelled && setPlans(rows))
      .catch((err) => {
        console.error(err)
        if (!cancelled) setLoadError(true)
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [profile, reloadKey])

  const currentWeek = useMemo(() => currentWeekNumber(plans), [plans])
  const today = todayISO()
  const road = useMemo(() => journey({ plans, workouts, currentWeek, today }), [plans, workouts, currentWeek, today])
  // null: the current stage; false: all closed; a number: that stage.
  const [picked, setPicked] = useState(null)

  if (loading) return <PlanSkeleton />
  if (loadError) {
    return (
      <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="leading-relaxed text-zinc-300">{t.dashboard.loadFailed}</p>
        <button onClick={() => setReloadKey((k) => k + 1)} className="btn-primary mt-6">
          {t.auth.retry}
        </button>
      </main>
    )
  }

  if (!road) {
    return (
      <main className="mx-auto max-w-xl px-5 pb-12 pt-10">
        <h1 className="text-5xl leading-[0.95]">{t.dashboard.noPlanTitle}</h1>
        <p className="mt-4 max-w-[46ch] leading-relaxed text-zinc-300">{t.dashboard.noPlanBody}</p>
        <Link to="/onboarding?rebuild=1" className="btn-primary mt-7 w-full">{t.dashboard.createPlan}</Link>
      </main>
    )
  }

  const first = plans[0].plan_json || {}
  // Why the plan looks the way it does (core/planning): scenario and verdict.
  const explain = first.planning?.explain
  const isRace = Boolean(profile.event_date) && road.finish?.kind === 'finish'
  const title = road.finish ? J.distance(road.finish.km) : first.goal_plan ? t.goals.items[first.goal_plan.main]?.label ?? t.plan.title : t.plan.title
  // Paces mean nothing to someone still learning to run.
  const hasWalkRun = road.weeks.some((w) => w.unit === 'time')
  const openIndex = picked === null ? road.stage.index : picked
  const openStage = road.stages.find((s) => s.index === openIndex) ?? null

  return (
    <main className="mx-auto max-w-xl px-5 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))] lg:max-w-5xl lg:px-10 lg:pt-10">
      <header>
        <h1 className="text-5xl leading-[0.95] sm:text-6xl">{title}</h1>
        <p className="mt-3 leading-relaxed text-zinc-300">
          {road.finish
            ? <>{fullDateSl(road.finish.date)}{road.daysToFinish >= 0 && <span className="text-zinc-400">, {J.inDays(road.daysToFinish)}</span>}</>
            : J.weeksCount(road.weeks.length)}
        </p>
      </header>

      <SeasonRidge
        weeks={road.weeks}
        currentWeek={currentWeek}
        milestones={road.milestones}
        focus={openStage && openStage.state !== 'now' ? openStage : null}
        height={150}
        className="mt-4"
        label={J.routeLabel(currentWeek, road.weeks.length)}
      />
      {road.doneRuns > 0 && <p className="mt-3 text-sm text-zinc-400 tabular">{J.totals(road.doneRuns, road.doneKm)}</p>}

      {healthBreak && (
        <HealthBreakNotice
          breakRow={healthBreak}
          plans={plans}
          onUndone={(restored) => {
            setPlans(restored)
            setHealthBreak(null)
          }}
        />
      )}

      <div className="lg:grid lg:grid-cols-[1.4fr_1fr] lg:gap-16">
        <ol className="mt-8">
          {road.stages.map((s) => (
            <Stage
              key={s.index}
              stage={s}
              last={s.index === road.stages.length - 1}
              currentWeek={currentWeek}
              today={today}
              open={openIndex === s.index}
              onToggle={() => setPicked(openIndex === s.index ? false : s.index)}
              workouts={workouts}
              isRace={isRace}
            />
          ))}
        </ol>

        <div className="mt-10 space-y-8 lg:mt-8">
          {/* The coach's opening note, with an honest word when the goal is out of reach. */}
          {first.intro && (
            <section>
              <h2 className="display text-2xl">{t.plan.coachNote}</h2>
              <p className="mt-2 max-w-[62ch] leading-relaxed text-zinc-300">{first.intro}</p>
              {explain && <Verdict explain={explain} />}
            </section>
          )}

          {first.paces && !hasWalkRun && (
            <section>
              <h2 className="display text-2xl">{t.plan.yourPaces}</h2>
              <dl className="mt-3 border-t border-surface-line">
                {Object.entries(first.paces).filter(([name, p]) => p?.label && t.plan.paceNames[name]).map(([name, p]) => (
                  <div key={name} className="flex items-baseline justify-between gap-4 border-b border-surface-line py-2.5">
                    <dt className="text-zinc-300">{t.plan.paceNames[name]}</dt>
                    <dd className="font-semibold tabular">{p.label}/km</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">{t.plan.rangeNote}</p>
            </section>
          )}

          <section>
            <h2 className="display text-2xl">{t.plan.changeTitle}</h2>
            <div className="mt-1 flex flex-col items-start">
              {!healthBreak && !road.ended && (
                <HealthBreakButton
                  plans={plans}
                  onChanged={(changed, row) => {
                    setPlans(changed)
                    setHealthBreak(row)
                  }}
                />
              )}
              <Link to="/onboarding?rebuild=1" className="link !text-zinc-300">{t.dashboard.createNewPlan}</Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}

/** One stage on the road: a mark on the line, what it builds, and its weeks. */
function Stage({ stage: s, last, currentWeek, today, open, onToggle, workouts, isRace }) {
  const now = s.state === 'now'
  const done = s.state === 'done'
  // Tests and first-time distances have their own list below.
  const sessions = s.sessions.filter((x) => !/^(Mejnik|Preizkus)/.test(x)).slice(0, 5)
  return (
    <li className="relative pb-7 pl-9 last:pb-0">
      {!last && <span className={`absolute bottom-0 left-[9px] top-3 w-0.5 ${done ? 'bg-primary' : 'bg-zinc-800'}`} aria-hidden />}
      <span
        className={`absolute left-0 top-1.5 flex h-5 w-5 items-center justify-center rounded-full ${
          done ? 'bg-primary text-canvas' : now ? 'border-[3px] border-primary bg-zinc-50' : 'border-2 border-zinc-600 bg-canvas'
        }`}
        aria-hidden
      >
        {done && <Check size={11} weight="bold" />}
      </span>

      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-start justify-between gap-3 text-left">
        <span className="min-w-0">
          <span className={`display block text-[1.75rem] ${s.state === 'ahead' && !open ? 'text-zinc-300' : 'text-zinc-50'}`}>{s.label}</span>
          <span className="mt-1.5 block text-sm text-zinc-400 tabular">
            {now
              ? `${J.youAreHere}, ${J.stageWeek(currentWeek - s.from + 1, s.weeks)}`
              : `${dayMonthShortSl(s.start)} - ${dayMonthShortSl(s.end)}, ${J.weeksCount(s.weeks)}`}
          </span>
        </span>
        <CaretDown size={18} className={`mt-1.5 shrink-0 text-zinc-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {!open && s.milestones.length > 0 && (
        <p className="mt-1.5 text-sm text-zinc-300">{s.milestones.map((m) => milestoneText(m, isRace)).join(', ')}</p>
      )}

      {open && (
        <div className="mt-3 animate-fade-in">
          <p className="max-w-[56ch] leading-relaxed text-zinc-200">{s.note}</p>
          <dl className="mt-4 space-y-3 text-sm">
            {sessions.length > 0 && (
              <div>
                <dt className="text-zinc-400">{J.keySessions}</dt>
                <dd className="mt-0.5 leading-relaxed text-zinc-100">{sessions.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ')}</dd>
              </div>
            )}
            {s.milestones.length > 0 && (
              <div>
                <dt className="text-zinc-400">{J.milestones}</dt>
                {s.milestones.map((m) => (
                  <dd key={`${m.week}${m.kind}`} className="mt-0.5 text-zinc-100">
                    {milestoneText(m, isRace)}
                    <span className="text-zinc-400">, {m.date >= today ? J.inDays(daysBetween(today, m.date)) : dayMonthShortSl(m.date)}</span>
                  </dd>
                ))}
              </div>
            )}
          </dl>
          {done && <p className="mt-3 text-sm text-zinc-300">{J.doneOf(s.done, s.planned).replace(/^./, (c) => c.toUpperCase())}.</p>}

          <ul className="mt-5 border-t border-surface-line">
            {s.list.map((w) => <Week key={w.week_number} week={w} isNow={w.week_number === currentWeek && now} workouts={workouts} today={today} />)}
          </ul>
        </div>
      )}
    </li>
  )
}

/** A week as one row; opens to its days, and each day to its session. */
function Week({ week: w, isNow, workouts, today }) {
  const [open, setOpen] = useState(false)
  const logged = useMemo(() => new Set(workouts.filter((x) => Number(x.distance) > 0).map((x) => x.date)), [workouts])
  const past = w.days[6]?.date < today
  const runs = w.days.filter((d) => d.type !== 'rest')
  const done = runs.filter((d) => logged.has(d.date)).length
  return (
    <li className="border-b border-surface-line">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left">
        <span className={`display w-8 shrink-0 text-xl ${isNow ? 'text-primary-light' : past ? 'text-zinc-500' : 'text-zinc-300'}`}>{w.week_number}.</span>
        <span className="min-w-0 flex-1">
          <span className="block leading-snug text-zinc-100">{weekTitle(w)}</span>
          <span className="block text-sm text-zinc-400 tabular">
            {isNow ? J.thisWeek : dayMonthShortSl(w.start)}{w.is_recovery ? `, ${J.lighter}` : ''}
          </span>
        </span>
        <span className="shrink-0 text-right text-sm tabular">
          <span className="block font-semibold text-zinc-200">{w.unit === 'time' ? `${w.minutes} min` : `${comma(w.km)} km`}</span>
          {past && <span className="block text-zinc-500">{t.today.weekDone(done, runs.length)}</span>}
        </span>
      </button>
      {open && (
        <ul className="mb-4 border-t border-surface-line pl-3 animate-fade-in">
          {w.days.map((d) => (
            <WorkoutCard key={d.day} day={d} date={d.date} completed={logged.has(d.date)} isToday={d.date === today} locked canLog={false} />
          ))}
        </ul>
      )}
    </li>
  )
}

/** What a runner would call this week: its sessions, not its number. */
function weekTitle(w) {
  const runs = w.days.filter((d) => d.type !== 'rest')
  const named = runs.filter((d) => !['easy', 'recovery', 'shakeout', 'time_easy', 'time_short'].includes(d.kind ?? d.type))
  const list = [...new Set((named.length ? named : runs).map((d) => d.title))]
  return list.slice(0, 2).map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ')
}

/**
 * The pipeline's verdict under the coach's intro: what kind of plan this is,
 * how the goal was judged, and — for an unsafe goal — what was built instead.
 */
function Verdict({ explain }) {
  const rows = [
    explain.verdict_label && [t.plan.verdictLabel, explain.verdict_label],
    explain.against_advice && explain.other_options?.[0] && [t.plan.saferOption, explain.other_options[0]],
    explain.verdict === 'unsafe' && !explain.against_advice && explain.original_goal_text && [t.plan.originalGoal, explain.original_goal_text],
    explain.verdict === 'unsafe' && !explain.against_advice && explain.original_goal_text && [t.plan.builtFor, explain.adopted_goal_text],
    explain.verdict === 'unsafe' && !explain.against_advice && explain.other_options?.[0] && [t.plan.otherOption, explain.other_options[0]],
    explain.verdict === 'stretch' && explain.fallback_text && [t.plan.fallbackLabel, explain.fallback_text],
  ].filter(Boolean)
  return (
    <>
      {explain.against_advice && <p className="mt-3 font-semibold text-amber-200">{t.plan.againstAdvice}</p>}
      {rows.length > 0 && (
        <dl className="mt-4 space-y-2 text-sm leading-relaxed">
          {rows.map(([label, text]) => (
            <div key={label} className="grid grid-cols-[8rem_1fr] gap-3">
              <dt className="text-zinc-400">{label}</dt>
              <dd className="text-zinc-100">{text}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}
