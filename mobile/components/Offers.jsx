import { useState } from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { t } from '../../src/core/strings'
import { friendlyError } from '../../src/core/errors'
import { weekdayDateSl } from '../../src/core/dates'
import { isEarlierPlan } from '../../src/core/journey'
import { startFault } from '../../src/core/plan-start'
import { planNote } from '../lib/neutral'
import { note } from '../lib/notes'
import { Button, ErrorText, Text } from './ui'

/**
 * After the first three-hour run: did anything hurt? The answer decides
 * whether the last long runs may go past three hours (planning/long-extension.js).
 */
export function LongRunOffer({ offer, onAnswer }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const L = t.longRunOffer
  const answer = async (painFree) => {
    setBusy(true)
    setError('')
    try {
      await onAnswer(painFree)
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }
  return (
    <View className="mt-5 rounded-card bg-surface p-5">
      <Text accessibilityRole="header" className="font-semibold text-zinc-100">{L.title}</Text>
      <Text className="mt-1 leading-relaxed text-zinc-300">{L.body(weekdayDateSl(offer.run.date), offer.weeks.length)}</Text>
      <ErrorText className="mt-2">{error}</ErrorText>
      <View className="mt-4 gap-3">
        <Button title={L.painFree} onPress={() => answer(true)} disabled={busy} />
        <Button title={L.hurt} variant="ghost" onPress={() => answer(false)} disabled={busy} />
      </View>
    </View>
  )
}

/**
 * For a plan built before the present engine, or one that starts too hard for
 * this runner: a new one is offered, never made on its own. Declined once,
 * this plan is not asked about again.
 */
export function NewPlanOffer({ plans, workouts, today, userId, access }) {
  const router = useRouter()
  const fault = startFault({ plans, workouts, today })
  const key = `runko_${fault ? 'start_fault' : 'new_plan'}_${userId}_${plans[0]?.created_at ?? ''}`
  const [declined, setDeclined] = useState(null)
  const closed = planNote(access)
  // An offer that ends at a closed door is no offer; a fault is still told.
  if (declined === key || note.get(key) || (!fault && (!isEarlierPlan(plans) || closed))) return null
  const N = t.onboarding.newEngine
  const F = t.onboarding.startFault
  const dismiss = () => {
    note.set(key, '1')
    setDeclined(key)
  }
  return (
    <View className="mt-5 rounded-card bg-surface p-5">
      <Text accessibilityRole="header" className="font-semibold text-zinc-100">{fault ? F.title : N.title}</Text>
      <Text className="mt-1 leading-relaxed text-zinc-300">{fault ? F[fault.reason](fault.km, fault.known) : N.body}</Text>
      {fault && <Text className="mt-2 leading-relaxed text-zinc-300">{F.meanwhile}</Text>}
      <Text className="mt-2 text-sm leading-relaxed text-zinc-400">{closed ?? N.keep}</Text>
      <View className="mt-4 gap-3">
        {!closed && <Button title={fault ? F.make : N.make} onPress={() => router.push('/onboarding?rebuild=1')} />}
        <Button title={closed ? F.understood : N.later} variant="ghost" onPress={dismiss} />
      </View>
    </View>
  )
}
