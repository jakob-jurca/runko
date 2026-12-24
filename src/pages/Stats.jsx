import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { callFunction, formatDateSl } from '../core/subscription'
import { dayMonthShortSl } from '../core/dates'
import { t } from '../core/strings'
import { PlanSkeleton } from '../components/Skeletons'

const S = t.stats
const STEP_ORDER = ['aim', 'path', 'name', 'level', 'goal', 'goals', 'block', 'experience', 'safety', 'days', 'runbefore', 'runs', 'gorun', 'notes', 'clarify', 'blocked', 'done']

/** /pregled — totals for the creator. The server refuses everyone else. */
export default function Stats() {
  const { access } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const creator = access?.tier === 'creator'
  useEffect(() => {
    if (creator) callFunction('stats').then(setData).catch((err) => setError(err.message || S.failed))
  }, [creator])
  if (!creator) return <Navigate to="/" replace />
  if (error) return <main className="mx-auto max-w-xl px-5 pt-16 text-zinc-300" role="alert">{S.failed} {error}</main>
  if (!data) return <PlanSkeleton />
  const steps = Object.entries(S.steps).map(([k, label]) => [label, data.steps[k] ?? 0])
  const onboarding = STEP_ORDER.filter((s) => data.onboarding[`onb_${s}`]).map((s) => [S.onboardingSteps[s], data.onboarding[`onb_${s}`]])
  const uses = Object.entries(S.useNames).filter(([k]) => data.uses[k]).map(([k, label]) => [label, data.uses[k]])
  return (
    <main className="mx-auto max-w-xl px-5 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))] lg:px-0">
      <h1 className="text-5xl leading-[0.95]">{S.title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-zinc-400">{data.counting_since ? S.note(formatDateSl(data.counting_since)) : S.noCount}</p>
      <dl className="mt-6 grid grid-cols-3 gap-3">
        {[[S.people, data.people], [S.activated, data.activated, S.activatedHint], [S.reminders, data.reminders]].map(([label, n, hint]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="mt-1 text-sm leading-snug text-zinc-300">{label}{hint && <span className="block text-zinc-400">{hint}</span>}</dt>
            <dd className="display text-4xl text-zinc-50">{n}</dd>
          </div>
        ))}
      </dl>
      <Section title={S.returns}>
        <dl className="divide-y divide-surface-line border-y border-surface-line">
          {data.returns.map((r) => (
            <div key={r.day} className="flex items-baseline justify-between gap-3 py-3">
              <dt className="text-zinc-300">{S.returnRow[r.day]}<span className="block text-sm text-zinc-400">{S.of(r.came, r.of)}</span></dt>
              <dd className="display text-2xl">{r.of ? `${Math.round((r.came / r.of) * 100)} %` : '-'}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title={S.weeks}>
        <table className="w-full text-left tabular">
          <thead><tr className="border-b border-surface-line text-sm text-zinc-400"><th className="py-2 font-medium">{S.week}</th><th className="text-right font-medium">{S.runners}</th><th className="text-right font-medium">{S.sessions}</th></tr></thead>
          <tbody>
            {[...data.weeks].reverse().map((w) => (
              <tr key={w.monday} className="border-b border-surface-line"><td className="py-2 text-zinc-300">{dayMonthShortSl(w.monday)}</td><td className="text-right">{w.runners}</td><td className="text-right">{w.sessions}</td></tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title={S.funnel}><Bars rows={steps} /></Section>
      {onboarding.length > 0 && <Section title={S.onboarding}><Bars rows={onboarding} /></Section>}
      {uses.length > 0 && <Section title={S.uses}><Bars rows={uses} /></Section>}
    </main>
  )
}

const Section = ({ title, children }) => <section className="mt-9"><h2 className="display mb-3 text-2xl">{title}</h2>{children}</section>

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map(([, n]) => n))
  return (
    <ul className="space-y-2.5">
      {rows.map(([label, n]) => (
        <li key={label}>
          <span className="flex justify-between text-sm"><span className="text-zinc-300">{label}</span><span className="tabular text-zinc-50">{n}</span></span>
          <span className="mt-1 block h-2 rounded-full bg-primary" style={{ width: `${Math.max(1, (n / max) * 100)}%` }} aria-hidden />
        </li>
      ))}
    </ul>
  )
}
