import { useEffect, useMemo, useRef, useState } from 'react'
import { ShareNetwork } from '@phosphor-icons/react'
import { momentFor } from '../core/moment'
import { PLACES } from '../core/climb'
import { formatPace } from '../core/coach-prompt'
import { paceOf } from '../core/run-history'
import { t, metres } from '../core/strings'
import { buzz, clock, useTravel } from '../web/feel'
import { LegRidge, legOf } from './Climb'
import ShareSheet from './ShareSheet'
import { ReminderAsk } from './Reminders'

const M = t.moment
const BIG = new Set(['finish', 'firstRun', 'back', 'place', 'time', 'firstKm', 'weeks'])
const km = (n) => String(Math.round(Number(n) * 100) / 100).replace('.', ',')

/** The words for a moment; a different one each time where there are several. */
export function momentWords(moment, runs) {
  const list = M.kinds[moment.kind]
  const pick = list[runs % list.length]
  return { title: pick.title(moment.data), body: pick.body(moment.data) }
}

/**
 * What a run was worth, right after it: height rising, one thing that made
 * this run its own, what comes next.
 */
export function MomentBody({ before, after, run, next = null, userId, knownKm = 0, children }) {
  const moment = useMemo(() => momentFor({ before, after, run, knownKm }), [before, after, run, knownKm])
  const words = momentWords(moment, after.runs)
  const [sharing, setSharing] = useState(false)
  const arrived = after.places.length > before.places.length
  const shown = useTravel(before.height, after.height, { ms: 1500, delay: 350 })
  // Arriving: the dot walks to the flag instead of jumping to the next leg.
  const leg = arrived ? { index: after.places.length - 1, share: legShare(shown, after.places.length - 1) } : legOf(shown)

  useEffect(() => {
    const timer = setTimeout(() => buzz(BIG.has(moment.kind) ? 'big' : 'done'), 350)
    return () => clearTimeout(timer)
  }, [moment.kind])

  return (
    <>
      <p className="display flex items-baseline gap-3 text-2xl text-zinc-300">
        <span className="tabular">{metres(Math.round(shown))} m</span>
        {moment.gained > 0 && <span className="animate-pop text-primary-light">+{moment.gained} m</span>}
      </p>
      <LegRidge share={leg.share} index={leg.index} height={132} className="-mx-5 mt-2 sm:mx-0" />
      <h1 id="moment-title" className="mt-7 text-5xl leading-[0.95] text-zinc-50 animate-rise">{words.title}</h1>
      <p className="mt-4 max-w-[46ch] leading-relaxed text-zinc-200 animate-rise [animation-delay:80ms]">{words.body}</p>
      {moment.over && <p className="mt-3 max-w-[46ch] leading-relaxed text-zinc-300">{M.over}</p>}
      <p className="display mt-6 flex flex-wrap gap-x-6 gap-y-1 border-t border-surface-line pt-5 text-2xl text-zinc-50">
        <span>{km(run.distance)} km</span>
        {Number(run.duration) > 0 && <span>{clock(run.duration)}</span>}
        {paceOf(run) && <span className="text-zinc-400">{t.history.pace(formatPace(paceOf(run)))}</span>}
      </p>
      {moment.facts.length > 0 && (
        <ul className="mt-3 space-y-1 text-zinc-300">
          {moment.facts.map((f) => <li key={f.kind}>{M.facts[f.kind](f.data)}</li>)}
        </ul>
      )}
      {next && <p className="mt-3 leading-relaxed text-zinc-300">{next}</p>}
      {children}
      <button onClick={() => setSharing(true)} className="link mt-1 !text-zinc-300"><ShareNetwork size={18} aria-hidden /> {t.share.open}</button>
      {sharing && <ShareSheet run={run} height={after.height} title={words.title} userId={userId} onClose={() => setSharing(false)} />}
    </>
  )
}

/** Part of the way on one leg, never past its flag. */
const legShare = (height, index) => {
  const from = PLACES[index - 1]?.m ?? 0
  return Math.min(1, Math.max(0, (height - from) / (PLACES[index].m - from)))
}

/** The moment as a full screen over Today (after "Opravljeno po načrtu"). */
export default function MomentScreen({ onClose, ...props }) {
  const button = useRef(null)
  useEffect(() => {
    const opener = document.activeElement
    button.current?.focus({ preventScroll: true })
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('[role=dialog] [role=dialog]') && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      opener?.focus?.()
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-canvas animate-fade-in" role="dialog" aria-modal="true" aria-labelledby="moment-title">
      <div className="mx-auto flex min-h-full max-w-md flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]">
        <MomentBody {...props} />
        <ReminderAsk userId={props.userId} />
        <button ref={button} onClick={onClose} className="btn-primary mt-auto w-full">{M.continue}</button>
      </div>
    </div>
  )
}
