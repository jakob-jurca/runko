import { useState } from 'react'
import { View } from 'react-native'
import { savePastBreak } from '../../src/core/habit'
import { friendlyError } from '../../src/core/errors'
import { metres, t } from '../../src/core/strings'
import { note } from '../lib/notes'
import { HealthBreakButton } from './HealthBreak'
import { Chip, ErrorText, Text } from './ui'

const B = t.comeback

/** After at least a week away: what is still theirs, and one easy way on. */
export default function Comeback({ away, climb, userId, plans, onPaused, onBreak }) {
  const key = `runko_back_${userId}`
  const [answer, setAnswer] = useState(() => (note.get(key) === away.since ? 'seen' : null))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (answer === 'seen') return null

  const choose = async (kind) => {
    setError('')
    if (kind !== 'none') {
      setBusy(true)
      try {
        onPaused(await savePastBreak(userId, { kind, since: away.since }))
      } catch (err) {
        setBusy(false)
        return setError(friendlyError(err))
      }
      setBusy(false)
    }
    note.set(key, away.since)
    setAnswer(kind)
  }

  return (
    <View className="mt-5 rounded-card bg-surface p-5">
      <Text accessibilityRole="header" className="display text-3xl leading-[32px] text-zinc-50">{B.title}</Text>
      <Text className="mt-2 leading-relaxed text-zinc-300">{B.kept(metres(climb.height), climb.keptWeeks)}</Text>
      {answer === null ? (
        <>
          <Text className="mt-4 font-semibold text-zinc-100">{B.why}</Text>
          <View className="mt-2 flex-row flex-wrap gap-2">
            {['illness', 'injury', 'other', 'none'].map((k) => <Chip key={k} disabled={busy} label={B.reasons[k]} onPress={() => choose(k)} />)}
          </View>
        </>
      ) : (
        <View className="mt-3 gap-2" accessibilityLiveRegion="polite">
          <Text className="leading-relaxed text-zinc-200">{answer === 'none' ? B.noReason : B.paused}</Text>
          {['illness', 'injury'].includes(answer) && <Text className="leading-relaxed text-zinc-300">{B.notWell}</Text>}
          {(away.days >= 10 || answer === 'injury') && <HealthBreakButton plans={plans} onChanged={onBreak} label={B.gradual} initialKind={answer === 'none' ? 'other' : answer} initialDays={1} />}
        </View>
      )}
      <ErrorText className="mt-3">{error}</ErrorText>
    </View>
  )
}
