import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { weekdayDateSl, weekdayLongSl, fullDateSl } from '../core/dates'
import { plannedWorkoutRow } from '../core/logging'
import { motivationalMessage } from '../core/ai'
import { adaptCurrentWeekIfNeeded, answerLongRunOffer, getHydratedPlans, moveSessionInWeek } from '../core/plan'
import { extensionOffer } from '../core/planning/long-extension.js'
import { moveTargets } from '../core/planning/move.js'
import { journey, daysBetween } from '../core/journey'
import { trialDaysLeft, isTrial, planBuildNote } from '../core/subscription'
import { SeasonRidge } from '../components/Ridge'
import { HealthBreakButton, HealthBreakNotice } from '../components/HealthBreak'
import NewPlanOffer from '../components/NewPlanOffer'
import LongRunOffer from '../components/LongRunOffer'
import WeeklyReview from '../components/WeeklyReview'
import WorkoutCard, { SessionBody, sessionSize } from '../components/WorkoutCard'
import { GoalProgressCard, BlockEndCard, RaceEndCard } from '../components/GoalProgress'
import { goalProgress, repeatParams } from '../core/goal-progress'
import { climb as climbOf, awayFor, heightAtEnd, withoutBreak } from '../core/climb'
import { ALL_RUNS, getClimbExtras } from '../core/habit'
import { ClimbCard } from '../components/Climb'
import Comeback from '../components/Comeback'
import DayCheck from '../components/DayCheck'
import MomentScreen from '../components/Moment'
import InviteLink from '../components/InviteLink'
import { CaretRight, Check, CheckCircle, Info, WarningCircle } from '@phosphor-icons/react'
import { metres, t } from '../core/strings'
import { friendlyError } from '../core/errors'

const FALLBACK_QUOTES = [
  'Vsak tek je opeka v zidu. Danes položi svojo.',
  'Počasi je gladko, gladko je hitro. Se vidiva zunaj.',
  'Najtežji korak je tisti skozi vrata.',
  'Doslednost premaga intenzivnost. Kar pojavljaj se.',
]

/** "pon., 14. jul." from an ISO date (core/dates.js). */
const shortDate = weekdayDateSl

