import { useState } from 'react'
import { savePastBreak } from '../core/habit'
import { friendlyError } from '../core/errors'
import { metres, t } from '../core/strings'
import { note } from '../web/feel'
import { HealthBreakButton } from './HealthBreak'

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
    <section className="mt-5 rounded-card bg-surface p-5 animate-fade-in" aria-labelledby="back-title">
      <h2 id="back-title" className="display text-3xl text-zinc-50">{B.title}</h2>
      <p className="mt-2 leading-relaxed text-zinc-300">{B.kept(metres(climb.height), climb.keptWeeks)}</p>
      {answer === null ? (
        <>
          <p className="mt-4 font-semibold text-zinc-100">{B.why}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {['illness', 'injury', 'other', 'none'].map((k) => (
              <button key={k} type="button" disabled={busy} onClick={() => choose(k)} className="chip">{B.reasons[k]}</button>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-3 leading-relaxed text-zinc-200" role="status">
          <p>{answer === 'none' ? B.noReason : B.paused}</p>
          {['illness', 'injury'].includes(answer) && <p className="mt-2 text-zinc-300">{B.notWell}</p>}
          {(away.days >= 10 || answer === 'injury') && <HealthBreakButton plans={plans} onChanged={onBreak} label={B.gradual} initialKind={answer === 'none' ? 'other' : answer} initialDays={1} />}
        </div>
      )}
      {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}
    </section>
  )
}
