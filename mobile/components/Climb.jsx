import { Pressable, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Circle, Path } from 'react-native-svg'
import { DAY_M } from '../../src/core/climb'
import { addDaysISO, weekdayLongSl } from '../../src/core/dates'
import { metres, t } from '../../src/core/strings'
import { useTravel } from '../lib/feel'
import { legOf, legPoints, yAt } from '../lib/leg'
import { note } from '../lib/notes'
import { colors } from '../lib/theme'
import Icon from './Icon'
import Measured from './Measured'
import { Flag } from './Ridge'
import { Text } from './ui'

const C = t.climb

/** @param {number} share 0..1 of the way  @param {number} index which place it leads to */
export function LegRidge({ share, index, height = 96, bleed = 0 }) {
  return (
    <Measured height={height} bleed={bleed}>
      {(W) => {
        const pts = legPoints(index, W, height)
        const x = Math.min(1, Math.max(0.012, share)) * W
        const y = yAt(pts, x)
        const text = (list) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L')
        const done = text([...pts.filter((p) => p.x < x), { x, y }])
        const top = pts[pts.length - 1]
        return (
          <>
            <Path d={`M0,${height} L${text(pts)} L${W},${height} Z`} fill={colors.raised} />
            <Path d={`M${text(pts)}`} fill="none" stroke={colors.zinc[600]} strokeWidth={2} strokeLinejoin="round" />
            <Path d={`M0,${height} L${done} L${x.toFixed(1)},${height} Z`} fill={colors.primary} fillOpacity={0.2} />
            <Path d={`M${done}`} fill="none" stroke={colors.primary} strokeWidth={3} strokeLinejoin="round" />
            <Flag x={W - 2} top={Math.max(0, top.y - 16)} bottom={top.y} />
            <Circle cx={Math.min(W - 9, Math.max(9, x))} cy={y} r={6.5} fill={colors.zinc[50]} stroke={colors.canvas} strokeWidth={3} />
          </>
        )
      }}
    </Measured>
  )
}

const DAY_LETTERS = ['P', 'T', 'S', 'Č', 'P', 'S', 'N']
const MARK = { run: 'bg-primary', rest: 'bg-primary/25', past: 'bg-surface-raised', ahead: 'bg-surface-raised' }

/** Seven days: by the plan (orange), still ahead (dot), not done (quiet). Never red. */
export function WeekMarks({ climb: c, onRaised = false }) {
  if (!c.week) return null
  return (
    <View className="flex-row justify-between">
      {DAY_LETTERS.map((letter, i) => {
        const date = addDaysISO(c.week.start, i)
        const day = c.days.get(date)
        const isToday = date === c.today
        const planned = c.planned.get(date)
        const state = day ? (day.kind === 'run' || day.kind === 'extra' ? 'run' : 'rest') : date < c.today ? 'past' : 'ahead'
        const empty = onRaised && (state === 'past' || state === 'ahead')
        return (
          <View key={date} accessible accessibilityLabel={`${weekdayLongSl(date)}: ${C.marks[state]}`} className="flex-1 items-center gap-1.5">
            <Text className={`text-xs ${isToday ? 'font-semibold text-zinc-50' : 'text-zinc-400'}`} maxFontSizeMultiplier={1.4}>{letter}</Text>
            <View className={`rounded-full border-2 p-0.5 ${isToday ? 'border-zinc-50' : 'border-transparent'}`}>
              <View className={`h-8 w-8 items-center justify-center rounded-full ${empty ? 'bg-canvas/60' : MARK[state]}`}>
                {state === 'run' && <Icon name="Check" size={15} color={colors.canvas} />}
                {state === 'rest' && <Icon name="Pause" size={13} color={colors.primaryLight} />}
                {state === 'ahead' && planned && planned.type !== 'rest' && <View className="h-1.5 w-1.5 rounded-full bg-zinc-400" />}
              </View>
            </View>
          </View>
        )
      })}
    </View>
  )
}

/** Vzpon on the Today screen: height, the next place, this week. */
export function ClimbCard({ climb: c, userId }) {
  const router = useRouter()
  const key = `runko_height_${userId}`
  const seen = Number(note.get(key))
  const start = seen > 0 && seen < c.height ? seen : c.height
  const shown = useTravel(start, c.height)
  if (Math.round(shown) === c.height && seen !== c.height) note.set(key, c.height)
  const leg = legOf(shown)
  const spoken = [`${C.title}: ${metres(c.height)} m`, c.next && `${c.next.name}, ${C.daysTo(c.daysToNext)}`, weekLine(c)].filter(Boolean).join('. ')
  return (
    <Pressable onPress={() => router.push('/vzpon')} accessibilityRole="button" accessibilityLabel={spoken} className="mt-8 overflow-hidden rounded-card bg-surface active:opacity-80">
      <View className="flex-row items-start justify-between gap-4 p-5 pb-0">
        <View>
          <Text className="text-sm font-semibold text-zinc-400">{C.title}</Text>
          <Text className="display mt-1 text-4xl leading-[42px] text-zinc-50">{metres(Math.round(shown))} m</Text>
        </View>
        {c.next && (
          <View className="flex-1 items-end pt-0.5">
            <Text className="text-right text-sm leading-snug text-zinc-300"><Text className="text-sm font-semibold text-zinc-50">{c.next.name}</Text>, {metres(c.next.m)} m</Text>
            <Text className="text-right text-sm text-zinc-400">{C.daysTo(c.daysToNext)}</Text>
          </View>
        )}
      </View>
      <LegRidge share={leg.share} index={leg.index} height={84} />
      <View className="bg-surface-raised px-4 pb-4 pt-3">
        <WeekMarks climb={c} onRaised />
        <View className="mt-3 flex-row items-center justify-between gap-3">
          <Text className="flex-1 text-sm text-zinc-300">{weekLine(c)}</Text>
          <Icon name="CaretRight" size={16} color={colors.zinc[400]} />
        </View>
      </View>
    </Pressable>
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
