import { useCallback, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { currentWeekNumber, getActiveBreak, getWorkouts, todayISO } from '../../../src/core/db'
import { dayMonthShortSl, fullDateSl } from '../../../src/core/dates'
import { getHydratedPlans } from '../../../src/core/plan'
import { journey, daysBetween } from '../../../src/core/journey'
import { t } from '../../../src/core/strings'
import { HealthBreakButton, HealthBreakNotice } from '../../components/HealthBreak'
import Icon from '../../components/Icon'
import { SeasonRidge } from '../../components/Ridge'
import WorkoutCard from '../../components/WorkoutCard'
import { Button, LinkRow, Notice, Screen, Skeleton, Text, Title } from '../../components/ui'
import { planNote } from '../../lib/neutral'
import { withCopy } from '../../lib/offline'
import { milestoneText } from '../../lib/session'
import { colors } from '../../lib/theme'

const J = t.journey
const comma = (n) => String(n).replace('.', ',')
const lower = (x) => x.charAt(0).toLowerCase() + x.slice(1)

/** The plan as a road: the season as one line, then its stages, weeks and sessions. */
export default function Plan() {
  const { profile, access } = useAuth()
  const router = useRouter()
  const [data, setData] = useState(null)
  const [stale, setStale] = useState(false)
  const [loadError, setLoadError] = useState(false)
  // null: the current stage; false: all closed; a number: that stage.
  const [picked, setPicked] = useState(null)

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      await withCopy(profile.id, 'plan', async () => {
        const [plans, workouts, healthBreak] = await Promise.all([
          getHydratedPlans(profile),
          getWorkouts(profile.id, { limit: 200 }).catch(() => []), // done marks are a bonus
          getActiveBreak(profile.id).catch(() => null),
        ])
        return { plans, workouts, healthBreak }
      }, (value, old) => {
        setData(value)
        setStale(old)
      })
    } catch (err) {
      console.warn('[plan] load failed:', err?.message)
      setLoadError(true)
    }
  }, [profile])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const { plans, workouts, healthBreak } = data ?? { plans: [], workouts: [], healthBreak: null }
  const currentWeek = useMemo(() => currentWeekNumber(plans), [plans])
  const today = todayISO()
  const road = useMemo(() => journey({ plans, workouts, currentWeek, today }), [plans, workouts, currentWeek, today])
  const logged = useMemo(() => new Set(workouts.filter((x) => Number(x.distance) > 0).map((x) => x.date)), [workouts])

  if (loadError && !data) {
    return (
      <Screen contentClassName="flex-grow justify-center">
        <Icon name="WarningCircle" size={32} color={colors.amber} />
        <Text className="mt-4 text-lg leading-relaxed text-zinc-200">{t.dashboard.loadFailed}</Text>
        <Button className="mt-6" title={t.auth.retry} onPress={load} />
      </Screen>
    )
  }
  if (!data) {
    return (
      <Screen>
        <View accessible accessibilityLabel={t.common.loading}>
          <Skeleton className="mt-2 h-12 w-56" />
          <Skeleton className="mt-4 h-5 w-40" />
          <Skeleton className="mt-6 h-[150px]" />
          <Skeleton className="mt-8 h-16" />
          <Skeleton className="mt-4 h-16" />
        </View>
      </Screen>
    )
  }
  if (!road) {
    return (
      <Screen onRefresh={load}>
        <Title className="mt-6">{t.dashboard.noPlanTitle}</Title>
        <Text className="mt-4 leading-relaxed text-zinc-300">{t.dashboard.noPlanBody}</Text>
        <Button className="mt-7" title={t.dashboard.createPlan} onPress={() => router.push('/onboarding?rebuild=1')} />
      </Screen>
    )
  }

  const first = plans[0].plan_json || {}
  const explain = first.planning?.explain
  const isRace = Boolean(profile.event_date) && road.finish?.kind === 'finish'
  const title = road.finish ? J.distance(road.finish.km) : first.goal_plan ? t.goals.items[first.goal_plan.main]?.label ?? t.plan.title : t.plan.title
  // Paces mean nothing to someone still learning to run.
  const hasWalkRun = road.weeks.some((w) => w.unit === 'time')
  const openIndex = picked === null ? road.stage.index : picked
  const openStage = road.stages.find((s) => s.index === openIndex) ?? null
  const paces = Object.entries(first.paces ?? {}).filter(([name, p]) => p?.label && t.plan.paceNames[name])

  return (
    <Screen onRefresh={load}>
      <Title className="mt-2">{title}</Title>
      <Text className="mt-3 leading-relaxed text-zinc-300">
        {road.finish ? `${fullDateSl(road.finish.date)}${road.daysToFinish >= 0 ? `, ${J.inDays(road.daysToFinish)}` : ''}` : J.weeksCount(road.weeks.length)}
      </Text>
      {stale && <Notice icon="WifiSlash" className="mt-3">{t.mobile.offline}</Notice>}

      <View className="mt-4">
        <SeasonRidge weeks={road.weeks} currentWeek={currentWeek} milestones={road.milestones} focus={openStage && openStage.state !== 'now' ? openStage : null} height={150} bleed={20} label={J.routeLabel(currentWeek, road.weeks.length)} />
      </View>
      {road.doneRuns > 0 && <Text className="mt-3 text-sm text-zinc-400">{J.totals(road.doneRuns, road.doneKm)}</Text>}
      {healthBreak && <HealthBreakNotice breakRow={healthBreak} plans={plans} onUndone={(restored) => setData((d) => ({ ...d, plans: restored, healthBreak: null }))} />}

      <View className="mt-8">
        {road.stages.map((s) => (
          <Stage
            key={s.index}
            stage={s}
            last={s.index === road.stages.length - 1}
            currentWeek={currentWeek}
            today={today}
            open={openIndex === s.index}
            onToggle={() => setPicked(openIndex === s.index ? false : s.index)}
            logged={logged}
            isRace={isRace}
          />
        ))}
      </View>

      {first.intro && (
        <View className="mt-10">
          <Heading>{t.plan.coachNote}</Heading>
          <Text className="mt-2 leading-relaxed text-zinc-300">{first.intro}</Text>
          {explain && <Verdict explain={explain} />}
        </View>
      )}
      {paces.length > 0 && !hasWalkRun && (
        <View className="mt-10">
          <Heading>{t.plan.yourPaces}</Heading>
          <View className="mt-3 border-t border-surface-line">
            {paces.map(([name, p]) => (
              <View key={name} accessible className="flex-row items-baseline justify-between gap-4 border-b border-surface-line py-3">
                <Text className="flex-1 text-zinc-300">{t.plan.paceNames[name]}</Text>
                <Text className="font-semibold">{p.label}/km</Text>
              </View>
            ))}
          </View>
          <Text className="mt-3 text-sm leading-relaxed text-zinc-400">{t.plan.rangeNote}</Text>
        </View>
      )}
      <View className="mt-10">
        <Heading>{t.plan.changeTitle}</Heading>
        <View className="mt-3 border-t border-surface-line">
          {!healthBreak && !road.ended && <HealthBreakButton row plans={plans} onChanged={(changed, row) => setData((d) => ({ ...d, plans: changed, healthBreak: row }))} />}
          <LinkRow title={t.dashboard.createNewPlan} detail={planNote(access)} onPress={() => router.push('/onboarding?rebuild=1')} />
        </View>
      </View>
    </Screen>
  )
}

