import { useState } from 'react'
import { saveCheckin } from '../core/habit'
import { tipFor } from '../core/daily-words'
import { friendlyError } from '../core/errors'
import { t } from '../core/strings'
import { buzz, note } from '../web/feel'
import { track } from '../web/track'
import { HealthBreakButton } from './HealthBreak'

const K = t.checkin
const ANSWERS = ['fresh', 'fine', 'heavy', 'hurts']

/**
 * "Kako so noge?": the ten-second reason to look in, on run days and rest
 * days alike. The answer stays on this device; the database only learns that
 * the runner looked in, or chose rest over the session.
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
    <section className="mt-8 border-t border-surface-line pt-5" aria-labelledby="check-title">
      <h2 id="check-title" className="font-semibold text-zinc-100">{K.title}</h2>
      <div className="mt-3 grid grid-cols-4 gap-1.5" role="group" aria-labelledby="check-title">
        {ANSWERS.map((a) => (
          <button key={a} type="button" className="chip !px-1" aria-pressed={answer === a} onClick={() => pick(a)}>{K.answers[a]}</button>
        ))}
      </div>
      {answer && (
        <div className="mt-4 max-w-[60ch] space-y-3 leading-relaxed animate-fade-in" aria-live="polite">
          <p className="text-zinc-100">{resting && answer !== 'hurts' ? K.changeMind : K.reply[isRest ? 'rest' : 'run'][answer]}</p>
          {!isRest && !resting && answer === 'heavy' && (
            <button type="button" onClick={() => record('rest')} className="link !min-h-0 py-2">{K.restInstead}</button>
          )}
          {answer === 'hurts'
            ? onBreak && <HealthBreakButton plans={plans} onChanged={onBreak} label={K.adapt} />
            : <p className="text-zinc-400">{tipFor(day, date, climb.planned)}</p>}
        </div>
      )}
      {error && <p className="mt-2 text-sm text-rose-300" role="alert">{error}</p>}
    </section>
  )
}
