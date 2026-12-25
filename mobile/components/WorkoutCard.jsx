import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { useRouter } from 'expo-router'
import { t } from '../../src/core/strings'
import { prefillFromPlan } from '../../src/core/logging'
import { weekdayLongSl, weekdayShortSl } from '../../src/core/dates'
import { colors } from '../lib/theme'
import { sessionSize } from '../lib/session'
import Icon from './Icon'
import Sheet from './Sheet'
import { SessionRidge } from './Ridge'
import { Button, LinkText, Option, Text } from './ui'

const capital = (s = '') => s.charAt(0).toUpperCase() + s.slice(1)

function Segments({ segments }) {
  return (
    <View>
      {segments.map((s, i) => {
        const main = s.kind === 'main'
        return (
          <View key={i} className={`flex-row gap-3 py-3 ${i ? 'border-t border-surface-line' : ''}`}>
            <Text className={`w-[92px] text-sm ${main ? 'font-semibold text-primary-light' : 'text-zinc-400'}`}>{capital(String(s.label ?? '').toLowerCase())}</Text>
            <View className="flex-1">
              <Text className={`leading-snug ${main ? 'font-semibold text-zinc-50' : 'text-zinc-300'}`}>{s.text || s.reps?.summary || `${s.distance_km} km, ${s.pace_range || s.pace}`}</Text>
              {s.hr && <Text className="mt-0.5 text-sm text-zinc-400">{t.workout.heartRate.toLowerCase()} {s.hr.min}-{s.hr.max}</Text>}
            </View>
          </View>
        )
      })}
    </View>
  )
}

/**
 * Everything about one session under its title: the effort profile, the parts,
 * how to run it and why, and the actions. Rendered from stored data only.
 *
 * @param {boolean} [featured]  today's session: larger, and the log button is orange
 */
export function SessionBody({ day, date, completed, locked, canLog, onQuickLog, quickLogging, featured = false, moveOptions = [], onMove }) {
  const router = useRouter()
  const [moving, setMoving] = useState(false)
  const [moveBusy, setMoveBusy] = useState(false)
  const isTrial = day.type === 'time_trial'
  const segments = day.segments || []
  const pace = day.pace_range || day.pace
  const open = canLog && !completed && !locked

  /** The form, already filled in with what was planned for this day. */
  const openForm = () => {
    const pre = prefillFromPlan(day, date)
    router.navigate({
      pathname: '/log',
      params: {
        day: day.day, type: day.type, title: day.title || '', distance: String(pre.distance), duration: String(pre.duration),
        effort: String(pre.effort), date: pre.date, from: String(Date.now()),
      },
    })
  }
  const move = async (to) => {
    setMoveBusy(true)
    try {
      await onMove(to)
    } finally {
      setMoveBusy(false)
      setMoving(false)
    }
  }
  const extra = [day.strides && `Pospeški: ${day.strides}`, day.note, day.strength_note, day.cross_note].filter(Boolean)

  return (
    <View>
      <SessionRidge day={day} done={completed} height={featured ? 84 : 56} />
      {segments.length > 0 ? <Segments segments={segments} /> : (
        <Text className="py-3 leading-snug text-zinc-300">
          {[pace, day.hr && `${t.workout.heartRate.toLowerCase()} ${day.hr.min}-${day.hr.max}`].filter(Boolean).join(', ')}
        </Text>
      )}

      {open && !isTrial && onQuickLog && (
        <Button
          className="mt-3"
          variant={featured ? 'primary' : 'ghost'}
          icon="Check"
          title={t.workout.doneAsPlanned}
          busy={quickLogging}
          onPress={() => onQuickLog(day, date)}
        />
      )}
      {/* A trial's result is typed in, never assumed. */}
      {open && isTrial && <Button className="mt-3" variant={featured ? 'primary' : 'ghost'} title={t.goals.trial.logIt} onPress={openForm} />}
      {open && (!isTrial || (onMove && moveOptions.length > 0)) && (
        <View className="mt-2 flex-row flex-wrap justify-center gap-x-7">
          {!isTrial && <LinkText tone="plain" onPress={openForm}>{t.today.changeLog}</LinkText>}
          {onMove && moveOptions.length > 0 && <LinkText tone="plain" onPress={() => setMoving(true)}>{t.workout.move}</LinkText>}
        </View>
      )}
      {moving && (
        <Sheet title={day.title || t.workout.move} onClose={() => setMoving(false)} busy={moveBusy}>
          <Text className="mb-4 leading-relaxed text-zinc-300">{t.workout.moveTo}</Text>
          <View className="gap-2">
            {moveOptions.map((o) => <Option key={o.index} raised title={capital(o.long ?? o.label)} onPress={() => !moveBusy && move(o.index)} />)}
          </View>
        </Sheet>
      )}

      {[[t.today.howTitle, day.how], [t.today.whyTitle, day.why]].filter(([, text]) => text).map(([label, text]) => (
        <View key={label} className="mt-4">
          <Text className="font-semibold text-zinc-100">{label}</Text>
          <Text className="leading-relaxed text-zinc-300">{text}</Text>
        </View>
      ))}
      {extra.map((text) => <Text key={text} className="mt-3 text-sm leading-relaxed text-zinc-400">{text}</Text>)}
    </View>
  )
}

/**
 * One day of a week as a row: when, what, how much, done or not. A session
 * opens in place; a rest day is one quiet line.
 */
export default function WorkoutCard({ day, date, completed, isToday, locked, offPlanRun = null, defaultOpen = false, ...actions }) {
  const [open, setOpen] = useState(defaultOpen)
  const when = (
    <Text className={`w-[58px] text-sm ${isToday ? 'font-semibold text-primary-light' : 'text-zinc-400'}`}>
      {weekdayShortSl(date || day.day).replace('.', '')}{date ? ` ${Number(date.slice(8))}.` : ''}
    </Text>
  )

  if (day.type === 'rest') {
    return (
      <View className="min-h-[44px] flex-row items-center gap-3 border-b border-surface-line py-2">
        {when}
        <View className="flex-1">
          <Text className="text-sm text-zinc-500">{day.title || t.workout.types.rest}</Text>
          {offPlanRun && <Text className="text-sm font-medium text-zinc-200">{t.workout.offPlanRun(offPlanRun.distance)}</Text>}
        </View>
      </View>
    )
  }

  const title = day.title || t.workout.types[day.type]
  const spoken = [date && weekdayLongSl(date), title, ...sessionSize(day), completed && t.today.done].filter(Boolean).join(', ')
  return (
    <View className="border-b border-surface-line">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityState={{ expanded: open }}
        className="min-h-[64px] flex-row items-center gap-3 py-3 active:opacity-70"
      >
        {when}
        <View className="flex-1">
          <Text className="font-semibold leading-snug text-zinc-50">{title}</Text>
          <Text className="text-sm text-zinc-400">{sessionSize(day).join(', ')}</Text>
        </View>
        {completed
          ? <View className="h-7 w-7 items-center justify-center rounded-full bg-primary"><Icon name="Check" size={15} color={colors.canvas} /></View>
          : <View className="mx-1.5" style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Icon name="CaretDown" size={16} color={colors.zinc[500]} /></View>}
      </Pressable>
      {open && <View className="pb-6"><SessionBody day={day} date={date} completed={completed} locked={locked} {...actions} /></View>}
    </View>
  )
}