const Heading = ({ children }) => <Text accessibilityRole="header" className="display text-2xl text-zinc-50">{children}</Text>

/** One stage on the road: a mark on the line, what it builds, and its weeks. */
function Stage({ stage: s, last, currentWeek, today, open, onToggle, logged, isRace }) {
  const now = s.state === 'now'
  const done = s.state === 'done'
  // Tests and first-time distances have their own list below.
  const sessions = s.sessions.filter((x) => !/^(Mejnik|Preizkus)/.test(x)).slice(0, 5)
  const sub = now
    ? `${J.youAreHere}, ${J.stageWeek(currentWeek - s.from + 1, s.weeks)}`
    : `${dayMonthShortSl(s.start)} - ${dayMonthShortSl(s.end)}, ${J.weeksCount(s.weeks)}`
  return (
    <View className={`pl-9 ${last ? '' : 'pb-7'}`}>
      {!last && <View className={`absolute bottom-0 left-[9px] top-3 w-0.5 ${done ? 'bg-primary' : 'bg-zinc-800'}`} />}
      <View className={`absolute left-0 top-1.5 h-5 w-5 items-center justify-center rounded-full ${done ? 'bg-primary' : now ? 'border-[3px] border-primary bg-zinc-50' : 'border-2 border-zinc-600 bg-canvas'}`}>
        {done && <Icon name="Check" size={11} color={colors.canvas} />}
      </View>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${s.label}, ${sub}`} className="min-h-[52px] flex-row items-start justify-between gap-3 active:opacity-70">
        <View className="flex-1">
          <Text className={`display text-[28px] leading-[32px] ${s.state === 'ahead' && !open ? 'text-zinc-300' : 'text-zinc-50'}`}>{s.label}</Text>
          <Text className="mt-1 text-sm text-zinc-400">{sub}</Text>
        </View>
        <View className="mt-2" style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Icon name="CaretDown" size={18} color={colors.zinc[500]} /></View>
      </Pressable>
      {!open && s.milestones.length > 0 && <Text className="mt-1.5 text-sm text-zinc-300">{s.milestones.map((m) => milestoneText(m, isRace)).join(', ')}</Text>}
      {open && (
        <View className="mt-3">
          <Text className="leading-relaxed text-zinc-200">{s.note}</Text>
          {sessions.length > 0 && (
            <View className="mt-4">
              <Text className="text-sm text-zinc-400">{J.keySessions}</Text>
              <Text className="mt-0.5 leading-relaxed text-zinc-100">{sessions.map((x, i) => (i ? lower(x) : x)).join(', ')}</Text>
            </View>
          )}
          {s.milestones.length > 0 && (
            <View className="mt-3">
              <Text className="text-sm text-zinc-400">{J.milestones}</Text>
              {s.milestones.map((m) => (
                <Text key={`${m.week}${m.kind}`} className="mt-0.5 text-zinc-100">
                  {milestoneText(m, isRace)}<Text className="text-zinc-400">, {m.date >= today ? J.inDays(daysBetween(today, m.date)) : dayMonthShortSl(m.date)}</Text>
                </Text>
              ))}
            </View>
          )}
          {done && <Text className="mt-3 text-sm text-zinc-300">{J.doneOf(s.done, s.planned).replace(/^./, (c) => c.toUpperCase())}.</Text>}
          <View className="mt-5 border-t border-surface-line">
            {s.list.map((w) => <Week key={w.week_number} week={w} isNow={w.week_number === currentWeek && now} logged={logged} today={today} />)}
          </View>
        </View>
      )}
    </View>
  )
}

/** A week as one row; opens to its days, and each day to its session. */
function Week({ week: w, isNow, logged, today }) {
  const [open, setOpen] = useState(false)
  const past = w.days[6]?.date < today
  const runs = w.days.filter((d) => d.type !== 'rest')
  const done = runs.filter((d) => logged.has(d.date)).length
  const size = w.unit === 'time' ? `${w.minutes} min` : `${comma(w.km)} km`
  const when = `${isNow ? J.thisWeek : dayMonthShortSl(w.start)}${w.is_recovery ? `, ${J.lighter}` : ''}`
  return (
    <View className="border-b border-surface-line">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={[`${w.week_number}.`, weekTitle(w), when, size].join(', ')}
        className="min-h-[60px] flex-row items-center gap-3 py-2.5 active:opacity-70"
      >
        <Text className={`display w-9 text-xl ${isNow ? 'text-primary-light' : past ? 'text-zinc-500' : 'text-zinc-300'}`}>{w.week_number}.</Text>
        <View className="flex-1">
          <Text className="leading-snug text-zinc-100">{weekTitle(w)}</Text>
          <Text className="text-sm text-zinc-400">{when}</Text>
        </View>
        <View className="items-end">
          <Text className="text-sm font-semibold text-zinc-200">{size}</Text>
          {past && <Text className="text-sm text-zinc-500">{t.today.weekDone(done, runs.length)}</Text>}
        </View>
      </Pressable>
      {open && (
        <View className="mb-4 border-t border-surface-line pl-3">
          {w.days.map((d) => <WorkoutCard key={d.day} day={d} date={d.date} completed={logged.has(d.date)} isToday={d.date === today} locked canLog={false} />)}
        </View>
      )}
    </View>
  )
}

/** What a runner would call this week: its sessions, not its number. */
function weekTitle(w) {
  const runs = w.days.filter((d) => d.type !== 'rest')
  const named = runs.filter((d) => !['easy', 'recovery', 'shakeout', 'time_easy', 'time_short'].includes(d.kind ?? d.type))
  const list = [...new Set((named.length ? named : runs).map((d) => d.title))]
  return list.slice(0, 2).map((x, i) => (i ? lower(x) : x)).join(', ')
}

/** What kind of plan this is, how the goal was judged, and what was built instead of an unsafe one. */
function Verdict({ explain }) {
  const swapped = explain.verdict === 'unsafe' && !explain.against_advice
  const rows = [
    explain.verdict_label && [t.plan.verdictLabel, explain.verdict_label],
    explain.against_advice && explain.other_options?.[0] && [t.plan.saferOption, explain.other_options[0]],
    swapped && explain.original_goal_text && [t.plan.originalGoal, explain.original_goal_text],
    swapped && explain.original_goal_text && [t.plan.builtFor, explain.adopted_goal_text],
    swapped && explain.other_options?.[0] && [t.plan.otherOption, explain.other_options[0]],
    explain.verdict === 'stretch' && explain.fallback_text && [t.plan.fallbackLabel, explain.fallback_text],
  ].filter(Boolean)
  return (
    <View className="mt-3 gap-2">
      {explain.against_advice && <Text className="font-semibold text-amber-200">{t.plan.againstAdvice}</Text>}
      {rows.map(([label, text]) => (
        <View key={label} accessible className="flex-row gap-3">
          <Text className="w-[112px] text-sm text-zinc-400">{label}</Text>
          <Text className="flex-1 text-sm leading-relaxed text-zinc-100">{text}</Text>
        </View>
      ))}
    </View>
  )
}
