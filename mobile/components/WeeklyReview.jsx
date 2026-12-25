import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { loadWeeklyReview } from '../../src/core/plan'
import { previousLocalWeekKey } from '../../src/core/subscription'
import { addDaysISO, dayMonthShortSl } from '../../src/core/dates'
import { t } from '../../src/core/strings'
import { colors } from '../lib/theme'
import Icon from './Icon'
import ReportAnswer from './ReportAnswer'
import { Skeleton, Text } from './ui'

const R = t.review

/**
 * Last week, reviewed: counted by code, with a highlight or two and one focus
 * written by the AI once a week and stored by the server. Where the server
 * does not include it, or the runner has not allowed AI, it is simply absent.
 */
export default function WeeklyReview({ access, ai, profile, plans, workouts, healthBreak }) {
  const [state, setState] = useState({ status: 'idle', data: null })
  const [hidden, setHidden] = useState(false)
  const allowed = Boolean(access?.review) && ai === 'allowed'
  const weekStart = previousLocalWeekKey()

  useEffect(() => {
    if (!allowed || !plans.length) return
    let cancelled = false
    setState({ status: 'loading', data: null })
    loadWeeklyReview({ profile, plans, workouts, weekStart, healthBreak })
      .then((data) => !cancelled && setState({ status: 'ready', data }))
      .catch(() => !cancelled && setState({ status: 'failed', data: null }))
    return () => {
      cancelled = true
    }
    // Once per week and runner; plans and runs changing later do not redo it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, profile.id, weekStart, plans.length > 0])

  if (hidden || !allowed || !plans.length || state.status === 'failed' || (state.status === 'ready' && !state.data)) return null
  const { stats, review } = state.data || {}
  const written = review && [review.summary, ...review.highlights, review.focus && `${R.focus} ${review.focus}`].filter(Boolean).join('\n')
  return (
    <View className="mt-8 border-t border-surface-line pt-5">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text accessibilityRole="header" className="display text-2xl text-zinc-50">{R.lastWeek}</Text>
        <Text className="text-sm text-zinc-400">{dayMonthShortSl(weekStart)} - {dayMonthShortSl(addDaysISO(weekStart, 6))}</Text>
      </View>
      {stats && <Text className="mt-1.5 text-sm text-zinc-400">{R.done(stats.doneRuns, stats.plannedRuns, stats.doneKm, stats.plannedKm)}</Text>}
      {!review ? (
        <View className="mt-3 gap-2" accessible accessibilityLabel={R.writing}><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /></View>
      ) : (
        <>
          {review.summary && <Text className="mt-3 leading-relaxed text-zinc-200">{review.summary}</Text>}
          {review.highlights.map((h) => (
            <View key={h} className="mt-2 flex-row gap-2.5">
              <View className="mt-1"><Icon name="Check" size={16} color={colors.primary} /></View>
              <Text className="flex-1 leading-relaxed text-zinc-300">{h}</Text>
            </View>
          ))}
          {review.focus && <Text className="mt-3 leading-relaxed text-zinc-100"><Text className="font-semibold text-primary-light">{R.focus}</Text> {review.focus}</Text>}
          <ReportAnswer place="review" text={written} onHide={() => setHidden(true)} />
        </>
      )}
    </View>
  )
}
