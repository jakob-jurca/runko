import { useEffect, useState } from 'react'
import { BellSimple, Export, PlusSquare } from '@phosphor-icons/react'
import { callFunction } from '../core/subscription'
import { DEFAULT_PREFS, getPrefs, savePrefs } from '../core/habit'
import { friendlyError } from '../core/errors'
import { t } from '../core/strings'
import { enablePush, forgetDevice, pushState } from '../web/push'
import { track } from '../web/track'
import { note } from '../web/feel'

const R = t.push
const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const toMinute = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m }
const TYPES = ['on_run_days', 'on_rest_days', 'on_sunday']

/** Time and kinds of reminders, then the button that asks the browser. */
export function ReminderForm({ userId, prefs, onSaved, compact = false }) {
  const [choice, setChoice] = useState({ ...DEFAULT_PREFS, ...prefs })
  const [state, setState] = useState(pushState)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const on = Boolean(prefs?.enabled)
  const picked = Object.fromEntries([['minute_of_day', choice.minute_of_day], ...TYPES.map((k) => [k, choice[k]])])

  const change = async (patch) => {
    const next = { ...choice, ...patch }
    setChoice(next)
    setMessage('')
    if (!on) return
    try {
      onSaved(await savePrefs(userId, patch))
    } catch (err) {
      setChoice(choice)
      setMessage(friendlyError(err))
    }
  }
  const enable = async () => {
    setBusy(true)
    const result = await enablePush(userId, picked)
    setBusy(false)
    if (result.ok) {
      track(userId, 'push_on')
      setMessage(R.isOn(toTime(result.prefs.minute_of_day)))
      onSaved(result.prefs)
    } else {
      if (result.reason === 'denied') setState(pushState())
      setMessage(result.reason === 'denied' ? R.denied : R.failed)
    }
  }
  const disable = async () => {
    setBusy(true)
    try {
      onSaved(await savePrefs(userId, { enabled: false }))
      await forgetDevice(userId)
      setMessage(R.isOff)
    } catch (err) {
      setMessage(friendlyError(err))
    }
    setBusy(false)
  }
  const test = async () => {
    setMessage('')
    try {
      const { sent } = await callFunction('push', { action: 'test' })
      setMessage(sent ? R.testSent : R.failed)
    } catch (err) {
      setMessage(err.message)
    }
  }

  if (!on && state === 'install') return <InstallSteps />
  if (!on && state !== 'ready') return <p className="mt-3 leading-relaxed text-zinc-300">{state === 'denied' ? R.denied : R.none}</p>

  return (
    <div className="mt-4">
      <label className="flex items-center justify-between gap-4">
        <span className="font-medium text-zinc-200">{R.time}</span>
        <input type="time" required className="input display !w-32 text-xl" value={toTime(choice.minute_of_day)} onChange={(e) => e.target.value && change({ minute_of_day: toMinute(e.target.value) })} />
      </label>
      <fieldset className="mt-3 divide-y divide-surface-line border-y border-surface-line">
        <legend className="sr-only">{R.kinds}</legend>
        {TYPES.map((k) => (
          <label key={k} className="flex min-h-[52px] items-center justify-between gap-4 py-2">
            <span>
              <span className="block font-medium text-zinc-200">{R[k]}</span>
              {!compact && <span className="block text-sm text-zinc-400">{R[`${k}_hint`]}</span>}
            </span>
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-primary" checked={choice[k]} onChange={(e) => change({ [k]: e.target.checked })} />
          </label>
        ))}
      </fieldset>
      {message && <p className="mt-3 text-sm leading-relaxed text-zinc-200" role="status">{message}</p>}
      {on ? (
        <div className="mt-3 flex flex-wrap gap-x-6">
          <button type="button" onClick={test} className="link">{R.test}</button>
          <button type="button" onClick={disable} disabled={busy} className="link !text-zinc-300">{R.disable}</button>
        </div>
      ) : (
        <button type="button" onClick={enable} disabled={busy || !TYPES.some((k) => choice[k])} className="btn-ghost mt-4 w-full">
          <BellSimple size={18} aria-hidden /> {busy ? t.log.saving : R.enable}
        </button>
      )}
    </div>
  )
}

/** iPhone and iPad: reminders work only from the home-screen app. */
function InstallSteps() {
  return (
    <div className="mt-3 leading-relaxed text-zinc-300">
      <p>{R.install.why}</p>
      <ol className="mt-3 space-y-2">
        <li className="flex items-center gap-3"><Export size={22} className="shrink-0 text-primary-light" aria-hidden /> {R.install.share}</li>
        <li className="flex items-center gap-3"><PlusSquare size={22} className="shrink-0 text-primary-light" aria-hidden /> {R.install.add}</li>
        <li className="flex items-center gap-3"><img src="/runko.svg" alt="" className="h-[22px] w-[22px] shrink-0" /> {R.install.open}</li>
      </ol>
    </div>
  )
}

/**
 * Offered after a run, when the runner has just seen what it is for. "Ne zdaj"
 * twice and it is never offered again; Settings always has it.
 */
export function ReminderAsk({ userId }) {
  const key = `runko_ask_push_${userId}`
  const [prefs, setPrefs] = useState(undefined)
  const [open, setOpen] = useState(false)
  const [gone, setGone] = useState(() => Number(note.get(key)) >= 2)
  useEffect(() => {
    let live = true
    if (!gone) getPrefs(userId).then((p) => live && setPrefs(p)).catch(() => {})
    return () => { live = false }
  }, [userId, gone])
  const [justOn, setJustOn] = useState(false)
  if (gone || prefs === undefined || (prefs?.enabled && !justOn) || pushState() === 'none' || pushState() === 'denied') return null
  return (
    <section className="mb-6 mt-6 rounded-card bg-surface p-4">
      <h2 className="font-semibold text-zinc-100">{R.askTitle}</h2>
      {!open && <p className="mt-1 leading-relaxed text-zinc-300">{R.askBody}</p>}
      {open ? (
        <ReminderForm userId={userId} prefs={prefs} compact onSaved={(p) => { setPrefs(p); setJustOn(true) }} />
      ) : (
        <div className="mt-3 flex gap-2">
          <button onClick={() => setOpen(true)} className="btn-ghost flex-1">{R.askYes}</button>
          <button onClick={() => { note.set(key, (Number(note.get(key)) || 0) + 1); setGone(true) }} className="btn-ghost flex-1 !bg-transparent !ring-0">{R.askNo}</button>
        </div>
      )}
    </section>
  )
}

/** Settings → Opomniki. */
export function ReminderSettings({ userId }) {
  const [prefs, setPrefs] = useState(undefined)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    getPrefs(userId).then((p) => live && setPrefs(p)).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [userId])
  return (
    <section className="mt-10 border-t border-surface-line pt-6" id="opomniki">
      <h2 className="display text-2xl">{R.title}</h2>
      <p className="mt-2 max-w-[60ch] leading-relaxed text-zinc-300">{R.intro}</p>
      {failed ? <p className="mt-3 text-sm text-rose-300" role="alert">{t.errors.network}</p>
        : prefs === undefined ? <div className="skeleton mt-4 h-28" />
          : <ReminderForm key={String(prefs?.enabled)} userId={userId} prefs={prefs} onSaved={setPrefs} />}
    </section>
  )
}