export default function Dashboard() {
  const { profile, access } = useAuth()
  const navigate = useNavigate()
  const [plans, setPlans] = useState([])
  const [workouts, setWorkouts] = useState([])
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [adaptedNote, setAdaptedNote] = useState(false)
  const [quickLoggingDay, setQuickLoggingDay] = useState(null)
  const [logError, setLogError] = useState('')
  // A reported injury or illness still in effect (rest or gradual return).
  const [healthBreak, setHealthBreak] = useState(null)
  // What the climb needs besides plans and runs (core/habit.js).
  const [extras, setExtras] = useState(NO_EXTRAS)
  // The run just logged here: { before, after, run }, shown as a full screen.
  const [moment, setMoment] = useState(null)
  // A failed load is NOT "no plan": it must never invite a rebuild (U4).
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const currentWeek = useMemo(() => currentWeekNumber(plans), [plans])
  const lastWeek = plans.length ? plans[plans.length - 1].week_number : 1
  const currentPlan = plans.find((p) => p.week_number === currentWeek) ?? null

  // Calendar Monday of the current week; each day row is pinned to a date.
  const currentStart = useMemo(() => weekStartISO(plans, currentWeek), [plans, currentWeek])
  const dayDates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysISO(currentStart, i)), [currentStart])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(false)
    Promise.all([
      getHydratedPlans(profile),
      getWorkouts(profile.id, { limit: ALL_RUNS }),
      getActiveBreak(profile.id).catch(() => null),
      getClimbExtras(profile.id).catch(() => NO_EXTRAS),
    ])
      .then(async ([p, w, b, x]) => {
        if (cancelled) return
        setPlans(p)
        setWorkouts(w)
        setHealthBreak(b)
        setExtras(x)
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
      getWorkouts(profile.id, { limit: ALL_RUNS, fresh: true })
        .then(setWorkouts)
        .catch(() => {})
    }
    // One listener (P3): focus and visibilitychange fired together and
    // fetched the runs twice.
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [profile.id])

  const closeMoment = useCallback(() => {
    setMoment(null)
    window.scrollTo({ top: 0 })
  }, [])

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
      const now = { plans, ...extras, today: todayISO() }
      setMoment({ before: climbOf({ ...now, workouts }), after: climbOf({ ...now, workouts: [saved, ...workouts] }), run: saved })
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

  const days = currentPlan?.plan_json?.days ?? []
  const today = todayISO()

  // A planned (non-rest) day counts as completed when a run was logged on
  // that calendar date.
  const loggedDates = useMemo(
    () => new Set(workouts.filter((w) => Number(w.distance) > 0).map((w) => w.date)),
    [workouts]
  )

  // A plan whose last week is behind us: the list necessarily shows a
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
  // A three-hour run is behind them: may the last long runs of a marathon plan go further?
  const longOffer = planEnded ? null : extensionOffer({ plans, workouts, currentWeek, planStart, resting: Boolean(healthBreak) })
  const nextAfterRace = (choice) => {
    // Easy recovery: a 4-week habit block at the lowest level.
    const extra = choice === 'recover' ? 'next=switch&main=navada&weeks=4&level=1' : `next=${choice}`
    navigate(`/onboarding?rebuild=1&${extra}`)
  }
  const nextBlock = (choice) => {
    const extra = choice === 'repeat' ? repeatParams(progress.goal) : `next=${choice}`
    navigate(`/onboarding?rebuild=1&${extra}`)
  }

  // Today's session, shown first (U3): the one thing the runner opens the app for.
  const todayIndex = dayDates.indexOf(today)
  const todayDay = !planEnded && todayIndex >= 0 ? days[todayIndex] ?? null : null
  const todayDone = loggedDates.has(today)
  const planned = days.filter((d) => d.type !== 'rest').length
  const done = days.filter((d, i) => d.type !== 'rest' && loggedDates.has(dayDates[i])).length

  // Where today sits on the road to the goal, and the session after this one.
  const road = useMemo(() => journey({ plans, workouts, currentWeek, today }), [plans, workouts, currentWeek, today])
  const upcoming = road?.weeks.flatMap((w) => w.days).find((d) => d.type !== 'rest' && d.date > today) ?? null

  // Vzpon: height, places and weeks, worked out from the same rows.
  const climb = useMemo(() => climbOf({ plans, workouts, ...extras, today }), [plans, workouts, extras, today])
  const away = planEnded || healthBreak ? null : awayFor(climb, extras.breaks)
  // Answering "holiday" pauses the gap, which ends the "away": the card stays to say so.
  const lastAway = useRef(null)
  if (away) lastAway.current = away
  const restingToday = extras.checkins.some((c) => c.date === today && c.kind === 'rest')
  const addBreak = (row) => setExtras((x) => ({ ...x, breaks: [...x.breaks, row] }))
  const onBreak = (changed, row) => {
    setPlans(changed)
    setHealthBreak(row)
    addBreak(row)
  }
  const nextLine = upcoming ? nextUp(upcoming, today) : null

  // Move a session within the current week (F4): which free days it may go to.
  const moveCtx = { dates: dayDates, today, logged: loggedDates }
  const moveOptionsFor = (i) =>
    currentPlan?.plan_json?.days && !planEnded
      ? moveTargets(days, i, moveCtx).map((to) => ({ index: to, label: weekdayDateSl(dayDates[to]) }))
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

  const actions = (i) => ({
    canLog: !planEnded,
    locked: false,
    onQuickLog: quickLog,
    quickLogging: quickLoggingDay === days[i].day,
    moveOptions: moveOptionsFor(i),
    onMove: (to) => moveTo(i, to),
  })

  return (
    <main className="mx-auto max-w-xl px-5 pb-12 pt-[max(1.25rem,env(safe-area-inset-top))] lg:max-w-5xl lg:px-10 lg:pt-10">
      <header className="flex items-center justify-between gap-4">
        <p className="text-sm text-zinc-400">
          {fullDateSl(today)}
          {isTrial(access) && <span className="block text-zinc-500">{t.dashboard.trialLeft(trialDaysLeft(access))}</span>}
        </p>
        <img src="/runko.svg" alt="Runko" className="h-9 w-9 shrink-0 lg:hidden" />
      </header>

      {plans.length === 0 ? (
        <NoPlan workouts={workouts} onCreate={() => navigate('/onboarding?rebuild=1')} />
      ) : (
        <div className="lg:grid lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div className="min-w-0">
            {/* Injury or illness changes what today means, so it comes first. */}
            {healthBreak && (
              <HealthBreakNotice
                breakRow={healthBreak}
                plans={plans}
                onUndone={(restored) => {
                  setPlans(restored)
                  setHealthBreak(null)
                  setExtras((x) => withoutBreak(x, healthBreak.id))
                }}
              />
            )}

            {lastAway.current && !healthBreak && <Comeback away={lastAway.current} climb={climb} userId={profile.id} plans={plans} onPaused={addBreak} onBreak={onBreak} />}

            {/* Danes: today's session and its log button, before everything else. */}
            {todayDay && (
              <section className="mt-5 animate-fade-up" aria-labelledby="today-title">
                {todayDay.type === 'rest' || (restingToday && !todayDone) ? (
                  // Pain or heavy legs turn a session into a rest day: no button asking for the run.
                  <RestToday run={todaysRun} instead={todayDay.type !== 'rest'} next={upcoming && <NextLine line={nextLine} day={upcoming} today={today} />} />
                ) : (
                  <>
                    <h1 id="today-title" className="text-5xl leading-[0.95] text-zinc-50 sm:text-6xl">{todayDay.title}</h1>
                    <p className="display mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-2xl text-zinc-300">
                      {sessionSize(todayDay).map((x) => <span key={x}>{x}</span>)}
                      {todayDone && (
                        <span className="flex items-center gap-1.5 text-primary-light"><Check size={20} weight="bold" />{t.today.done}</span>
                      )}
                    </p>
                    {todayDone && upcoming && <NextLine line={nextLine} day={upcoming} today={today} />}
                    <div className="mt-5">
                      <SessionBody day={todayDay} date={today} completed={todayDone} featured {...actions(todayIndex)} />
                    </div>
                  </>
                )}
              </section>
            )}

            {todayDay && !todayDone && !healthBreak && (
              <DayCheck
                key={today}
                userId={profile.id}
                day={todayDay}
                date={today}
                climb={climb}
                plans={plans}
                resting={restingToday}
                onChecked={(row) => setExtras((x) => ({ ...x, checkins: [...x.checkins.filter((c) => c.date !== row.date), row] }))}
                onBreak={onBreak}
              />
            )}
            {!planEnded && <ClimbCard climb={climb} userId={profile.id} />}

            {longOffer && <LongRunOffer offer={longOffer} onAnswer={async (painFree) => setPlans(await answerLongRunOffer(profile, { weeks: longOffer.weeks, painFree }))} />}
            {/* A plan from before the new engine, or one that starts too hard, stays; the new one is an offer. */}
            {!planEnded && !healthBreak && <NewPlanOffer plans={plans} workouts={workouts} today={today} userId={profile.id} access={access} />}
            {logError && <Notice tone="error" icon={WarningCircle}>{logError}</Notice>}
            {planEnded && progress && !showBlockEnd && <Notice tone="warn" icon={Info}>{t.dashboard.planEnded}</Notice>}
            {/* Stays for as long as this plan does: it was built against the coach's advice. */}
            {againstAdvice && !planEnded && <Notice tone="warn" icon={WarningCircle}>{t.dashboard.againstAdvice}</Notice>}
            {todaysRunUnshown && <Notice tone="neutral" icon={CheckCircle}>{t.dashboard.loggedOutsidePlan(`${String(todaysRun.distance).replace('.', ',')} km`)}</Notice>}
            {adaptedNote && <Notice tone="neutral" icon={Info}>{t.dashboard.adaptedNote}</Notice>}

            {showBlockEnd && <BlockEndCard progress={progress} onNext={nextBlock} />}
            {/* A finished race plan gets the same "what next" (F9). */}
            {planEnded && !progress && <RaceEndCard runs={planRuns.length} km={planKm} onNext={nextAfterRace} />}

            {/* the coach's line for today */}
            <section className="mt-8 border-t border-surface-line pt-5">
              <h2 className="font-semibold text-zinc-100">{t.chat.title}</h2>
              <p className="mt-1 max-w-[60ch] leading-relaxed text-zinc-300">
                {message || <span className="animate-pulse-dot text-zinc-500">{t.common.thinking}</span>}
              </p>
              <Link to="/chat" className="link">{t.today.askCoach}</Link>
            </section>
          </div>

          <div className="min-w-0">
            {/* the week */}
            {!planEnded && (
              <section className="mt-8 lg:mt-5" aria-labelledby="week-title">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 id="week-title" className="display text-2xl">{t.dashboard.thisWeek}</h2>
                  <span className="text-sm text-zinc-400 tabular">{t.journey.doneOf(done, planned)}</span>
                </div>
                {currentPlan?.plan_json?.focus && <p className="mt-1.5 leading-relaxed text-zinc-300">{currentPlan.plan_json.focus}</p>}
                {days.length === 0 ? (
                  <p className="mt-4 text-zinc-400">{t.dashboard.emptyWeek}</p>
                ) : (
                  <ul className="mt-3 border-t border-surface-line">
                    {days.map((day, i) => (
                      <WorkoutCard
                        key={`${currentWeek}-${day.day}-${day.kind ?? day.type}`}
                        day={day}
                        date={dayDates[i]}
                        completed={loggedDates.has(dayDates[i])}
                        isToday={dayDates[i] === today}
                        offPlanRun={day.type === 'rest' ? workouts.find((w) => w.date === dayDates[i] && Number(w.distance) > 0) ?? null : null}
                        {...actions(i)}
                      />
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* the road: where this week is, and what comes next */}
            {road && !planEnded && (
              <Link to="/plan" className="mt-8 block overflow-hidden rounded-card bg-surface transition hover:bg-surface-raised active:scale-[0.99]">
                <div className="p-5 pb-4">
                  <p className="display text-2xl text-zinc-50">{road.stage.label}</p>
                  <p className="mt-1 text-sm text-zinc-400">{t.journey.stageWeek(currentWeek - road.stage.from + 1, road.stage.weeks)}</p>
                  {road.next && (
                    <p className="mt-3 leading-snug text-zinc-200">
                      {milestoneText(road.next, Boolean(road.next.kind === 'finish' && profile.event_date))}
                      <span className="text-zinc-400"> {t.journey.inDays(daysBetween(today, road.next.date))}</span>
                    </p>
                  )}
                  {road.finish && <p className="mt-2 leading-snug text-zinc-400">{forecast(climb, road.finish.date)}</p>}
                </div>
                <SeasonRidge weeks={road.weeks} currentWeek={currentWeek} milestones={road.milestones} height={92} label={t.journey.routeLabel(currentWeek, road.weeks.length)} />
                <span className="flex min-h-[48px] items-center justify-between bg-surface-raised px-5 text-sm font-semibold text-zinc-100">
                  {t.journey.openPlan} <CaretRight size={16} aria-hidden />
                </span>
              </Link>
            )}

            {progress && <GoalProgressCard progress={progress} />}
            {/* Last week, reviewed (Pro and trial; Start sees what it would be). */}
            <WeeklyReview access={access} profile={profile} plans={plans} workouts={workouts} healthBreak={healthBreak} />

            <nav className="mt-8 divide-y divide-surface-line border-y border-surface-line" aria-label={t.today.more}>
              <MoreLink to="/log">{t.today.logAnother}</MoreLink>
              <MoreLink to="/teki">{t.history.link}</MoreLink>
              {!healthBreak && !planEnded && (
                <HealthBreakButton
                  plans={plans}
                  className={MORE_ROW}
                  onChanged={onBreak}
                />
              )}
              <MoreLink to="/onboarding?rebuild=1" note={planBuildNote(access)}>{t.dashboard.createNewPlan}</MoreLink>
            </nav>
          </div>
        </div>
      )}
      {moment && <MomentScreen {...moment} next={nextLine} userId={profile.id} knownKm={profile.longest_run_km} onClose={closeMoment} />}
    </main>
  )
}

const MORE_ROW = 'flex min-h-[52px] w-full items-center justify-between gap-3 py-2 text-left font-medium text-zinc-200 transition hover:text-white'

function MoreLink({ to, note, children }) {
  return (
    <Link to={to} className={MORE_ROW}>
      <span>
        {children}
        {note && <span className="block text-sm font-normal text-zinc-500">{note}</span>}
      </span>
      <CaretRight size={16} className="shrink-0 text-zinc-500" aria-hidden />
    </Link>
  )
}

const lower = (s = '') => s.charAt(0).toLowerCase() + s.slice(1)

/** "v nedeljo" would need declension, so: "nedelja" with how far away it is. */
const whenOf = (day, today) => {
  const n = daysBetween(today, day.date)
  return n === 1 ? t.journey.inDays(1) : n < 7 ? weekdayLongSl(day.date) : t.journey.inDays(n)
}
const nextUp = (day, today) => {
  return t.today.nextUp(whenOf(day, today), [lower(day.title), sessionSize(day)[0]].filter(Boolean).join(', '))
}

export const milestoneText = (m, isRace) =>
  m.kind === 'test' ? t.journey.test(m.km) : m.kind === 'first' ? t.journey.first(m.km) : isRace ? t.journey.race(m.km) : t.journey.goalDay(m.km)

const NO_EXTRAS = { archive: [], breaks: [], checkins: [] }

const forecast = (climb, date) => {
  const end = heightAtEnd(climb, date)
  return t.climb.forecast(t.climb.onGoalDay, metres(end.height), end.place)
}

/** What comes next, and a way to bring somebody along. */
function NextLine({ line, day, today }) {
  return (
    <div className="mt-3">
      <p className="max-w-[46ch] leading-relaxed text-zinc-300">{line}</p>
      <InviteLink when={whenOf(day, today)} size={sessionSize(day)[0]} />
    </div>
  )
}

function RestToday({ run, next, instead }) {
  return (
    <>
      <h1 id="today-title" className="text-5xl leading-[0.95] text-zinc-50 sm:text-6xl">{t.today.restTitle}</h1>
      <p className="mt-4 max-w-[46ch] leading-relaxed text-zinc-300">{run ? t.workout.offPlanRun(run.distance) : instead ? t.checkin.rested : t.today.restBody}</p>
      {next}
    </>
  )
}

/** The runner skipped onboarding: one clear way forward, logging still works. */
function NoPlan({ workouts, onCreate }) {
  return (
    <section className="mt-8 max-w-xl animate-fade-up">
      <h1 className="text-5xl leading-[0.95]">{t.dashboard.noPlanTitle}</h1>
      <p className="mt-4 max-w-[46ch] leading-relaxed text-zinc-300">{t.dashboard.noPlanBody}</p>
      <button onClick={onCreate} className="btn-primary mt-7 w-full">{t.dashboard.createPlan}</button>
      <Link to="/log" className="link mt-2 w-full justify-center !text-zinc-300">{t.dashboard.orLogRun}</Link>

      {workouts.length > 0 && (
        <div className="mt-10">
          <h2 className="display text-2xl">{t.dashboard.recentRuns}</h2>
          <ul className="mt-3 border-t border-surface-line">
            {workouts.slice(0, 5).map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-4 border-b border-surface-line py-3.5">
                <span className="text-sm text-zinc-400">{shortDate(w.date)}</span>
                <span className="font-semibold tabular">
                  {Number(w.distance) > 0 ? `${String(w.distance).replace('.', ',')} km, ${w.duration} min` : t.dashboard.missedWorkout}
                </span>
              </li>
            ))}
          </ul>
          <Link to="/teki" className="link">{t.history.link}</Link>
        </div>
      )}
    </section>
  )
}

const NOTICE_TONES = {
  error: 'bg-rose-500/10 text-rose-100',
  warn: 'bg-amber-500/10 text-amber-100',
  neutral: 'bg-surface text-zinc-200',
}

/** An inline message: an icon and one short paragraph. */
function Notice({ tone, icon: Icon, children }) {
  return (
    <p className={`mt-4 flex items-start gap-2.5 rounded-xl p-3.5 text-sm leading-relaxed animate-fade-in ${NOTICE_TONES[tone]}`}>
      <Icon size={18} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** The dashboard's shape while it loads, instead of a spinner. */
function DashboardSkeleton() {
  return (
    <main className="mx-auto max-w-xl px-5 pt-[max(1.25rem,env(safe-area-inset-top))] lg:max-w-5xl lg:px-10 lg:pt-10" aria-busy="true">
      <div className="skeleton h-4 w-32" />
      <div className="skeleton mt-8 h-12 w-56" />
      <div className="skeleton mt-4 h-6 w-36" />
      <div className="skeleton mt-6 h-[84px]" />
      <div className="skeleton mt-8 h-[52px] rounded-full" />
      <div className="mt-12 space-y-3">
        {[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}
      </div>
    </main>
  )
}
