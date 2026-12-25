import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Redirect, useRouter } from 'expo-router'
import { useAuth } from '../context/AuthContext'
import { climb as climbOf, heightAtEnd, DAY_M } from '../../src/core/climb'
import { getClimbInput } from '../../src/core/habit'
import { addDaysISO, weekdayLongSl } from '../../src/core/dates'
import { daysBetween, planWeeks } from '../../src/core/journey'
import { metres, t } from '../../src/core/strings'
import { LegRidge } from '../components/Climb'
import { Button, Chip, FullScreenSpinner, Screen, Text, Title } from '../components/ui'
import { buzz, useTravel } from '../lib/feel'
import { legOf } from '../lib/leg'
import { loadReminderSettings, saveReminderSettings } from '../lib/notifications'
import { sessionSize } from '../lib/session'

const S = t.start

/** Right after the first plan is built: the first metres and one choice. */
export default function Start() {
  const { profile } = useAuth()
  const [input, setInput] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    getClimbInput(profile.id).then(setInput).catch(() => setFailed(true))
  }, [profile.id])
  // Nothing to celebrate without a plan; never a dead end.
  if (failed || (input && !input.plans.length)) return <Redirect href="/" />
  if (!input) return <FullScreenSpinner />
  return <Ready input={input} />
}

function Ready({ input }) {
  const router = useRouter()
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
    saveReminderSettings({ ...loadReminderSettings(), minute_of_day: minute })
  }
  return (
    <Screen edges={['top', 'bottom']} contentClassName="flex-grow">
      <Text className="display mt-4 text-3xl text-primary-light" accessibilityLabel={`${metres(c.height)} m`}>{metres(Math.round(shown))} m</Text>
      <LegRidge share={leg.share} index={leg.index} height={132} bleed={20} />
      <Title className="mt-7">{S.title}</Title>
      <Text className="mt-4 leading-relaxed text-zinc-200">
        {c.runs > 0 ? S.past(c.runs) : S.first} {t.climb.rule(DAY_M)} {t.climb.forecast(race ? t.climb.onGoalDay : t.climb.onPlanEnd, metres(end.height), end.place)}
      </Text>
      {first && (
        <View className="mt-7 border-t border-surface-line pt-5">
          <Text className="text-sm font-semibold text-zinc-400">{S.firstSession}</Text>
          <Text className="display mt-1.5 text-2xl text-zinc-50">{first.title}</Text>
          <Text className="mt-1 text-zinc-300">{[daysBetween(c.today, first.date) < 2 ? t.journey.inDays(daysBetween(c.today, first.date)) : weekdayLongSl(first.date), sessionSize(first)[0]].filter(Boolean).join(', ')}</Text>
        </View>
      )}
      <View className="mb-8 mt-6 border-t border-surface-line pt-5">
        <Text accessibilityRole="header" className="font-semibold text-zinc-100">{S.when}</Text>
        <View accessibilityRole="radiogroup" className="mt-3 flex-row flex-wrap gap-1.5">
          {S.times.map(([minute, label]) => <Chip key={minute} role="radio" className="min-w-[76px] flex-1 px-1" label={label} selected={when === minute} onPress={() => choose(minute)} />)}
        </View>
        <Text className="mt-3 text-sm leading-relaxed text-zinc-400">{S.whenHint}</Text>
      </View>
      <Button className="mt-auto" title={S.go} onPress={() => router.replace('/')} />
    </Screen>
  )
}
