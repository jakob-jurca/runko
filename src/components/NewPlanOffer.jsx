import { useState } from 'react'
import { Link } from 'react-router-dom'
import { t } from '../core/strings'
import { isEarlierPlan } from '../core/journey'
import { planBuildNote } from '../core/subscription'

const store = {
  get: (key) => { try { return localStorage.getItem(key) } catch { return null } },
  set: (key) => { try { localStorage.setItem(key, '1') } catch { /* private mode: asked again next time */ } },
}

/**
 * For a plan built before the present engine: a new one is offered, never made
 * on its own. Building goes through the usual flow, which says what it replaces
 * and asks. Declined once, this plan is not asked about again.
 */
export default function NewPlanOffer({ plans, userId, access }) {
  const key = `runko_new_plan_${userId}_${plans[0]?.created_at ?? ''}`
  const [declined, setDeclined] = useState(() => Boolean(store.get(key)))
  // Not allowed to build yet: an offer that ends at a closed door is no offer.
  if (declined || !isEarlierPlan(plans) || planBuildNote(access)) return null
  const N = t.onboarding.newEngine
  return (
    <section className="mt-5 rounded-card bg-surface p-4" aria-labelledby="new-plan-title">
      <h2 id="new-plan-title" className="font-semibold text-zinc-100">{N.title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-zinc-300">{N.body}</p>
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">{N.keep}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link to="/onboarding?rebuild=1" className="btn-primary">{N.make}</Link>
        <button
          onClick={() => {
            store.set(key)
            setDeclined(true)
          }}
          className="btn-ghost"
        >
          {N.later}
        </button>
      </div>
    </section>
  )
}
