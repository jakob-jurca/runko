import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, Pressable, Share, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { getWorkouts, getActiveBreak, addWorkout, startOfWeekISO, addDaysISO, weekStartISO, currentWeekNumber, todayISO } from '../../../src/core/db'
import { weekdayDateSl, fullDateSl } from '../../../src/core/dates'
import { plannedWorkoutRow } from '../../../src/core/logging'
import { motivationalMessage } from '../../../src/core/ai'
import { adaptCurrentWeekIfNeeded, answerLongRunOffer, getHydratedPlans, moveSessionInWeek } from '../../../src/core/plan'
import { extensionOffer } from '../../../src/core/planning/long-extension.js'
import { moveTargets } from '../../../src/core/planning/move.js'
import { journey, daysBetween } from '../../../src/core/journey'
import { goalProgress, repeatParams } from '../../../src/core/goal-progress'
import { climb as climbOf, awayFor, heightAtEnd, withoutBreak } from '../../../src/core/climb'
import { ALL_RUNS, getClimbExtras } from '../../../src/core/habit'
import { metres, t } from '../../../src/core/strings'
import { friendlyError } from '../../../src/core/errors'
import { ClimbCard } from '../../components/Climb'
import Comeback from '../../components/Comeback'
import DayCheck from '../../components/DayCheck'
import { BlockEndCard, GoalProgressCard, RaceEndCard } from '../../components/GoalProgress'
import { HealthBreakButton, HealthBreakNotice } from '../../components/HealthBreak'
import Icon from '../../components/Icon'
import Logo from '../../components/Logo'
import MomentScreen from '../../components/Moment'
import { LongRunOffer, NewPlanOffer } from '../../components/Offers'
import ReportAnswer from '../../components/ReportAnswer'
import { SeasonRidge } from '../../components/Ridge'
import WeeklyReview from '../../components/WeeklyReview'
import WorkoutCard, { SessionBody } from '../../components/WorkoutCard'
import { Button, ErrorText, LinkRow, LinkText, Notice, Screen, Skeleton, Text, Title } from '../../components/ui'
import { planNote } from '../../lib/neutral'
import { note } from '../../lib/notes'
import { syncReminders } from '../../lib/notifications'
import { withCopy } from '../../lib/offline'
import { milestoneText, nextUp, sessionSize, whenOf } from '../../lib/session'
import { colors } from '../../lib/theme'

const FALLBACK_QUOTES = [
  'Vsak tek je opeka v zidu. Danes položi svojo.',
  'Počasi je gladko, gladko je hitro. Se vidiva zunaj.',
  'Najtežji korak je tisti skozi vrata.',
  'Doslednost premaga intenzivnost. Kar pojavljaj se.',
]
const NO_EXTRAS = { archive: [], breaks: [], checkins: [] }
const EMPTY = { plans: [], workouts: [], healthBreak: null, extras: NO_EXTRAS }

async function loadToday(profile, fresh = false) {
  const [plans, workouts, healthBreak, extras] = await Promise.all([
    getHydratedPlans(profile),
    getWorkouts(profile.id, { limit: ALL_RUNS, fresh }),
    getActiveBreak(profile.id).catch(() => null),
    getClimbExtras(profile.id).catch(() => NO_EXTRAS),
  ])
  return { plans, workouts, healthBreak, extras }
}

