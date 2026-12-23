import { CaretRight } from '@phosphor-icons/react'
import { t } from '../core/strings'
import { formatTrialTime, blockSummary } from '../core/goal-progress'
import { adjustmentText } from '../core/planning/goals'

const G = t.goals

/** A thin bar, 0-100. */
function Bar({ percent }) {
  return (
    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-raised" aria-hidden>
      <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
    </div>
  )
}

function Figure({ label, value, hint }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-zinc-400">{label}</p>
      <p className="mt-0.5 display text-3xl text-zinc-50">{value}</p>
      {hint && <p className="mt-0.5 text-sm text-zinc-400">{hint}</p>}
    </div>
  )
}

function TimeTrial({ metric }) {
  const T = G.trial
  const a = metric.first
  const b = metric.last
  const change = metric.changeMinutes
  return (
    <div>
      <p className="text-sm font-semibold text-zinc-200">{T.title}</p>
      <div className="mt-3 grid grid-cols-2 gap-4">
        <Figure
          label={T.first}
          value={a?.result ? formatTrialTime(a.result.minutes) : '-'}
          hint={a?.result ? null : a ? T.notYet : null}
        />
        {b && (
          <Figure
            label={T.last}
            value={b.result ? formatTrialTime(b.result.minutes) : '-'}
            hint={b.result ? null : T.planned(b.week)}
          />
        )}
      </div>
      {change !== null && (
        <p className="mt-3 text-sm text-primary-light">
          {Math.abs(change) < 1 / 60 ? T.same : T.change(change < 0, formatTrialTime(Math.abs(change)))}
        </p>
      )}
    </div>
  )
}

function LongestRun({ metric }) {
  const L = G.longest
  const { startMinutes: start, bestMinutes: best, targetMinutes: target } = metric
  const span = target && target > start ? target - start : 0
  return (
    <div>
      <p className="text-sm font-semibold text-zinc-200">{L.title}</p>
      {best > 0 ? (
        <>
          <p className="mt-2 display text-3xl text-zinc-50">{L.minutes(best)}</p>
          <p className="mt-0.5 text-sm text-zinc-400">
            {L.start(start)}
            {target ? `, ${L.target(target)}` : ''}
          </p>
          {span > 0 && <Bar percent={((best - start) / span) * 100} />}
        </>
      ) : (
        <p className="mt-2 text-sm text-zinc-400">{L.none}</p>
      )}
    </div>
  )
}

function Completion({ metric }) {
  const C = G.completion
  return (
    <div>
      <p className="text-sm font-semibold text-zinc-200">{C.title}</p>
      {metric.planned > 0 ? (
        <>
          <p className="mt-2 display text-3xl text-zinc-50">
            {C.of(metric.done, metric.planned)}
          </p>
          <Bar percent={metric.percent} />
        </>
      ) : (
        <p className="mt-2 text-sm text-zinc-400">{C.none}</p>
      )}
    </div>
  )
}

const METRICS = { time_trial: TimeTrial, longest_run: LongestRun, completion: Completion }

/** The goal's progress metric (and the secondary goal's), under the phase card. */
export function GoalProgressCard({ progress }) {
  const { goal } = progress
  return (
    <section className="mt-8 border-t border-surface-line pt-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display text-2xl">{t.goals.items[goal.main].label}</h2>
        <span className="text-sm text-zinc-400">{G.blockWeek(progress.week, progress.totalWeeks)}</span>
      </div>
      <div className="mt-4 space-y-5">
        {progress.metrics.map((m) => {
          const Metric = METRICS[m.kind]
          return <Metric key={m.kind} metric={m} />
        })}
      </div>
      {goal.adjustments?.length > 0 && (
        <div className="mt-4 space-y-1 border-t border-surface-line pt-3 text-sm leading-relaxed text-zinc-400">
          {goal.adjustments.map((a) => (
            <p key={a.id}>{adjustmentText(a)}</p>
          ))}
        </div>
      )}
    </section>
  )
}

/**
 * A race plan that has ended (AUDIT F9): the same "what next" as a goal
 * block, with easy recovery weeks first. Counts come from the logged runs.
 */
export function RaceEndCard({ runs, km, onNext }) {
  const N = G.next
  const R = G.raceEnd
  const options = [
    { id: 'recover', label: R.recover, hint: R.recoverHint },
    { id: 'race', label: N.race, hint: N.raceHint },
    { id: 'switch', label: N.switch, hint: N.switchHint },
  ]
  return (
    <section className="mt-6 animate-fade-up">
      <h1 className="text-5xl leading-[0.95]">{R.title}</h1>
      <p className="mt-4 leading-relaxed text-zinc-300">{R.summary(runs, km)}</p>
      <h2 className="display mt-7 text-2xl">{N.title}</h2>
      <div className="mt-3 space-y-2">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onNext(o.id)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl bg-surface-raised px-4 py-3 text-left transition hover:bg-zinc-800 active:scale-[0.99]"
          >
            <span className="min-w-0">
              <span className="block font-semibold text-zinc-50">{o.label}</span>
              <span className="block text-sm text-zinc-400">{o.hint}</span>
            </span>
            <CaretRight size={16} className="shrink-0 text-zinc-400" />
          </button>
        ))}
      </div>
    </section>
  )
}

/** The last week of the block: how it went, and where to go next. */
export function BlockEndCard({ progress, onNext }) {
  const N = G.next
  const options = [
    { id: 'repeat', label: N.repeat, hint: N.repeatHint },
    { id: 'switch', label: N.switch, hint: N.switchHint },
    { id: 'race', label: N.race, hint: N.raceHint },
  ]
  return (
    <section className="mt-6 animate-fade-up">
      <p className="text-zinc-400">{G.endTitle}</p>
      <h1 className="mt-1 text-5xl leading-[0.95]">{G.endSummaryTitle}</h1>
      <div className="mt-4 space-y-1.5 leading-relaxed text-zinc-300">
        {blockSummary(progress).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <h2 className="display mt-7 text-2xl">{N.title}</h2>
      <div className="mt-3 space-y-2">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onNext(o.id)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl bg-surface-raised px-4 py-3 text-left transition hover:bg-zinc-800 active:scale-[0.99]"
          >
            <span className="min-w-0">
              <span className="block font-semibold text-zinc-50">{o.label}</span>
              <span className="block text-sm text-zinc-400">{o.hint}</span>
            </span>
            <CaretRight size={16} className="shrink-0 text-zinc-500" />
          </button>
        ))}
      </div>
    </section>
  )
}
