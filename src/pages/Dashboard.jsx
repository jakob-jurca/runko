import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  getWorkouts,
  getActiveBreak,
  addWorkout,
  startOfWeekISO,
  addDaysISO,
  weekStartISO,
  currentWeekNumber,
  todayISO,
} from '../core/db'
import { weekdayDateSl } from '../core/dates'
import { plannedWorkoutRow } from '../core/logging'
import { motivationalMessage } from '../core/ai'
import { adaptCurrentWeekIfNeeded, getHydratedPlans, moveSessionInWeek } from '../core/plan'
import { moveTargets } from '../core/planning/move.js'
import { PHASE_INTENT } from '../core/periodization'
import { phaseStyle } from './Plan'
import { trialDaysLeft, isTrial, planBuildNote } from '../core/subscription'
import ProgressRing from '../components/ProgressRing'
import { HealthBreakButton, HealthBreakNotice } from '../components/HealthBreak'
import WeeklyReview from '../components/WeeklyReview'
import WorkoutCard from '../components/WorkoutCard'
import { GoalProgressCard, BlockEndCard, RaceEndCard } from '../components/GoalProgress'
import { goalProgress, repeatParams } from '../core/goal-progress'
import {
  ArrowsClockwise, CaretLeft, CaretRight, CheckCircle, Info, LockSimple, MapTrifold, Plus, WarningCircle,
} from '@phosphor-icons/react'
import { t } from '../core/strings'
import { friendlyError } from '../core/errors'

const FALLBACK_QUOTES = [
  'Vsak tek je opeka v zidu. Danes položi svojo.',
  'Počasi je gladko, gladko je hitro. Se vidiva zunaj.',
  'Najtežji korak je tisti skozi vrata.',
  'Doslednost premaga intenzivnost. Kar pojavljaj se.',
]

function greeting() {
  const h = new Date().getHours()
  if (h < 5) return t.dashboard.greetingEarly
  if (h < 12) return t.dashboard.greetingMorning
  if (h < 18) return t.dashboard.greetingAfternoon
  return t.dashboard.greetingEvening
}

/** "pon., 14. jul." from an ISO date (core/dates.js). */
const shortDate = weekdayDateSl