/** Danes: today's session first, then everything it belongs to. */
export default function Today() {
  const { profile, access, ai } = useAuth()
  const router = useRouter()
  const [data, setData] = useState(null)
  const [stale, setStale] = useState(false)
  const [loadError, setLoadError] = useState(false)
  // The day itself is state: an app left open overnight wakes up on the right one.
  const [today, setToday] = useState(todayISO)
  const [message, setMessage] = useState(null) // { text, byAi }
  const [adaptedNote, setAdaptedNote] = useState(false)
  const [quickLoggingDay, setQuickLoggingDay] = useState(null)
  const [logError, setLogError] = useState('')
  // The run just logged here: { before, after, run }, shown as a full screen.
  const [moment, setMoment] = useState(null)
  const scroll = useRef(null)
  const latestLoad = useRef(0)

  const { plans, workouts, healthBreak, extras } = data ?? EMPTY
  const patch = useCallback((change) => setData((d) => (d ? { ...d, ...(typeof change === 'function' ? change(d) : change) } : d)), [])

  const load = useCallback(async (fresh = false) => {
    const mine = ++latestLoad.current
    setToday(todayISO())
    setLoadError(false)
    try {
      let latest = null
      await withCopy(profile.id, 'today', () => loadToday(profile, fresh), (value, old) => {
        if (mine !== latestLoad.current) return
        latest = old ? null : value
        setData(value)
        setStale(old)
      })
      if (!latest || mine !== latestLoad.current) return
      // A new week started: quietly re-fit its plan to last week's logs.
      const adapted = await adaptCurrentWeekIfNeeded(profile, latest.plans, latest.workouts).catch(() => null)
      if (adapted && mine === latestLoad.current) {
        patch((d) => ({ plans: d.plans.map((row) => (row.week_number === adapted.week_number ? adapted : row)) }))
        setAdaptedNote(true)
      }
    } catch (err) {
      console.warn('[today] load failed:', err?.message)
      if (mine === latestLoad.current) setLoadError(true)
    }
  }, [profile, patch])

  // Every time the tab comes back, and every time the app does.
  useFocusEffect(useCallback(() => { load() }, [load]))
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && load(true))
    return () => sub.remove()
  }, [load])

  // Whatever changed here changes what the phone should remind of.
  useEffect(() => {
    if (data && !stale) syncReminders(profile.id, { plans: data.plans, runs: data.workouts, breaks: data.healthBreak ? [data.healthBreak] : [] })
  }, [data, stale, profile.id])

  const currentWeek = useMemo(() => currentWeekNumber(plans), [plans])
  const lastWeek = plans.length ? plans[plans.length - 1].week_number : 1
  const currentPlan = plans.find((p) => p.week_number === currentWeek) ?? null
  const currentStart = useMemo(() => weekStartISO(plans, currentWeek), [plans, currentWeek])
  const dayDates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysISO(currentStart, i)), [currentStart])

  // The coach's line: one AI call a day at most, and only where it is allowed.
  const loaded = data !== null
  useEffect(() => {
    if (!loaded) return
    const key = `runko_motd_${profile.id}_${today}`
    for (const k of note.keys()) if (k.startsWith('runko_motd_') && k !== key) note.drop(k)
    const cached = note.get(key)
    if (cached && ai === 'allowed') return setMessage({ text: cached, byAi: true })
    const fallback = { text: FALLBACK_QUOTES[new Date().getDate() % FALLBACK_QUOTES.length], byAi: false }
    if (!currentPlan || stale || ai !== 'allowed') return setMessage(fallback)
    let live = true
    motivationalMessage(profile, currentPlan, workouts.filter((w) => w.date >= startOfWeekISO()))
      .then((m) => {
        note.set(key, m.trim())
        if (live) setMessage({ text: m.trim(), byAi: true })
      })
      .catch(() => live && setMessage(fallback))
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPlan?.id, loaded, ai, today])

  const days = currentPlan?.plan_json?.days ?? []
  const loggedDates = useMemo(() => new Set(workouts.filter((w) => Number(w.distance) > 0).map((w) => w.date)), [workouts])
  // A plan whose last week is behind us can never line up with a run of today.
  const planEnded = plans.length > 0 && weekStartISO(plans, lastWeek) < startOfWeekISO()
  const againstAdvice = Boolean(plans[0]?.plan_json?.planning?.against_advice)
  const todaysRun = workouts.find((w) => w.date === today && Number(w.distance) > 0)
  const todaysRunUnshown = Boolean(todaysRun) && !dayDates.includes(today)

  const progress = useMemo(() => (plans.length ? goalProgress({ plans, workouts }) : null), [plans, workouts])
  const showBlockEnd = progress && (progress.inLastWeek || progress.ended)
  const planStart = plans.length ? weekStartISO(plans, plans[0].week_number) : null
  const planRuns = planStart ? workouts.filter((w) => w.date >= planStart && Number(w.distance) > 0) : []
  const planKm = Math.round(planRuns.reduce((n, w) => n + Number(w.distance), 0) * 10) / 10
  const longOffer = planEnded || !plans.length ? null : extensionOffer({ plans, workouts, currentWeek, planStart, resting: Boolean(healthBreak) })
  const rebuild = (extra) => router.push(`/onboarding?rebuild=1${extra ? `&${extra}` : ''}`)
  const nextAfterRace = (choice) => rebuild(choice === 'recover' ? 'next=switch&main=navada&weeks=4&level=1' : `next=${choice}`)
  const nextBlock = (choice) => rebuild(choice === 'repeat' ? repeatParams(progress.goal) : `next=${choice}`)

  const todayIndex = dayDates.indexOf(today)
  const todayDay = !planEnded && todayIndex >= 0 ? days[todayIndex] ?? null : null
  const todayDone = loggedDates.has(today)
  const planned = days.filter((d) => d.type !== 'rest').length
  const done = days.filter((d, i) => d.type !== 'rest' && loggedDates.has(dayDates[i])).length

  const road = useMemo(() => (plans.length ? journey({ plans, workouts, currentWeek, today }) : null), [plans, workouts, currentWeek, today])
  const upcoming = road?.weeks.flatMap((w) => w.days).find((d) => d.type !== 'rest' && d.date > today) ?? null
  const nextLine = upcoming ? nextUp(upcoming, today) : null

  const climb = useMemo(() => climbOf({ plans, workouts, ...extras, today }), [plans, workouts, extras, today])
  const away = !plans.length || planEnded || healthBreak ? null : awayFor(climb, extras.breaks)
  // Answering "holiday" pauses the gap, which ends the "away": the card stays to say so.
  const lastAway = useRef(null)
  if (away) lastAway.current = away
  const restingToday = extras.checkins.some((c) => c.date === today && c.kind === 'rest')
  const addBreak = (row) => patch((d) => ({ extras: { ...d.extras, breaks: [...d.extras.breaks, row] } }))
  const onBreak = (changed, row) => patch((d) => ({ plans: changed, healthBreak: row, extras: { ...d.extras, breaks: [...d.extras.breaks, row] } }))

  /** One tap: the planned session exactly as prescribed. The saved row goes straight into the screen. */
  const quickLog = async (day, date) => {
    const row = plannedWorkoutRow(day, { userId: profile.id, date })
    if (!row || quickLoggingDay) return
    setQuickLoggingDay(day.day)
    setLogError('')
    try {
      const saved = await addWorkout(row)
      const now = { plans, ...extras, today }
      setMoment({ before: climbOf({ ...now, workouts }), after: climbOf({ ...now, workouts: [saved, ...workouts] }), run: saved })
      patch((d) => ({ workouts: [saved, ...d.workouts] }))
    } catch (err) {
      setLogError(friendlyError(err))
    } finally {
      setQuickLoggingDay(null)
    }
  }
  const closeMoment = () => {
    setMoment(null)
    scroll.current?.scrollTo?.({ y: 0, animated: false })
  }

  // Which free days a session of this week may go to.
  const moveCtx = { dates: dayDates, today, logged: loggedDates }
  const moveOptionsFor = (i) => (currentPlan?.plan_json?.days && !planEnded
    ? moveTargets(days, i, moveCtx).map((to) => ({ index: to, label: weekdayDateSl(dayDates[to]), long: fullDateSl(dayDates[to]) }))
    : [])
  const moveTo = async (from, to) => {
    setLogError('')
    try {
      const saved = await moveSessionInWeek(profile, currentWeek, from, to, moveCtx)
      patch((d) => ({ plans: d.plans.map((row) => (row.week_number === saved.week_number ? saved : row)) }))
    } catch (err) {
      setLogError(err.userFacing ? err.message : friendlyError(err))
    }
  }

  if (loadError && !data) {
    return (
      <Screen contentClassName="flex-grow justify-center">
        <Icon name="WarningCircle" size={32} color={colors.amber} />
        <Text className="mt-4 text-lg leading-relaxed text-zinc-200">{t.dashboard.loadFailed}</Text>
        <Button className="mt-6" title={t.auth.retry} onPress={() => load(true)} />
      </Screen>
    )
  }
  if (!data) return <TodaySkeleton />

  const actions = (i) => ({
    canLog: !planEnded, locked: false, onQuickLog: quickLog, quickLogging: quickLoggingDay === days[i].day,
    moveOptions: moveOptionsFor(i), onMove: (to) => moveTo(i, to),
  })
  const restShown = todayDay && (todayDay.type === 'rest' || (restingToday && !todayDone))

  return (
    <Screen scrollRef={scroll} onRefresh={() => load(true)}>
      <View className="flex-row items-center justify-between gap-4">
        <Text className="text-sm text-zinc-400">{fullDateSl(today)}</Text>
        <Logo size={36} />
      </View>
      {stale && <Notice icon="WifiSlash" className="mt-3">{t.mobile.offline}</Notice>}

      {plans.length === 0 ? <NoPlan workouts={workouts} router={router} /> : (
        <>
          {/* Injury or illness changes what today means, so it comes first. */}
          {healthBreak && <HealthBreakNotice breakRow={healthBreak} plans={plans} onUndone={(restored) => patch((d) => ({ plans: restored, healthBreak: null, extras: withoutBreak(d.extras, healthBreak.id) }))} />}
          {lastAway.current && !healthBreak && <Comeback away={lastAway.current} climb={climb} userId={profile.id} plans={plans} onPaused={addBreak} onBreak={onBreak} />}

          {todayDay && (
            <View className="mt-5">
              {restShown ? (
                <>
                  <Title className="text-[56px] leading-[54px]">{t.today.restTitle}</Title>
                  <Text className="mt-4 text-base leading-relaxed text-zinc-300">{todaysRun ? t.workout.offPlanRun(todaysRun.distance) : todayDay.type !== 'rest' ? t.checkin.rested : t.today.restBody}</Text>
                  {upcoming && <NextLine line={nextLine} day={upcoming} today={today} />}
                </>
              ) : (
                <>
                  <Title className="text-[56px] leading-[54px]">{todayDay.title}</Title>
                  <View className="mt-3 flex-row flex-wrap items-center gap-x-4 gap-y-1">
                    {sessionSize(todayDay).map((x) => <Text key={x} className="display text-2xl text-zinc-300">{x}</Text>)}
                    {todayDone && (
                      <View className="flex-row items-center gap-1.5">
                        <Icon name="Check" size={20} color={colors.primaryLight} />
                        <Text className="display text-2xl text-primary-light">{t.today.done}</Text>
                      </View>
                    )}
                  </View>
                  {todayDone && upcoming && <NextLine line={nextLine} day={upcoming} today={today} />}
                  <View className="mt-5"><SessionBody day={todayDay} date={today} completed={todayDone} featured {...actions(todayIndex)} /></View>
                </>
              )}
              <ErrorText className="mt-3">{logError}</ErrorText>
            </View>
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
              onChecked={(row) => patch((d) => ({ extras: { ...d.extras, checkins: [...d.extras.checkins.filter((c) => c.date !== row.date), row] } }))}
              onBreak={onBreak}
            />
          )}
          {!planEnded && <ClimbCard climb={climb} userId={profile.id} />}

          {longOffer && <LongRunOffer offer={longOffer} onAnswer={async (painFree) => patch({ plans: await answerLongRunOffer(profile, { weeks: longOffer.weeks, painFree }) })} />}
          {!planEnded && !healthBreak && <NewPlanOffer plans={plans} workouts={workouts} today={today} userId={profile.id} access={access} />}
          {planEnded && progress && !showBlockEnd && <Notice tone="amber" className="mt-4">{t.dashboard.planEnded}</Notice>}
          {againstAdvice && !planEnded && <Notice tone="amber" icon="WarningCircle" className="mt-4">{t.dashboard.againstAdvice}</Notice>}
          {todaysRunUnshown && <Notice icon="CheckCircle" className="mt-4">{t.dashboard.loggedOutsidePlan(`${String(todaysRun.distance).replace('.', ',')} km`)}</Notice>}
          {adaptedNote && <Notice className="mt-4">{t.dashboard.adaptedNote}</Notice>}
          {showBlockEnd && <BlockEndCard progress={progress} onNext={nextBlock} />}
          {planEnded && !progress && <RaceEndCard runs={planRuns.length} km={planKm} onNext={nextAfterRace} />}

          <View className="mt-8 border-t border-surface-line pt-5">
            <Text accessibilityRole="header" className="font-semibold text-zinc-100">{message?.byAi ? t.chat.title : t.nav.coach}</Text>
            {message ? <Text className="mt-1 leading-relaxed text-zinc-300">{message.text}</Text> : <Skeleton className="mt-2 h-4 w-3/4" />}
            <View className="flex-row flex-wrap gap-x-6">
              <LinkText onPress={() => router.navigate('/chat')}>{t.today.askCoach}</LinkText>
              {message?.byAi && <ReportAnswer place="today" text={message.text} onHide={() => setMessage({ text: FALLBACK_QUOTES[0], byAi: false })} />}
            </View>
          </View>

          {!planEnded && (
            <View className="mt-8">
              <View className="flex-row items-baseline justify-between gap-3">
                <Text accessibilityRole="header" className="display text-2xl text-zinc-50">{t.dashboard.thisWeek}</Text>
                <Text className="text-sm text-zinc-400">{t.journey.doneOf(done, planned)}</Text>
              </View>
              {currentPlan?.plan_json?.focus && <Text className="mt-1.5 leading-relaxed text-zinc-300">{currentPlan.plan_json.focus}</Text>}
              {days.length === 0 ? <Text className="mt-4 text-zinc-400">{t.dashboard.emptyWeek}</Text> : (
                <View className="mt-3 border-t border-surface-line">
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
                </View>
              )}
            </View>
          )}

          {road && !planEnded && <RoadCard road={road} climb={climb} currentWeek={currentWeek} today={today} isRace={Boolean(profile.event_date)} onPress={() => router.navigate('/plan')} />}
          {progress && <GoalProgressCard progress={progress} />}
          <WeeklyReview access={access} ai={ai} profile={profile} plans={plans} workouts={workouts} healthBreak={healthBreak} />

          <View className="mt-8 border-t border-surface-line">
            <LinkRow title={t.today.logAnother} onPress={() => router.navigate({ pathname: '/log', params: { from: String(Date.now()) } })} />
            <LinkRow title={t.history.link} onPress={() => router.push('/teki')} />
            {!healthBreak && !planEnded && <HealthBreakButton plans={plans} row onChanged={onBreak} />}
            <LinkRow title={t.dashboard.createNewPlan} detail={planNote(access)} onPress={() => rebuild('')} />
          </View>
        </>
      )}
      {moment && <MomentScreen {...moment} next={nextLine} userId={profile.id} knownKm={profile.longest_run_km} onClose={closeMoment} />}
    </Screen>
  )
}

