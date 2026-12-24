import { useState } from 'react'
import { Link } from 'react-router-dom'
import { t } from '../core/strings'
import { isEarlierPlan } from '../core/journey'
import { startFault } from '../core/plan-start'
import { planBuildNote } from '../core/subscription'

const store = {
  get: (key) => { try { return localStorage.getItem(key) } catch { return null } },
  set: (key) => { try { localStorage.setItem(key, '1') } catch { /* private mode: asked again next time */ } },
}

/**
 * For a plan built before the present engine, or one that starts too hard for
 * this runner (core/plan-start.js): a new one is offered, never made on its
 * own. Building goes through the usual flow, which says what it replaces and
 * asks. Declined once, this plan is not asked about again.
 */
export default function NewPlanOffer({ plans, workouts, today, userId, access }) {
  const fault = startFault({ plans, workouts, today })
  const key = `runko_${fault ? 'start_fault' : 'new_plan'}_${userId}_${plans[0]?.created_at ?? ''}`
  const [declined, setDeclined] = useState(null)
  const closed = planBuildNote(access)
  // Not allowed to build yet: an offer that ends at a closed door is no offer.
  // A fault is still told, with what to do meanwhile.
  if (declined === key || store.get(key) || (!fault && (!isEarlierPlan(plans) || closed))) return null
  const N = t.onboarding.newEngine
  const F = t.onboarding.startFault
  return (
    <section className="mt-5 rounded-card bg-surface p-4" aria-labelledby="new-plan-title">
      <h2 id="new-plan-title" className="font-semibold text-zinc-100">{fault ? F.title : N.title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-zinc-300">{fault ? F[fault.reason](fault.km, fault.known) : N.body}</p>
      {fault && <p className="mt-2 text-sm leading-relaxed text-zinc-300">{F.meanwhile}</p>}
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">{closed ?? N.keep}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {!closed && <Link to="/onboarding?rebuild=1" className="btn-primary">{fault ? F.make : N.make}</Link>}
        <button
          onClick={() => {
            store.set(key)
            setDeclined(key)
          }}
          className="btn-ghost"
        >
          {closed ? F.understood : N.later}
        </button>
      </div>
    </section>
  )
}
