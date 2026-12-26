import { useState } from 'react'
import { View } from 'react-native'
import { saveCheckin } from '../../src/core/habit'
import { tipFor } from '../../src/core/daily-words'
import { friendlyError } from '../../src/core/errors'
import { t } from '../../src/core/strings'
import { buzz } from '../lib/feel'
import { note } from '../lib/notes'
import { track } from '../lib/track'
import { HealthBreakButton } from './HealthBreak'
import { Chip, ErrorText, LinkText, Text } from './ui'

const K = t.checkin
const ANSWERS = ['fresh', 'fine', 'heavy', 'hurts']

/**
 * "Kako so danes noge?": the ten-second reason to look in, on run days and
 * rest days alike. The answer stays on this phone; the database only learns
 * that the runner looked in, or chose rest over the session.
 */
export default function DayCheck({ userId, day, date, climb, plans, resting, onChecked, onBreak }) {
  const key = `runko_legs_${userId}`
  const [saved, answerSaved] = (note.get(key) ?? '').split(' ')
  const [answer, setAnswer] = useState(saved === date ? answerSaved : null)
  const [error, setError] = useState('')
  const isRest = !day || day.type === 'rest'

  const record = async (kind) => {
    setError('')
    try {
      onChecked(await saveCheckin(userId, kind, date))
      track(userId, 'checkin')
    } catch (err) {
      setError(friendlyError(err))
    }
  }
  const pick = (a) => {
    buzz('tap')
    setAnswer(a)
    note.set(key, `${date} ${a}`)
    record(!isRest && a === 'hurts' ? 'rest' : 'here')
  }

  return (
    <View className="mt-8 border-t border-surface-line pt-5">
      <Text accessibilityRole="header" className="font-semibold text-zinc-100">{K.title}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={K.title} className="mt-3 flex-row flex-wrap gap-1.5">
        {ANSWERS.map((a) => <Chip key={a} role="radio" className="min-w-[62px] flex-1 px-1" label={K.answers[a]} selected={answer === a} onPress={() => pick(a)} />)}
      </View>
      {answer && (
        <View className="mt-4 gap-2" accessibilityLiveRegion="polite">
          <Text className="leading-relaxed text-zinc-100">{resting && answer !== 'hurts' ? K.changeMind : K.reply[isRest ? 'rest' : 'run'][answer]}</Text>
          {!isRest && !resting && answer === 'heavy' && <LinkText onPress={() => record('rest')}>{K.restInstead}</LinkText>}
          {answer === 'hurts'
            ? onBreak && <HealthBreakButton plans={plans} onChanged={onBreak} label={K.adapt} />
            : <Text className="leading-relaxed text-zinc-400">{tipFor(day, date, climb.planned)}</Text>}
        </View>
      )}
      <ErrorText className="mt-2">{error}</ErrorText>
    </View>
  )
}