/** The road: where this week is, and what comes next. */
function RoadCard({ road, climb, currentWeek, today, isRace, onPress }) {
  const end = road.finish && heightAtEnd(climb, road.finish.date)
  const next = road.next && `${milestoneText(road.next, road.next.kind === 'finish' && isRace)} ${t.journey.inDays(daysBetween(today, road.next.date))}`
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[road.stage.label, next, t.journey.openPlan].filter(Boolean).join('. ')} className="mt-8 overflow-hidden rounded-card bg-surface active:opacity-80">
      <View className="p-5 pb-4">
        <Text className="display text-2xl text-zinc-50">{road.stage.label}</Text>
        <Text className="mt-1 text-sm text-zinc-400">{t.journey.stageWeek(currentWeek - road.stage.from + 1, road.stage.weeks)}</Text>
        {next && <Text className="mt-3 leading-snug text-zinc-200">{next}</Text>}
        {end && <Text className="mt-2 leading-snug text-zinc-400">{t.climb.forecast(t.climb.onGoalDay, metres(end.height), end.place)}</Text>}
      </View>
      <SeasonRidge weeks={road.weeks} currentWeek={currentWeek} milestones={road.milestones} height={92} />
      <View className="min-h-[48px] flex-row items-center justify-between bg-surface-raised px-5">
        <Text className="text-sm font-semibold text-zinc-100">{t.journey.openPlan}</Text>
        <Icon name="CaretRight" size={16} color={colors.zinc[300]} />
      </View>
    </Pressable>
  )
}

