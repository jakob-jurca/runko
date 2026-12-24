import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { addWorkout, getPlans, getWorkouts, currentWeekNumber, todayISO } from '../core/db'
import { coachReaction } from '../core/ai'
import { maybeAdaptPlan, applyTestResult } from '../core/plan'
import EffortScale from '../components/EffortScale'
import Spinner from '../components/Spinner'
import { WarningCircle } from '@phosphor-icons/react'
import { t } from '../core/strings'
import { friendlyError } from '../core/errors'
import { validateLogDate, DEFAULT_EFFORT } from '../core/logging'
import { climb } from '../core/climb'
import { getClimbInput } from '../core/habit'
import { MomentBody } from '../components/Moment'
import { ReminderAsk } from '../components/Reminders'

/**
 * Manual workout logging. Quick-log from the dashboard pre-fills distance and
 * duration via query params. After saving:
 *  1. the coach reacts (AI) and
 *  2. the plan engine checks whether next week needs adapting
 *     (missed = distance 0, or effort >= 4).
 */
export default function Log() {
  const { profile } = useAuth()
  const [params] = useSearchParams()

  // Opened from a workout card, these arrive already filled in.
  const [distance, setDistance] = useState(params.get('distance') || '')
  const [duration, setDuration] = useState(params.get('duration') || '')
  const [effort, setEffort] = useState(Number(params.get('effort')) || DEFAULT_EFFORT)
  // Today by default, and never later than today — see validateLogDate.
  const [date, setDate] = useState(params.get('date') || todayISO())
  const isTrial = params.get('type') === 'time_trial'
  const [seconds, setSeconds] = useState('')
  const [notes, setNotes] = useState(isTrial ? params.get('title') || '' : '')
  const [missed, setMissed] = useState(false)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null) // { reaction, adapted }
  // The climb before and after this run (core/moment.js); null until worked out.
  const [moment, setMoment] = useState(null)
  // A run already logged on this date (F3): shown, and a second save needs a confirm.
  const [duplicate, setDuplicate] = useState(null)

  const plannedDay = params.get('day')

  const submit = async (e) => {
    e.preventDefault()
    // A run in the future has not happened. Refuse it with a reason rather
    // than storing a row the dashboard will not show as done until that day.
    const dateCheck = validateLogDate(date)
    if (!dateCheck.ok) {
      setError(dateCheck.reason === 'future' ? t.log.futureDate : t.log.invalidDate)
      return
    }
    setBusy(true)
    setError('')
    try {
      // Quick-log then manual log used to store one session twice (F3).
      if (!missed && !duplicate) {
        const sameDay = (await getWorkouts(profile.id, { since: date, limit: 20 })).find(
          (w) => w.date === date && Number(w.distance) > 0
        )
        if (sameDay) {
          setDuplicate(sameDay)
          setBusy(false)
          return
        }
      }
      const workout = await addWorkout({
        user_id: profile.id,
        date,
        distance: missed ? 0 : Number(distance),
        // A time trial is typed as minutes and seconds.
        duration: missed ? 0 : isTrial ? Math.round((Number(duration) + Number(seconds || 0) / 60) * 100) / 100 : Number(duration),
        effort: missed ? 1 : effort,
        notes: missed ? `Izpuščen trening${plannedDay ? ` (${plannedDay})` : ''}. ${notes}`.trim() : notes,
        source: 'manual',
      })

      // Saved: confirm NOW (U5). The reaction and the adaptation load into
      // the done screen; a failure there can no longer invite a second submit
      // that would store the run twice.
      setDone({ reaction: null, adapted: false, fromCoach: false, pending: true })
      setBusy(false)
      if (!missed) {
        getClimbInput(profile.id)
          .then((input) => setMoment({
            before: climb({ ...input, workouts: input.workouts.filter((w) => w.id !== workout.id) }),
            after: climb({ ...input, workouts: [workout, ...input.workouts.filter((w) => w.id !== workout.id)] }),
            run: workout,
          }))
          .catch(() => {})
      }
      followUp(workout)
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  /** After the save: the coach's reaction and any plan adaptation (AI). */
  const followUp = async (workout) => {
    let reaction = missed ? t.log.fallbackMissed : t.log.fallbackReaction
    let adapted = null
    let repaced = null
    let fromCoach = false
    try {
      const [plans, recent] = await Promise.all([
        getPlans(profile.id),
        getWorkouts(profile.id, { limit: 8 }),
      ])
      const plan = plans.find((p) => p.week_number === currentWeekNumber(plans)) ?? null
      // AI INTEGRATION POINT — coach reaction + plan adaptation.
      const [reactionRes, adaptedRes] = await Promise.allSettled([
        coachReaction(profile, plan, { distance: workout.distance, duration: workout.duration, effort: workout.effort, notes }),
        // A test is meant to be hard: it moves the paces, not the week.
        isTrial && !missed ? applyTestResult(profile, plans, workout) : maybeAdaptPlan(profile, plans, workout, recent),
      ])
      if (reactionRes.status === 'fulfilled') {
        reaction = reactionRes.value.trim()
        // A canned line is not shown under the coach's name as though he had replied.
        fromCoach = true
      }
      if (adaptedRes.status === 'fulfilled') {
        if (isTrial && !missed) repaced = adaptedRes.value
        else adapted = adaptedRes.value
      }
    } catch {
      /* the run is saved; the fallback line stands */
    }
    setDone({ reaction, adapted: Boolean(adapted), repaced, fromCoach, pending: false })
  }

  if (done) {
    return (
      <main className="mx-auto max-w-md px-5 pb-12 pt-[max(3rem,env(safe-area-inset-top))] animate-fade-up sm:px-6">
        {moment ? <MomentBody {...moment} userId={profile.id} knownKm={profile.longest_run_km} /> : <h1 className="text-5xl leading-[0.95]">{missed ? t.log.missedDone : t.log.doneTitle}</h1>}
        {!missed && !moment && (
          <p className="display mt-4 flex gap-5 text-3xl text-primary-light">
            <span>{String(distance).replace('.', ',')} km</span>
            <span>{duration}{isTrial && seconds ? `:${String(seconds).padStart(2, '0')}` : ''} min</span>
          </p>
        )}

        {/* The moment has already said it: only the coach, or a change to the plan, adds to it. */}
        {(!moment || done.pending || done.fromCoach || done.adapted || done.repaced) && <div className="mt-8 border-t border-surface-line pt-5">
          {done.fromCoach && <p className="font-semibold text-zinc-100">{t.chat.title}</p>}
          {done.pending ? (
            <p className="leading-relaxed text-zinc-500 animate-pulse-dot">{t.common.thinking}</p>
          ) : (
            (!moment || done.fromCoach) && <p className={`leading-relaxed text-zinc-200 ${done.fromCoach ? 'mt-1' : ''}`}>{done.reaction}</p>
          )}
          {done.adapted && <p className="mt-3 leading-relaxed text-zinc-200">{t.log.adapted}</p>}
          {done.repaced && <p className="mt-3 leading-relaxed text-zinc-200">{done.repaced.faster ? t.log.repacedFaster : t.log.repacedSlower}</p>}
        </div>}

        {moment && <ReminderAsk userId={profile.id} />}
        <Link to="/" className="btn-primary mt-8 w-full">
          {t.log.backToDashboard}
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-md px-5 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <h1 className="text-5xl leading-[0.95] animate-fade-up">{missed ? t.log.missedTitle : t.log.title}</h1>
      {plannedDay && (
        <p className="mt-3 text-zinc-300 animate-fade-up">
          {t.log.fromPlan}: {params.get('title') || plannedDay}
        </p>
      )}

      <form onSubmit={submit} className="mt-7 space-y-7 animate-fade-up" style={{ animationDelay: '60ms' }}>
        {!missed && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="order-last col-span-2">
                <label htmlFor="log-date" className="label">
                  {t.log.date}
                </label>
                <input
                  id="log-date"
                  type="date"
                  className="input"
                  value={date}
                  max={todayISO()}
                  onChange={(e) => {
                    setDate(e.target.value)
                    setDuplicate(null)
                  }}
                />
              </div>
              <div>
                <label htmlFor="log-distance" className="label">
                  {t.log.distanceLabel}
                </label>
                <UnitInput
                  id="log-distance"
                  unit="km"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0.1"
                  required
                  placeholder="5"
                  value={distance}
                  onChange={(e) => setDistance(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="log-duration" className="label">
                  {t.log.durationLabel}
                </label>
                <UnitInput
                  id="log-duration"
                  unit={isTrial ? t.goals.logMinutes : 'min'}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  required
                  placeholder={isTrial ? '25' : '30'}
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                />
              </div>
              {isTrial && (
                <div className="col-span-2">
                  <label htmlFor="log-seconds" className="label">
                    {t.goals.logSeconds}
                  </label>
                  <UnitInput
                    id="log-seconds"
                    unit={t.goals.logSeconds}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="59"
                    step="1"
                    placeholder="30"
                    value={seconds}
                    onChange={(e) => setSeconds(e.target.value)}
                  />
                  <p className="mt-1.5 text-xs text-zinc-500">{t.goals.logTrialHint}</p>
                </div>
              )}
            </div>

            <fieldset>
              <legend className="label">{t.log.effort}</legend>
              <EffortScale value={effort} onChange={setEffort} />
            </fieldset>
          </>
        )}

        <div>
          <label htmlFor="log-notes" className="label">
            {t.log.notes}
          </label>
          <textarea
            id="log-notes"
            rows={3}
            className="input resize-none"
            placeholder={t.log.notesPlaceholder}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error && (
          <p className="flex items-start gap-2 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200 ring-1 ring-inset ring-rose-500/25">
            <WarningCircle size={18} className="mt-0.5 shrink-0" />
            {error}
          </p>
        )}

        {duplicate && (
          <div className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-100 ring-1 ring-inset ring-amber-500/25" role="status">
            <p className="font-semibold">{t.log.duplicateTitle}</p>
            <p className="mt-1 leading-relaxed">{t.log.duplicateBody(duplicate.distance)}</p>
          </div>
        )}

        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? (
            <>
              <Spinner className="h-5 w-5 text-canvas" /> {t.log.saving}
            </>
          ) : missed ? (
            t.log.missedSave
          ) : duplicate ? (
            t.log.duplicateConfirm
          ) : (
            t.log.submit
          )}
        </button>
        <button type="button" onClick={() => setMissed((m) => !m)} className="link !mt-2 w-full justify-center !text-zinc-300">
          {missed ? t.log.didRun : t.log.missed}
        </button>
      </form>
    </main>
  )
}

/** A number input with its unit set inside the field, on the right. */
function UnitInput({ unit, ...props }) {
  return (
    <div className="relative">
      <input {...props} className="input display !py-4 pr-16 text-3xl" />
      <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-zinc-500">
        {unit}
      </span>
    </div>
  )
}