export default function Dashboard() {
  const { profile, access } = useAuth()
  const navigate = useNavigate()
  const [plans, setPlans] = useState([])
  const [workouts, setWorkouts] = useState([])
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [selectedWeek, setSelectedWeek] = useState(null)
  const [adaptedNote, setAdaptedNote] = useState(false)
  const [quickLoggingDay, setQuickLoggingDay] = useState(null)
  const [logError, setLogError] = useState('')
  // A reported injury or illness still in effect (rest or gradual return).
  const [healthBreak, setHealthBreak] = useState(null)
  // A failed load is NOT "no plan": it must never invite a rebuild (U4).
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const currentWeek = useMemo(() => currentWeekNumber(plans), [plans])
  const lastWeek = plans.length ? plans[plans.length - 1].week_number : 1
  const viewWeek = selectedWeek ?? currentWeek
  const plan = plans.find((p) => p.week_number === viewWeek) ?? null
  const currentPlan = plans.find((p) => p.week_number === currentWeek) ?? null

  const isCurrentWeek = viewWeek === currentWeek
  const isFutureWeek = viewWeek > currentWeek

  // Calendar Monday of the viewed week; each day card is pinned to a date.
  const viewWeekStart = useMemo(() => weekStartISO(plans, viewWeek), [plans, viewWeek])
  const dayDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysISO(viewWeekStart, i)),
    [viewWeekStart]
  )

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(false)
    Promise.all([
      getHydratedPlans(profile),
      getWorkouts(profile.id, { limit: 100 }),
      getActiveBreak(profile.id).catch(() => null),
    ])
      .then(async ([p, w, b]) => {
        if (cancelled) return
        setPlans(p)
        setWorkouts(w)
        setHealthBreak(b)
        // A new week started: quietly re-fit its plan to last week's logs.
        const adapted = await adaptCurrentWeekIfNeeded(profile, p, w).catch(() => null)
        if (adapted && !cancelled) {
          setPlans((prev) => prev.map((row) => (row.week_number === adapted.week_number ? adapted : row)))
          setAdaptedNote(true)
        }
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) setLoadError(true)
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [profile, reloadKey])

  /**
   * Re-read the runs whenever the page becomes visible again.
   *
   * Navigating back from the log form normally remounts this page, but the
   * browser's back button and bfcache can restore it without remounting —
   * and then a freshly logged run is missing from `workouts` and its card
   * shows no checkmark. This is the belt to that braces.
   */
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      // Fresh: another tab or device may have logged a run meanwhile.
      getWorkouts(profile.id, { limit: 100, fresh: true })
        .then(setWorkouts)
        .catch(() => {})
    }
    // One listener (P3): focus and visibilitychange fired together and
    // fetched 100 runs twice.
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [profile.id])

  /**
   * One tap: log the planned session exactly as prescribed.
   *
   * The saved row goes straight into local state, so the checkmark appears
   * immediately rather than waiting for a round trip — and because it is a
   * real row, it survives a refresh.
   */
  const quickLog = async (day, date) => {
    const row = plannedWorkoutRow(day, { userId: profile.id, date })
    if (!row) return
    setQuickLoggingDay(day.day)
    setLogError('')
    try {
      const saved = await addWorkout(row)
      setWorkouts((prev) => [saved, ...prev])
    } catch (err) {
      setLogError(friendlyError(err))
    } finally {
      setQuickLoggingDay(null)
    }
  }

  // AI INTEGRATION POINT — daily motivational message.
  // Cached in localStorage per runner per day (F8): one AI call a day per
  // browser, not one per tab or session; static quotes cover API failures and runners who skipped
  // onboarding and have no plan to talk about yet.
  useEffect(() => {
    if (loading) return
    // Keyed by runner: the tab's storage outlives a sign-out, and the next
    // account on this browser must not be greeted with the last one's message.
    const cacheKey = `runko_motd_${profile.id}_${todayISO()}`
    // Yesterday's lines are dropped so the cache never grows.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (k?.startsWith('runko_motd_') && k !== cacheKey) localStorage.removeItem(k)
    }
    const cached = localStorage.getItem(cacheKey)
    if (cached) {
      setMessage(cached)
      return
    }
    const fallback = FALLBACK_QUOTES[new Date().getDate() % FALLBACK_QUOTES.length]
    if (!currentPlan) {
      setMessage(fallback)
      return
    }
    motivationalMessage(profile, currentPlan, workouts.filter((w) => w.date >= startOfWeekISO()))
      .then((m) => {
        setMessage(m.trim())
        localStorage.setItem(cacheKey, m.trim())
      })
      .catch(() => setMessage(fallback))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPlan?.id, loading])

  const days = plan?.plan_json?.days ?? []
  const today = todayISO()

  // A planned (non-rest) day counts as completed when a run was logged on
  // that calendar date. Works for any viewed week; ring tracks current week.
  const loggedDates = useMemo(
    () => new Set(workouts.filter((w) => Number(w.distance) > 0).map((w) => w.date)),
    [workouts]
  )
  const completedFlags = dayDates.map((d) => loggedDates.has(d))

  // A plan whose last week is behind us: the grid necessarily shows a
  // historical week, so a run logged today can never line up with a card.
  // Say so instead of letting it look like the save failed.
  const planEnded = plans.length > 0 && weekStartISO(plans, lastWeek) < startOfWeekISO()

  // The runner chose an unsafe goal after one explicit confirmation
  // (core/planning): recorded on every week of the plan.
  const againstAdvice = Boolean(plans[0]?.plan_json?.planning?.against_advice)

  // Any run logged today that the visible grid does not cover. Without this
  // the runner logs something, sees no checkmark anywhere, and concludes the
  // app lost it.
  const todaysRun = workouts.find((w) => w.date === today && Number(w.distance) > 0)
  const todaysRunUnshown = Boolean(todaysRun) && !dayDates.includes(today)

  // A goal block (no race) is measured on its own metric; null for a race plan.
  const progress = useMemo(() => (plans.length ? goalProgress({ plans, workouts }) : null), [plans, workouts])
  const showBlockEnd = progress && (progress.inLastWeek || progress.ended)
  // Runs logged while the plan ran, for the race-plan end card (F9).
  const planStart = plans.length ? weekStartISO(plans, plans[0].week_number) : null
  const planRuns = planStart ? workouts.filter((w) => w.date >= planStart && Number(w.distance) > 0) : []
  const planKm = Math.round(planRuns.reduce((n, w) => n + Number(w.distance), 0) * 10) / 10
  const nextAfterRace = (choice) => {
    // Easy recovery: a 4-week habit block at the lowest level.
    const extra = choice === 'recover' ? 'next=switch&main=navada&weeks=4&level=1' : `next=${choice}`
    navigate(`/onboarding?rebuild=1&${extra}`)
  }
  const nextBlock = (choice) => {
    const extra = choice === 'repeat' ? repeatParams(progress.goal) : `next=${choice}`
    navigate(`/onboarding?rebuild=1&${extra}`)
  }

  const percent = useMemo(() => {
    const currentDays = currentPlan?.plan_json?.days ?? []
    const start = weekStartISO(plans, currentWeek)
    const flags = currentDays.map((_, i) => loggedDates.has(addDaysISO(start, i)))
    const planned = currentDays.filter((d) => d.type !== 'rest').length || 1
    const done = currentDays.filter((d, i) => d.type !== 'rest' && flags[i]).length
    return (done / planned) * 100
  }, [plans, currentWeek, currentPlan, loggedDates])

  // Today's session, shown first (U3): the one thing the runner opens the app for.
  const currentStart = weekStartISO(plans, currentWeek)
  const todayIndex = Array.from({ length: 7 }, (_, i) => addDaysISO(currentStart, i)).indexOf(today)
  const todayDay = !planEnded && todayIndex >= 0 ? currentPlan?.plan_json?.days?.[todayIndex] ?? null : null

  // Move a session within the current week (F4): which free days it may go to.
  const currentDates = Array.from({ length: 7 }, (_, i) => addDaysISO(currentStart, i))
  const moveCtx = { dates: currentDates, today, logged: loggedDates }
  const moveOptionsFor = (i) =>
    currentPlan?.plan_json?.days && !planEnded
      ? moveTargets(currentPlan.plan_json.days, i, moveCtx).map((to) => ({ index: to, label: weekdayDateSl(currentDates[to]) }))
      : []
  const moveTo = async (from, to) => {
    setLogError('')
    try {
      const saved = await moveSessionInWeek(profile, currentWeek, from, to, moveCtx)
      setPlans((prev) => prev.map((row) => (row.week_number === saved.week_number ? saved : row)))
    } catch (err) {
      setLogError(err.userFacing ? err.message : friendlyError(err))
    }
  }

  if (loading) return <DashboardSkeleton />
  if (loadError) {
    return (
      <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-6 text-center">
        <WarningCircle size={32} className="text-amber-300" />
        <p className="mt-4 text-sm leading-relaxed text-zinc-300">{t.dashboard.loadFailed}</p>
        <button onClick={() => setReloadKey((k) => k + 1)} className="btn-primary mt-6">
          {t.auth.retry}
        </button>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-2xl px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      {/* header */}
      <header className="flex items-start justify-between gap-4 animate-fade-up">
        <div className="min-w-0">
          <p className="text-sm text-zinc-500">{greeting()},</p>
          <h1 className="mt-0.5 truncate text-[1.75rem] font-bold leading-tight tracking-tight">
            {profile.name?.split(' ')[0] || t.dashboard.runnerFallback}
          </h1>
          {isTrial(access) && (
            <p className="mt-1 text-xs font-medium text-primary-light">
              {t.dashboard.trialLeft(trialDaysLeft(access))}
            </p>
          )}
        </div>
        <img src="/runko.svg" alt="Runko" className="mt-1 h-9 w-9 shrink-0 md:hidden" />
      </header>

      {/* Danes: today's session and its log button, before everything else. */}
      {todayDay && (
        <section className="mt-5 animate-fade-up" aria-labelledby="today-title" style={{ animationDelay: '40ms' }}>
          <h2 id="today-title" className="mb-3 text-xl font-semibold tracking-tight">{t.dashboard.todayTitle}</h2>
          <WorkoutCard
            day={todayDay}
            date={today}
            index={0}
            completed={loggedDates.has(today)}
            isToday
            locked={false}
            canLog
            onQuickLog={quickLog}
            quickLogging={quickLoggingDay === todayDay.day}
            offPlanRun={todayDay.type === 'rest' ? todaysRun ?? null : null}
            defaultOpen={!loggedDates.has(today)}
            featured
            moveOptions={moveOptionsFor(todayIndex)}
            onMove={(to) => moveTo(todayIndex, to)}
          />
        </section>
      )}

      {/* coach message + progress ring */}
      {/* Secondary to today's session (V1): smaller ring, quieter surface. */}
      <section className="mt-4 flex items-center gap-4 rounded-card bg-surface/60 p-4 ring-1 ring-inset ring-surface-line animate-fade-up" style={{ animationDelay: '60ms' }}>
        <ProgressRing percent={percent} size={72} stroke={6} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-primary-light">{t.dashboard.coachSays}</p>
          <p className="mt-1 text-sm leading-relaxed text-zinc-200">
            {message || <span className="animate-pulse-dot text-zinc-500">{t.common.thinking}</span>}
          </p>
        </div>
      </section>

      {logError && (
        <Notice tone="error" icon={WarningCircle}>
          {logError}
        </Notice>
      )}

      {planEnded && (
        <Notice tone="warn" icon={Info}>
          {t.dashboard.planEnded}
        </Notice>
      )}

      {/* Stays for as long as this plan does: it was built against the coach's advice. */}
      {againstAdvice && !planEnded && (
        <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-amber-200/80 animate-fade-in">
          <WarningCircle size={15} className="mt-0.5 shrink-0" />
          <span>
            {t.dashboard.againstAdvice}{' '}
            <Link to="/plan" className="underline underline-offset-4">
              {t.dashboard.fullPlan}
            </Link>
          </span>
        </p>
      )}

      {todaysRunUnshown && (
        <Notice tone="neutral" icon={CheckCircle}>
          {t.dashboard.loggedOutsidePlan(`${todaysRun.distance} km`)}
        </Notice>
      )}

      {adaptedNote && <p className="mt-3 text-xs text-primary-light animate-fade-up">{t.dashboard.adaptedNote}</p>}

      {/* Injury or illness: the active break, or the button to report one. */}
      {healthBreak ? (
        <HealthBreakNotice
          breakRow={healthBreak}
          plans={plans}
          onUndone={(restored) => {
            setPlans(restored)
            setHealthBreak(null)
          }}
        />
      ) : (
        plans.length > 0 && (
          <div className="mt-3 animate-fade-up">
            <HealthBreakButton
              plans={plans}
              onChanged={(changed, row) => {
                setPlans(changed)
                setHealthBreak(row)
              }}
            />
          </div>
        )
      )}

      {showBlockEnd && <BlockEndCard progress={progress} onNext={nextBlock} />}
      {/* A finished race plan gets the same "what next" (F9). */}
      {planEnded && !progress && <RaceEndCard runs={planRuns.length} km={planKm} onNext={nextAfterRace} />}

      {/* Which phase the runner is in, and what it is for */}
      {currentPlan?.plan_json?.phase && (
        <section className="mt-3 rounded-card bg-surface/60 p-5 ring-1 ring-inset ring-surface-line animate-fade-up" style={{ animationDelay: '100ms' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className={`text-sm font-semibold ${phaseStyle(currentPlan.plan_json.phase).text}`}>
                  {t.plan.phases[currentPlan.plan_json.phase]} {t.dashboard.phaseSuffix}
                </span>
                {currentPlan.plan_json.is_recovery && (
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-medium text-zinc-300">
                    {t.dashboard.recoveryWeek}
                  </span>
                )}
                <span className="text-xs text-zinc-500">{t.dashboard.weekOf(currentWeek, lastWeek).toLowerCase()}</span>
              </div>
              <p className="mt-1.5 max-w-[60ch] text-sm leading-relaxed text-zinc-300">
                {currentPlan.plan_json.intent || PHASE_INTENT[currentPlan.plan_json.phase] || ''}
              </p>
              {currentPlan.plan_json.target_volume_km > 0 && (
                <p className="mt-1.5 font-mono text-xs text-zinc-500">
                  {currentPlan.plan_json.unit === 'time'
                    ? t.dashboard.targetThisWeekTime(currentPlan.plan_json.target_minutes)
                    : t.dashboard.targetThisWeek(currentPlan.plan_json.target_volume_km)}
                </p>
              )}
            </div>
            <Link
              to="/plan"
              className="flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-surface-raised px-3 text-xs font-medium text-zinc-300 ring-1 ring-inset ring-white/10 transition hover:text-white"
            >
              {t.dashboard.fullPlan}
              <CaretRight size={12} />
            </Link>
          </div>
        </section>
      )}

      {/* Last week, reviewed (Pro and trial; Start sees what it would be). */}
      <WeeklyReview access={access} profile={profile} plans={plans} workouts={workouts} healthBreak={healthBreak} />

      {progress && <GoalProgressCard progress={progress} />}

      {/* No plan yet — the runner skipped onboarding. Logging still works. */}
      {plans.length === 0 ? (
        <section className="mt-8 animate-fade-up" style={{ animationDelay: '120ms' }}>
          <div className="card px-6 py-9">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-faint text-primary">
              <MapTrifold size={26} />
            </span>
            <h2 className="mt-5 text-xl font-semibold">{t.dashboard.noPlanTitle}</h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">{t.dashboard.noPlanBody}</p>

            <button onClick={() => navigate('/onboarding?rebuild=1')} className="btn-primary mt-6 w-full sm:w-auto">
              {t.dashboard.createPlan}
            </button>

            <Link
              to="/log"
              className="mt-4 block text-sm text-zinc-500 underline underline-offset-4 hover:text-zinc-300"
            >
              {t.dashboard.orLogRun}
            </Link>
          </div>

          {workouts.length > 0 && (
            <div className="mt-8">
              <h3 className="section-title mb-3">{t.dashboard.recentRuns}</h3>
              <ul className="overflow-hidden rounded-card bg-surface ring-1 ring-inset ring-surface-line">
                {workouts.slice(0, 5).map((w) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-4 border-b border-surface-line px-5 py-3.5 text-sm last:border-b-0"
                  >
                    <span className="text-zinc-400">{shortDate(w.date)}</span>
                    <span className="font-mono font-medium">
                      {Number(w.distance) > 0 ? `${w.distance} km · ${w.duration} min` : t.dashboard.missedWorkout}
                    </span>
                  </li>
                ))}
              </ul>
              <Link to="/teki" className="mt-3 flex min-h-[44px] items-center justify-center text-sm font-medium text-primary-light underline-offset-4 hover:underline">
                {t.history.link} →
              </Link>
            </div>
          )}
        </section>
      ) : (
        /* weekly plan */
        <section className="mt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold">{isCurrentWeek ? t.dashboard.thisWeek : t.dashboard.trainingPlan}</h2>
              {/* The full plan is always one tap away, phase or not (U7, DECISIONS Q4). */}
              <Link to="/plan" className="text-sm font-medium text-primary-light underline-offset-4 hover:underline">
                {t.dashboard.fullPlan} →
              </Link>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setSelectedWeek(Math.max(1, viewWeek - 1))}
                disabled={viewWeek <= 1}
                className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 transition enabled:hover:bg-surface-raised enabled:hover:text-primary enabled:active:scale-90 disabled:opacity-30"
                aria-label={t.common.back}
              >
                <CaretLeft size={18} />
              </button>
              <span className="min-w-[6.5rem] text-center text-xs text-zinc-400">
                {t.dashboard.weekOf(viewWeek, lastWeek)}
                {isCurrentWeek && <span className="block text-xs text-primary-light">{t.common.current}</span>}
              </span>
              <button
                onClick={() => setSelectedWeek(Math.min(lastWeek, viewWeek + 1))}
                disabled={viewWeek >= lastWeek}
                className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 transition enabled:hover:bg-surface-raised enabled:hover:text-primary enabled:active:scale-90 disabled:opacity-30"
                aria-label={t.common.continue}
              >
                <CaretRight size={18} />
              </button>
            </div>
          </div>

          <div className="mb-4 mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-sm text-zinc-500">
            <span className="min-w-0">
              <span className="font-mono text-xs">
                {shortDate(viewWeekStart)} - {shortDate(dayDates[6])}
              </span>
              {plan?.plan_json?.focus ? <span className="block text-zinc-400">{plan.plan_json.focus}</span> : null}
            </span>
            {isFutureWeek && (
              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface-raised px-2.5 py-1 text-xs text-zinc-400">
                <LockSimple size={12} />
                {t.dashboard.unlocks(shortDate(viewWeekStart))}
              </span>
            )}
          </div>

          {days.length === 0 ? (
            <div className="card text-center text-sm text-zinc-400">{t.dashboard.emptyWeek}</div>
          ) : (
            <div className="space-y-2.5">
              {days.map((day, i) => (
                <WorkoutCard
                  key={`${viewWeek}-${day.day}`}
                  day={day}
                  date={dayDates[i]}
                  index={i}
                  completed={!isFutureWeek && completedFlags[i]}
                  isToday={dayDates[i] === today}
                  locked={isFutureWeek}
                  canLog={isCurrentWeek}
                  onQuickLog={quickLog}
                  quickLogging={quickLoggingDay === day.day}
                  offPlanRun={day.type === 'rest' ? workouts.find((w) => w.date === dayDates[i] && Number(w.distance) > 0) ?? null : null}
                  moveOptions={isCurrentWeek ? moveOptionsFor(i) : []}
                  onMove={isCurrentWeek ? (to) => moveTo(i, to) : undefined}
                />
              ))}
            </div>
          )}

          {!isCurrentWeek && days.length > 0 && (
            <button onClick={() => setSelectedWeek(currentWeek)} className="btn-ghost mt-4 w-full text-sm">
              {t.dashboard.backToThisWeek}
            </button>
          )}

          {/* Something that was not in the plan. */}
          <button onClick={() => navigate('/log')} className="btn-ghost mt-3 w-full text-sm">
            <Plus size={16} weight="bold" />
            {t.dashboard.logSomethingElse}
          </button>
          {/* Every run, by week, editable (F1, F2). */}
          <Link to="/teki" className="mt-3 flex min-h-[44px] items-center justify-center text-sm font-medium text-primary-light underline-offset-4 hover:underline">
            {t.history.link} →
          </Link>

          {/* Rebuilding is a first-class action, not something buried in
              Settings — goals and circumstances change often. */}
          <div className="mt-10 border-t border-surface-line pt-6">
            <p className="text-sm font-semibold">{t.dashboard.goalChanged}</p>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-zinc-500">{t.dashboard.goalChangedBody}</p>
            <button
              onClick={() => navigate('/onboarding?rebuild=1')}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full px-1 text-sm font-semibold text-primary-light transition hover:text-primary"
            >
              <ArrowsClockwise size={16} />
              {t.dashboard.createNewPlan}
            </button>
            {planBuildNote(access) && <p className="mt-1 max-w-sm text-xs leading-relaxed text-zinc-500">{planBuildNote(access)}</p>}
          </div>
        </section>
      )}
    </main>
  )
}

const NOTICE_TONES = {
  error: 'bg-rose-500/10 text-rose-200 ring-rose-500/25',
  warn: 'bg-amber-500/10 text-amber-100 ring-amber-500/25',
  neutral: 'bg-surface text-zinc-300 ring-surface-line',
}

/** An inline message under the summary: an icon and one short paragraph. */
function Notice({ tone, icon: Icon, children }) {
  return (
    <p className={`mt-3 flex items-start gap-2.5 rounded-xl p-3.5 text-sm leading-relaxed ring-1 ring-inset animate-fade-in ${NOTICE_TONES[tone]}`}>
      <Icon size={18} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** The dashboard's shape while it loads, instead of a spinner. */
function DashboardSkeleton() {
  return (
    <main className="mx-auto max-w-2xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6" aria-busy="true">
      <div className="skeleton h-4 w-24" />
      <div className="skeleton mt-2 h-8 w-40" />
      <div className="skeleton mt-5 h-[124px] rounded-card" />
      <div className="skeleton mt-8 h-6 w-32" />
      <div className="mt-4 space-y-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-40 rounded-card" />
        ))}
      </div>
    </main>
  )
}