/** What comes next, and a way to bring somebody along: one plain sentence, no link, no data. */
function NextLine({ line, day, today }) {
  const invite = () => Share.share({ message: t.share.inviteText(whenOf(day, today), sessionSize(day)[0]) }).catch(() => {})
  return (
    <View className="mt-3">
      <Text className="leading-relaxed text-zinc-300">{line}</Text>
      <LinkText tone="plain" icon="UserPlus" onPress={invite}>{t.share.invite}</LinkText>
    </View>
  )
}

/** The runner skipped onboarding: one clear way forward, logging still works. */
function NoPlan({ workouts, router }) {
  return (
    <View className="mt-8">
      <Title>{t.dashboard.noPlanTitle}</Title>
      <Text className="mt-4 leading-relaxed text-zinc-300">{t.dashboard.noPlanBody}</Text>
      <Button className="mt-7" title={t.dashboard.createPlan} onPress={() => router.push('/onboarding?rebuild=1')} />
      <LinkText tone="plain" className="mt-2 self-center" onPress={() => router.navigate('/log')}>{t.dashboard.orLogRun}</LinkText>
      {workouts.length > 0 && (
        <View className="mt-10">
          <Text accessibilityRole="header" className="display text-2xl text-zinc-50">{t.dashboard.recentRuns}</Text>
          <View className="mt-3 border-t border-surface-line">
            {workouts.slice(0, 5).map((w) => (
              <View key={w.id} className="flex-row items-center justify-between gap-4 border-b border-surface-line py-3.5">
                <Text className="text-sm text-zinc-400">{weekdayDateSl(w.date)}</Text>
                <Text className="font-semibold">{Number(w.distance) > 0 ? `${String(w.distance).replace('.', ',')} km, ${w.duration} min` : t.dashboard.missedWorkout}</Text>
              </View>
            ))}
          </View>
          <LinkText onPress={() => router.push('/teki')}>{t.history.link}</LinkText>
        </View>
      )}
    </View>
  )
}

function TodaySkeleton() {
  return (
    <Screen>
      <View accessible accessibilityLabel={t.common.loading}>
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-8 h-12 w-56" />
        <Skeleton className="mt-4 h-6 w-36" />
        <Skeleton className="mt-6 h-[84px]" />
        <Skeleton className="mt-8 h-[52px] rounded-full" />
        <Skeleton className="mt-12 h-14" />
        <Skeleton className="mt-3 h-14" />
        <Skeleton className="mt-3 h-14" />
      </View>
    </Screen>
  )
}
