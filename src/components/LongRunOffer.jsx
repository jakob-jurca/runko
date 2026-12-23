import { useState } from 'react'
import { t } from '../core/strings'
import { friendlyError } from '../core/errors'
import { weekdayDateSl } from '../core/dates'

/**
 * After the first three-hour run: did anything hurt? The answer decides
 * whether the last long runs may go past three hours (planning/long-extension.js).
 */
export default function LongRunOffer({ offer, onAnswer }) {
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
    <section className="mt-5 rounded-card bg-surface p-4 animate-fade-in" aria-labelledby="long-offer-title">
      <h2 id="long-offer-title" className="font-semibold text-zinc-100">{L.title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-zinc-300">{L.body(weekdayDateSl(offer.run.date), offer.weeks.length)}</p>
      {error && <p className="mt-2 text-sm text-rose-300" role="alert">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        <button onClick={() => answer(true)} disabled={busy} className="btn-primary">{L.painFree}</button>
        <button onClick={() => answer(false)} disabled={busy} className="btn-ghost">{L.hurt}</button>
      </div>
    </section>
  )
}
