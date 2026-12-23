import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, CaretDown } from '@phosphor-icons/react'
import { t } from '../core/strings'
import { prefillFromPlan } from '../core/logging'
import { weekdayShortSl } from '../core/dates'
import { SessionRidge } from './Ridge'

const comma = (n) => String(n).replace('.', ',')

/** "7 km" (or "~3 km" for a session measured in minutes). */
function distanceOf(day) {
  if (!(day.distance_km > 0)) return null
  return `${day.time_based && day.type !== 'race' ? '~' : ''}${comma(day.distance_km)} km`
}

function timeOf(day) {
  if (day.duration_range) return `${day.duration_range.min}-${day.duration_range.max} min`
  return day.duration_min ? `${day.duration_min} min` : null
}

/** The one or two figures that say how big a session is, minutes first when it is run by the clock. */
export function sessionSize(day) {
  const list = day.time_based && day.type !== 'race' ? [timeOf(day)] : [distanceOf(day), timeOf(day)]
  return list.filter(Boolean)
}

function Segments({ segments }) {
  return (
    <ol className="divide-y divide-surface-line">
      {segments.map((s, i) => {
        const main = s.kind === 'main'
        const text = s.text || s.reps?.summary || `${s.distance_km} km, ${s.pace_range || s.pace}`
        return (
          <li key={i} className="grid grid-cols-[5.5rem_1fr] gap-3 py-3">
            <span className={`text-sm lowercase first-letter:uppercase ${main ? 'font-semibold text-primary-light' : 'text-zinc-400'}`}>{s.label}</span>
            <span className="min-w-0">
              <span className={`block leading-snug tabular ${main ? 'font-semibold text-zinc-50' : 'text-zinc-300'}`}>{text}</span>
              {s.hr && <span className="mt-0.5 block text-sm text-zinc-400 tabular">{t.workout.heartRate.toLowerCase()} {s.hr.min}-{s.hr.max}</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Everything about one session under its title: the effort profile, the parts,
 * how to run it and why, and the actions. Rendered from stored data only, so
 * opening one costs nothing.
 *
 * @param {boolean} [featured]  today's session: larger, and the log button is orange
 */
export function SessionBody({
  day, date, completed, locked, canLog, onQuickLog, quickLogging, featured = false, moveOptions = [], onMove,
}) {
  const navigate = useNavigate()
  const [moving, setMoving] = useState(false)
  const [moveBusy, setMoveBusy] = useState(false)
  const isTrial = day.type === 'time_trial'
  const segments = day.segments || []
  const pace = day.pace_range || day.pace
  const open = canLog && !completed && !locked

  /** Open the form already filled in with what was planned for this day. */
  const openPrefilledForm = () => {
    const pre = prefillFromPlan(day, date)
    navigate(`/log?${new URLSearchParams({
      day: day.day,
      type: day.type,
      title: day.title || '',
      distance: pre.distance,
      duration: pre.duration,
      effort: String(pre.effort),
      date: pre.date,
    })}`)
  }

  const primary = `flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-5 font-semibold transition active:scale-[0.99] disabled:opacity-60 ${
    featured ? 'bg-primary text-canvas hover:bg-primary-light' : 'bg-surface-raised text-zinc-50 hover:bg-zinc-800'
  }`

  return (
    <div>
      <SessionRidge day={day} done={completed} className={featured ? 'h-[84px]' : 'h-14'} />

      {segments.length > 0 ? (
        <Segments segments={segments} />
      ) : (
        <p className="py-3 leading-snug text-zinc-300 tabular">
          {[pace, day.hr && `${t.workout.heartRate.toLowerCase()} ${day.hr.min}-${day.hr.max}`].filter(Boolean).join(', ')}
        </p>
      )}

      {open && !isTrial && onQuickLog && (
        <button onClick={() => onQuickLog(day, date)} disabled={quickLogging} className={`mt-3 ${primary}`}>
          {quickLogging ? t.workout.logging : <><Check size={20} weight="bold" />{t.workout.doneAsPlanned}</>}
        </button>
      )}
      {/* A trial's result is typed in, never assumed. */}
      {open && isTrial && <button onClick={openPrefilledForm} className={`mt-3 ${primary}`}>{t.goals.trial.logIt}</button>}

      {open && (!isTrial || (onMove && moveOptions.length > 0)) && (
        <div className="mt-1 flex flex-wrap justify-center gap-x-6">
          {!isTrial && <button onClick={openPrefilledForm} className="link !text-zinc-300">{t.today.changeLog}</button>}
          {onMove && moveOptions.length > 0 && (
            <button onClick={() => setMoving((m) => !m)} aria-expanded={moving} className="link !text-zinc-300">{t.workout.move}</button>
          )}
        </div>
      )}
      {/* Move to a free day this week (F4): code only, no AI adaptation. */}
      {moving && (
        <div className="mt-1 animate-fade-in">
          <p className="text-sm text-zinc-300">{t.workout.moveTo}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {moveOptions.map((o) => (
              <button
                key={o.index}
                disabled={moveBusy}
                onClick={async () => {
                  setMoveBusy(true)
                  try {
                    await onMove(o.index)
                  } finally {
                    setMoveBusy(false)
                    setMoving(false)
                  }
                }}
                className="min-h-[44px] rounded-full bg-surface-raised px-4 text-sm font-medium text-zinc-100 transition hover:bg-zinc-800 disabled:opacity-50"
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {(day.how || day.why) && (
        <dl className="mt-4 space-y-3 leading-relaxed">
          {[[t.today.howTitle, day.how], [t.today.whyTitle, day.why]].filter(([, text]) => text).map(([label, text]) => (
            <div key={label}>
              <dt className="font-semibold text-zinc-100">{label}</dt>
              <dd className="max-w-[62ch] text-zinc-300">{text}</dd>
            </div>
          ))}
        </dl>
      )}

      {/* what the engine adds: pospeški, prehrana, krepilna in druga vadba */}
      {(day.strides || day.note || day.strength_note || day.cross_note) && (
        <div className="mt-4 space-y-2 text-sm leading-relaxed text-zinc-400">
          {day.strides && <p>Pospeški: {day.strides}</p>}
          {day.note && <p>{day.note}</p>}
          {day.strength_note && <p>{day.strength_note}</p>}
          {day.cross_note && <p>{day.cross_note}</p>}
        </div>
      )}
    </div>
  )
}

/**
 * One day of a week as a row: when, what, how much, done or not. A session
 * opens in place; a rest day is one quiet line.
 */
export default function WorkoutCard({ day, date, completed, isToday, locked, offPlanRun = null, defaultOpen = false, ...actions }) {
  const [open, setOpen] = useState(defaultOpen)
  const when = (
    <span className={`w-14 shrink-0 text-sm tabular ${isToday ? 'font-semibold text-primary-light' : 'text-zinc-400'}`}>
      {weekdayShortSl(date || day.day).replace('.', '')}{date ? ` ${Number(date.slice(8))}.` : ''}
    </span>
  )

  if (day.type === 'rest') {
    return (
      <li className="flex min-h-[40px] items-center gap-3 border-b border-surface-line py-2">
        {when}
        <span className="text-sm text-zinc-500">
          {day.title || t.workout.types.rest}
          {/* A run on a rest day is shown, not lost (F3). */}
          {offPlanRun && <span className="block font-medium text-zinc-200">{t.workout.offPlanRun(offPlanRun.distance)}</span>}
        </span>
      </li>
    )
  }

  return (
    <li className="border-b border-surface-line">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-[64px] w-full items-center gap-3 py-3 text-left">
        {when}
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug text-zinc-50">{day.title || t.workout.types[day.type]}</span>
          <span className="block text-sm text-zinc-400 tabular">{sessionSize(day).join(', ')}</span>
        </span>
        {completed ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-canvas" title={t.today.done}>
            <Check size={15} weight="bold" aria-label={t.today.done} />
          </span>
        ) : (
          <CaretDown size={16} className={`mx-1.5 shrink-0 text-zinc-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
        )}
      </button>
      {open && (
        <div className="pb-6 animate-fade-in">
          <SessionBody day={day} date={date} completed={completed} locked={locked} {...actions} />
        </div>
      )}
    </li>
  )
}
