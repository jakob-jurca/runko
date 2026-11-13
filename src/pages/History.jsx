import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CaretLeft, PencilSimple } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { getWorkouts, updateWorkout, deleteWorkout } from '../core/db'
import { groupByWeek, paceOf } from '../core/run-history'
import { weekdayDateSl, dayMonthShortSl, todayISO } from '../core/dates'
import { formatPace } from '../core/coach-prompt'
import { friendlyError } from '../core/errors'
import { t } from '../core/strings'
import { PlanSkeleton } from '../components/Skeletons'
import Dialog from '../components/Dialog'

const PAGE = 100
const H = t.history

/**
 * /teki: every logged run, by week with totals (AUDIT F2), and the place to
 * correct or delete one (F1).
 */
export default function History() {
  const { profile } = useAuth()
  const [runs, setRuns] = useState([])
  const [limit, setLimit] = useState(PAGE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let cancelled = false
    setError('')
    getWorkouts(profile.id, { limit })
      .then((rows) => !cancelled && setRuns(rows))
      .catch((err) => !cancelled && setError(friendlyError(err)))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [profile.id, limit])

  const weeks = useMemo(() => groupByWeek(runs), [runs])

  if (loading) return <PlanSkeleton />

  return (
    <main className="mx-auto max-w-2xl px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <Link to="/" className="inline-flex min-h-[44px] items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200">
        <CaretLeft size={16} /> {t.nav.home}
      </Link>
      <h1 className="mt-2 text-[1.75rem] font-bold tracking-tight">{H.title}</h1>
      {notice && <p className="mt-3 text-sm text-emerald-400" role="status">{notice}</p>}
      {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}

      {!weeks.length && !error ? (
        <div className="card mt-6 text-sm leading-relaxed text-zinc-300">
          {H.empty}
          <Link to="/log" className="btn-primary mt-4 w-full">{t.nav.log}</Link>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {weeks.map((w) => (
            <section key={w.weekStart} aria-label={H.weekOf(dayMonthShortSl(w.weekStart))}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-semibold text-zinc-300">{H.weekOf(dayMonthShortSl(w.weekStart))}</h2>
                <span className="font-mono text-xs text-zinc-400">{H.weekTotals(w.km, w.count)}</span>
              </div>
              <ul className="divide-y divide-surface-line overflow-hidden rounded-card bg-surface ring-1 ring-inset ring-surface-line">
                {w.runs.map((run) =>
                  editing === run.id ? (
                    <li key={run.id} className="p-4">
                      <RunEditor
                        run={run}
                        userId={profile.id}
                        onCancel={() => setEditing(null)}
                        onSaved={(row) => {
                          setRuns((rs) => rs.map((r) => (r.id === row.id ? row : r)).sort((a, b) => (a.date < b.date ? 1 : -1)))
                          setEditing(null)
                          setNotice(H.saved)
                        }}
                        onDeleted={(id) => {
                          setRuns((rs) => rs.filter((r) => r.id !== id))
                          setEditing(null)
                          setNotice(H.deleted)
                        }}
                      />
                    </li>
                  ) : (
                    <li key={run.id}>
                      <button
                        onClick={() => { setEditing(run.id); setNotice('') }}
                        className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-raised"
                        aria-label={`${H.edit}: ${weekdayDateSl(run.date)}`}
                      >
                        <span className="w-24 shrink-0 text-sm text-zinc-400">{weekdayDateSl(run.date)}</span>
                        <span className="min-w-0 flex-1 text-sm">
                          {Number(run.distance) > 0 ? (
                            <span className="font-mono">
                              {String(run.distance).replace('.', ',')} km · {Math.round(run.duration)} min
                              {paceOf(run) && <span className="text-zinc-400"> · {H.pace(formatPace(paceOf(run)))}</span>}
                            </span>
                          ) : (
                            <span className="text-zinc-400">{H.missed}</span>
                          )}
                        </span>
                        <span className="shrink-0 text-xs text-zinc-400">{t.log.efforts[(run.effort || 3) - 1]?.label}</span>
                        <PencilSimple size={16} className="shrink-0 text-zinc-400" aria-hidden />
                      </button>
                    </li>
                  )
                )}
              </ul>
            </section>
          ))}
          {runs.length >= limit && (
            <button onClick={() => setLimit((l) => l + PAGE)} className="btn-ghost w-full text-sm">
              {H.loadMore}
            </button>
          )}
        </div>
      )}
    </main>
  )
}

function RunEditor({ run, userId, onCancel, onSaved, onDeleted }) {
  const [date, setDate] = useState(run.date)
  const [distance, setDistance] = useState(String(run.distance ?? ''))
  const [duration, setDuration] = useState(String(run.duration ?? ''))
  const [effort, setEffort] = useState(run.effort || 3)
  const [notes, setNotes] = useState(run.notes || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSaved(await updateWorkout(userId, run.id, { date, distance, duration, effort, notes }))
    } catch (err) {
      setError(err.userFacing ? err.message : friendlyError(err))
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteWorkout(userId, run.id)
      onDeleted(run.id)
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
      setConfirm(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label" htmlFor={`d-${run.id}`}>{t.log.date}</label>
          <input id={`d-${run.id}`} type="date" className="input" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={`km-${run.id}`}>{t.log.distance}</label>
          <input id={`km-${run.id}`} type="number" inputMode="decimal" step="0.1" min="0" className="input" value={distance} onChange={(e) => setDistance(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={`min-${run.id}`}>{t.log.duration}</label>
          <input id={`min-${run.id}`} type="number" inputMode="numeric" min="0" className="input" value={duration} onChange={(e) => setDuration(e.target.value)} />
        </div>
      </div>
      <div>
        <span className="label">{t.log.effort}</span>
        <div className="grid grid-cols-5 gap-1.5">
          {t.log.efforts.map((ef) => (
            <button
              key={ef.v}
              type="button"
              aria-pressed={effort === ef.v}
              onClick={() => setEffort(ef.v)}
              className={`min-h-[44px] rounded-xl px-1 text-xs font-medium transition ${effort === ef.v ? 'bg-primary-faint text-primary-light ring-1 ring-inset ring-primary/60' : 'bg-surface-raised text-zinc-300'}`}
            >
              {ef.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor={`n-${run.id}`}>{t.log.notes}</label>
        <textarea id={`n-${run.id}`} rows={2} maxLength={2000} className="input resize-none" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {error && <p className="text-sm text-rose-300" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="btn-ghost flex-1 text-sm">{t.common.cancel}</button>
        <button type="submit" disabled={busy} className="btn-primary flex-1 text-sm">{busy ? H.saving : H.save}</button>
      </div>
      <button type="button" onClick={() => setConfirm(true)} disabled={busy} className="w-full text-center text-sm font-medium text-rose-300 underline-offset-4 hover:underline">
        {H.delete}
      </button>
      {confirm && (
        <Dialog labelledBy={`del-${run.id}`} onClose={() => setConfirm(false)} busy={busy}>
          <h2 id={`del-${run.id}`} className="text-lg font-semibold">{H.deleteTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">{H.deleteBody}</p>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setConfirm(false)} disabled={busy} className="btn-ghost flex-1 text-sm">{t.common.cancel}</button>
            <button type="button" onClick={remove} disabled={busy} className="btn-primary flex-1 !bg-rose-600 text-sm hover:!bg-rose-500">{H.deleteConfirm}</button>
          </div>
        </Dialog>
      )}
    </form>
  )
}
