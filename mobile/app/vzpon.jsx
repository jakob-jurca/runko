import { useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../context/AuthContext'
import { climb as climbOf, PLACES } from '../../src/core/climb'
import { getClimbInput } from '../../src/core/habit'
import { dayMonthShortSl } from '../../src/core/dates'
import { formatDateSl } from '../../src/core/subscription'
import { metres, t } from '../../src/core/strings'
import { LegRidge, WeekMarks, weekLine } from '../components/Climb'
import { BackHeader, Button, LinkText, Screen, Skeleton, Text } from '../components/ui'
import { clock } from '../lib/feel'
import { legOf } from '../lib/leg'
import { withCopy } from '../lib/offline'
import { track } from '../lib/track'

const C = t.climb

/** Everything the runner has gathered so far. */
export default function Vzpon() {
  const router = useRouter()
  const { profile } = useAuth()
  const [input, setInput] = useState(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let live = true
    setFailed(false)
    withCopy(profile.id, 'climb', () => getClimbInput(profile.id), (value) => live && setInput(value)).catch(() => live && setFailed(true))
    track(profile.id, 'climb')
    return () => { live = false }
  }, [profile.id, tries])
  const c = useMemo(() => (input ? climbOf(input) : null), [input])
  const back = <BackHeader title={C.pageTitle} label={t.nav.home} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />

  if (failed) return <Screen edges={['top', 'bottom']}>{back}<Text className="mt-4 leading-relaxed text-zinc-300">{C.loadFailed}</Text><Button className="mt-6" title={t.auth.retry} onPress={() => setTries((n) => n + 1)} /></Screen>
  if (!c) return <Screen edges={['top', 'bottom']}>{back}<Skeleton className="mt-4 h-12 w-40" /><Skeleton className="mt-6 h-32" /><Skeleton className="mt-8 h-40" /></Screen>
  const leg = legOf(c.height)
  return (
    <Screen edges={['top', 'bottom']}>
      {back}
      <Text className="display mt-2 text-5xl leading-[52px] text-primary-light">{metres(c.height)} m</Text>
      <Text className="mt-2 leading-relaxed text-zinc-300">
        {c.place ? `${C.now(c.place)} ` : ''}
        {c.next ? `${c.next.name}, ${metres(c.next.m)} m: ${C.daysTo(c.daysToNext)}.` : C.top}
      </Text>
      <View className="mt-3"><LegRidge share={leg.share} index={leg.index} height={132} bleed={20} /></View>

      <Heading>{C.weeksTitle}</Heading>
      <View className="mt-4 flex-row gap-3">
        {[['streak', c.streak], ['best', c.bestStreak], ['kept', c.keptWeeks]].map(([k, n]) => (
          <View key={k} className="flex-1" accessible accessibilityLabel={`${C.figures[k]}: ${n}`}>
            <Text className="display text-4xl leading-[42px] text-zinc-50">{n}</Text>
            <Text className="mt-1 text-sm leading-snug text-zinc-400">{C.figures[k]}</Text>
          </View>
        ))}
      </View>
      {c.week && (
        <View className="mt-5 rounded-card bg-surface p-4">
          <WeekMarks climb={c} />
          <Text className="mt-3 text-sm text-zinc-300">{weekLine(c)}</Text>
        </View>
      )}
      <WeekStrip weeks={c.weeks.slice(-16)} />
      <Text className="mt-3 leading-relaxed text-zinc-400">{C.weeksBody}</Text>

      <Places climb={c} />

      <Heading>{C.recordsTitle}</Heading>
      {c.records.length ? (
        <View className="mt-3 border-t border-surface-line">
          {c.records.map((r) => (
            <View key={r.id} className="flex-row items-center gap-3 border-b border-surface-line py-3.5">
              <View className="flex-1">
                <Text className="text-zinc-200">{C.records[r.id]}</Text>
                <Text className="text-sm text-zinc-400">{formatDateSl(r.date)}</Text>
              </View>
              <Text className="display text-2xl text-zinc-50">{r.id === 'longest' ? `${String(r.value).replace('.', ',')} km` : clock(r.value)}</Text>
            </View>
          ))}
        </View>
      ) : <Text className="mt-2 leading-relaxed text-zinc-300">{C.recordsEmpty}</Text>}
      {c.runs > 0 && <LinkText onPress={() => router.push('/teki')}>{C.totals(c.runs, c.km)}</LinkText>}

      <Heading>{C.howTitle}</Heading>
      {C.how.map((line) => <Text key={line} className="mt-2.5 leading-relaxed text-zinc-300">{line}</Text>)}
    </Screen>
  )
}

const Heading = ({ children }) => <Text accessibilityRole="header" className="display mt-10 text-2xl text-zinc-50">{children}</Text>

const WEEK_TONES = { kept: 'h-8 bg-primary', open: 'h-5 bg-primary/40', paused: 'h-5 bg-zinc-500', missed: 'h-2 bg-zinc-700', neutral: 'h-2 bg-zinc-700' }

/** One bar per week, oldest first. */
function WeekStrip({ weeks }) {
  if (weeks.length < 3) return null
  return (
    <View className="mt-5 h-8 flex-row items-end gap-1">
      {weeks.map((w) => <View key={w.start} accessible accessibilityLabel={`${dayMonthShortSl(w.start)}: ${C.weekStates[w.state]}`} className={`max-w-[28px] flex-1 rounded-full ${WEEK_TONES[w.state]}`} />)}
    </View>
  )
}

/** The ladder: the last places reached, the next few, the rest on request. */
function Places({ climb: c }) {
  const [all, setAll] = useState(false)
  const n = c.places.length
  const list = PLACES.map((p, i) => ({ ...p, i, date: c.places[i]?.date })).filter(({ i }) => all || (i >= n - 3 && i < n + 3)).reverse()
  return (
    <>
      <Heading>{C.placesTitle}</Heading>
      <View className="mt-4">
        {list.map((p, row) => {
          const reached = p.i < n
          const near = reached || p.i === n
          return (
            <View key={p.name} className="min-h-[60px] flex-row items-stretch gap-4">
              <View className="w-4 items-center">
                <View className={`w-0.5 flex-1 ${row === 0 ? 'bg-transparent' : p.i + 1 < n ? 'bg-primary' : 'bg-zinc-800'}`} />
                <View className={`h-4 w-4 rounded-full border-2 ${reached ? 'border-primary bg-primary' : p.i === n ? 'border-zinc-50' : 'border-zinc-600'}`} />
                <View className={`w-0.5 flex-1 ${row === list.length - 1 ? 'bg-transparent' : reached ? 'bg-primary' : 'bg-zinc-800'}`} />
              </View>
              <View className="flex-1 justify-center py-2">
                <Text className={`font-semibold ${near ? 'text-zinc-50' : 'text-zinc-400'}`}>{p.name}</Text>
                {near && <Text className="text-sm text-zinc-400">{reached ? formatDateSl(p.date) : C.daysTo(c.daysToNext)}</Text>}
              </View>
              <Text className={`display self-center text-xl ${reached ? 'text-zinc-50' : 'text-zinc-400'}`}>{metres(p.m)} m</Text>
            </View>
          )
        })}
      </View>
      <LinkText onPress={() => setAll((v) => !v)}>{all ? C.showLess : C.showAll}</LinkText>
    </>
  )
}
