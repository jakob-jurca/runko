import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { openPortal, formatDateSl, planBuildNote } from '../core/subscription'
import { getMemories, deleteMemory } from '../core/memory'
import { goalLabel } from '../core/periodization'
import { maxHeartRate } from '../core/heart-rate'
import { X } from '@phosphor-icons/react'
import { t } from '../core/strings'
import { friendlyError } from '../core/errors'
import HealthProfile from '../components/HealthProfile'
import { updateProfile } from '../core/db'
import { ExportData, DeleteAccount } from '../components/AccountActions'
import { supabase } from '../core/supabase'
import { changePassword, signOutEverywhere, MIN_PASSWORD_LENGTH } from '../core/auth-flows'

// Support contact (web build setting, hidden while empty). Not in core/env.js:
// the mobile app has its own config.
const SUPPORT_EMAIL = String(import.meta.env.VITE_SUPPORT_EMAIL || '').trim()

export default function Settings() {
  const { session, profile, access, signOut, refreshProfile } = useAuth()
  const navigate = useNavigate()

  const [editingProfile, setEditingProfile] = useState(false)

  // What the coach remembers about this runner.
  const [memories, setMemories] = useState([])
  const [memoryError, setMemoryError] = useState('')

  useEffect(() => {
    let cancelled = false
    getMemories(profile.id)
      .then((rows) => !cancelled && setMemories(rows))
      .catch((err) => !cancelled && setMemoryError(friendlyError(err)))
    return () => {
      cancelled = true
    }
  }, [profile.id])

  const forget = async (id) => {
    const previous = memories
    setMemories((rows) => rows.filter((r) => r.id !== id)) // optimistic
    try {
      await deleteMemory(id)
    } catch (err) {
      setMemories(previous) // put it back
      setMemoryError(friendlyError(err))
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <h1 className="text-[1.75rem] font-bold tracking-tight animate-fade-up">{t.settings.title}</h1>

      {/* Profile */}
      <section className="card mt-6 animate-fade-up" style={{ animationDelay: '50ms' }}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-zinc-100">{t.settings.profile}</h2>
          {!editingProfile && (
            <button onClick={() => setEditingProfile(true)} className="min-h-[40px] rounded-full px-3 text-sm font-medium text-primary-light hover:bg-surface-raised">
              {t.settings.editProfile}
            </button>
          )}
        </div>
        {editingProfile && (
          <ProfileEditor
            profile={profile}
            onDone={async (changed) => {
              setEditingProfile(false)
              if (changed) await refreshProfile()
            }}
          />
        )}
        <dl className={`divide-y divide-surface-line text-sm ${editingProfile ? 'hidden' : ''}`}>
          <Row label={t.settings.name} value={profile.name} />
          <Row label={t.settings.email} value={session.user.email} />
          <Row label={t.settings.age} value={profile.age} />
          <Row label={t.settings.weight} value={profile.weight ? `${profile.weight} kg` : null} />
          <Row label={t.settings.level} value={t.settings.levels[profile.fitness_level]} />
          <Row label={t.settings.goal} value={goalLabel(profile)} />
          <Row label={t.settings.maxHr} value={maxHeartRate(profile.age) ? `${maxHeartRate(profile.age)} bpm` : null} />
        </dl>
      </section>

      {/* Optional health data — consent first, delete any time */}
      <HealthProfile profile={profile} onChanged={refreshProfile} />

      {/* What the coach remembers */}
      <section className="card mt-4 animate-fade-up" style={{ animationDelay: '60ms' }}>
        <h2 className="mb-1 text-base font-semibold text-zinc-100">
          {t.settings.memoryTitle}
        </h2>
        <p className="mb-4 max-w-[60ch] text-sm leading-relaxed text-zinc-500">
          {t.settings.memoryBody}
        </p>

        {memories.length === 0 ? (
          <p className="text-sm text-zinc-500">
            {t.settings.memoryEmpty}
          </p>
        ) : (
          <ul className="space-y-2">
            {memories.map((m) => (
              <li
                key={m.id}
                className="flex items-start gap-3 rounded-xl bg-canvas/70 p-3 animate-fade-in"
              >
                <span className="mt-0.5 shrink-0 rounded-full bg-primary-faint px-2 py-0.5 text-xs font-semibold text-primary-light">
                  {t.settings.memoryCategories[m.category] || m.category}
                </span>
                <p className="min-w-0 flex-1 text-sm leading-relaxed text-zinc-200">{m.content}</p>
                <button
                  onClick={() => forget(m.id)}
                  aria-label={t.settings.forget}
                  title={t.settings.forget}
                  className="-m-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-300"
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {memoryError && <p className="mt-3 text-sm text-rose-300">{memoryError}</p>}
      </section>

      {/* Training plan — rebuild any time */}
      <section className="card mt-4 animate-fade-up" style={{ animationDelay: '75ms' }}>
        <h2 className="mb-1 text-base font-semibold text-zinc-100">
          {t.settings.planTitle}
        </h2>
        <p className="mb-4 max-w-[60ch] text-sm leading-relaxed text-zinc-500">
          {t.settings.planBody}
        </p>
        <button
          onClick={() => navigate('/onboarding?rebuild=1')}
          className="btn-primary w-full text-sm"
        >
          {t.settings.createNewPlan}
        </button>
        {planBuildNote(access) && <p className="mt-2 text-xs leading-relaxed text-zinc-500">{planBuildNote(access)}</p>}
      </section>

      {/* Naročnina: what the server says, and the Stripe portal for the rest */}
      {/* Hidden while payments are off: there is nothing to subscribe to or manage yet. */}
      {access?.paymentsEnabled && <Subscription access={access} />}

      {/* Account: the password is changed here, with the current one. The
          email address is shown in the profile above and cannot be changed
          in the app (not supported yet, so there is no control for it). */}
      <ChangePassword email={session.user.email} />

      {/* Your data: export everything, or delete the account for good (S2). */}
      <section className="card mt-4 animate-fade-up" style={{ animationDelay: '175ms' }}>
        <h2 className="text-base font-semibold text-zinc-100">{t.account.sectionTitle}</h2>
        <h3 className="mt-4 text-sm font-semibold text-zinc-200">{t.account.exportTitle}</h3>
        <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-zinc-400">{t.account.exportBody}</p>
        <ExportData className="mt-4" />
        <h3 className="mt-6 text-sm font-semibold text-zinc-200">{t.account.deleteTitle}</h3>
        <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-zinc-400">{t.account.deleteBody}</p>
        <DeleteAccount className="mt-4" />
        <SignOutEverywhere />
        <p className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-sm text-zinc-400">
          <Link to="/zasebnost" className="underline underline-offset-4 hover:text-zinc-200">{t.legal.privacy}</Link>
          <Link to="/pogoji" className="underline underline-offset-4 hover:text-zinc-200">{t.legal.terms}</Link>
        </p>
        {SUPPORT_EMAIL && (
          <p className="mt-3 text-sm text-zinc-400">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-4 hover:text-zinc-200">{t.account.contact(SUPPORT_EMAIL)}</a>
          </p>
        )}
      </section>

      <button
        onClick={signOut}
        className="btn-ghost mt-6 w-full !text-rose-300 hover:!bg-rose-500/10 animate-fade-up"
        style={{ animationDelay: '200ms' }}
      >
        {t.settings.signOut}
      </button>

      <p className="mt-8 text-center font-mono text-xs text-zinc-400">{t.settings.version}</p>
    </main>
  )
}

/**
 * "Naročnina": the plan as the server sees it, and one button to the Stripe
 * Customer Portal (change plan, cancel, card, invoices). Runners without a
 * Stripe customer yet (old trial, comped) choose a plan instead.
 */
function Subscription({ access }) {
  const B = t.billing
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const a = access || {}

  const manage = async () => {
    setBusy(true)
    setError('')
    const result = await openPortal()
    if (result.ok) {
      window.location.assign(result.url)
      return
    }
    setBusy(false)
    setError(result.message)
  }

  const creator = a.tier === 'creator'
  const plan = creator ? B.tiers.creator : a.comped ? B.tiers.pro : a.chosenTier ? B.tiers[a.chosenTier] : B.tiers[a.tier]
  const line = creator
    ? B.creator
    : a.comped
    ? B.comped
    : a.paymentFailed
      ? B.paymentFailed
      : a.tier === 'trial'
        ? B.trialUntil(formatDateSl(a.trialEndsAt), a.chosenTier ? B.tiers[a.chosenTier] : null)
        : a.cancelAtPeriodEnd && a.renewsAt
          ? B.endsOn(formatDateSl(a.renewsAt))
          : a.renewsAt
            ? B.renews(formatDateSl(a.renewsAt))
            : null

  return (
    <section className="card mt-4 animate-fade-up" style={{ animationDelay: '100ms' }}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-zinc-100">{B.sectionTitle}</h2>
        {plan && (
          <span className="rounded-full bg-primary-faint px-2.5 py-1 text-xs font-semibold text-primary-light">
            {plan}{a.interval && !a.comped && !creator ? ` · ${B.intervals[a.interval]}` : ''}
          </span>
        )}
      </div>
      {line && <p className={`text-sm ${a.paymentFailed ? 'text-amber-200' : 'text-zinc-400'}`}>{line}</p>}
      {a.hasCustomer ? (
        <>
          <button onClick={manage} disabled={busy} className="btn-ghost mt-4 w-full text-sm">
            {busy ? B.opening : B.manage}
          </button>
          <p className="mt-2 text-xs text-zinc-500">{B.manageHint}</p>
        </>
      ) : (
        !a.comped && !creator && (
          <button onClick={() => navigate('/paket')} className="btn-primary mt-4 w-full text-sm">
            {B.choosePlan}
          </button>
        )
      )}
      {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}
    </section>
  )
}

/**
 * Change the password while signed in. Closed by default; the flow and its
 * messages are core/auth-flows.js changePassword (the current password is
 * checked with the auth server before anything is saved).
 */
function ChangePassword({ email }) {
  const A = t.settings.account
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setDone('')
    setBusy(true)
    const result = await changePassword(supabase, { email, current, next, confirm })
    setBusy(false)
    if (!result.ok) return setError(result.message)
    setCurrent('')
    setNext('')
    setConfirm('')
    setOpen(false)
    setDone(result.message)
  }

  return (
    <section className="card mt-4 animate-fade-up" style={{ animationDelay: '150ms' }}>
      <h2 className="text-base font-semibold text-zinc-100">{A.title}</h2>
      {done && <p className="mt-3 text-sm text-emerald-400" role="status">{done}</p>}
      {!open ? (
        <button onClick={() => { setOpen(true); setDone('') }} className="btn-ghost mt-4 w-full text-sm">
          {A.changePassword}
        </button>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-4">
          {/* Lets a password manager file the new password under the right account. */}
          <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
          <div>
            <label className="label" htmlFor="pw-current">{A.currentPassword}</label>
            <input
              id="pw-current"
              type="password"
              required
              autoComplete="current-password"
              className="input"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="pw-new">{A.newPassword}</label>
            <input
              id="pw-new"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              className="input"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="pw-confirm">{A.confirmPassword}</label>
            <input
              id="pw-confirm"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              className="input"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          {error && <p className="text-sm text-rose-300" role="alert">{error}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full text-sm">
            {busy ? t.log.saving : A.save}
          </button>
          <button
            type="button"
            onClick={() => { setOpen(false); setError('') }}
            className="w-full text-center text-xs text-zinc-500 underline underline-offset-4 hover:text-zinc-300"
          >
            {t.common.cancel}
          </button>
          <p className="text-xs leading-relaxed text-zinc-500">{A.forgot}</p>
        </form>
      )}
    </section>
  )
}

/**
 * Name, age and weight, edited in place (AUDIT F5). Goal and training days
 * stay behind a plan rebuild. Age under 15 is refused by db.js (S4).
 */
function ProfileEditor({ profile, onDone }) {
  const [name, setName] = useState(profile.name || '')
  const [age, setAge] = useState(profile.age ? String(profile.age) : '')
  const [weight, setWeight] = useState(profile.weight ? String(profile.weight) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await updateProfile(profile.id, {
        name: name.trim() || null,
        age: age ? Number(age) : null,
        weight: weight ? Number(weight) : null,
      })
      onDone(true)
    } catch (err) {
      setError(err.code === 'under_15' ? err.message : friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label className="label" htmlFor="p-name">{t.settings.name}</label>
        <input id="p-name" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="p-age">{t.settings.age}</label>
          <input id="p-age" type="number" inputMode="numeric" min="15" max="100" className="input" value={age} onChange={(e) => setAge(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="p-weight">
            {t.settings.weight} <span className="font-normal text-zinc-400">({t.common.optional})</span>
          </label>
          <input id="p-weight" type="number" inputMode="decimal" min="30" max="250" step="0.5" className="input" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </div>
      </div>
      <p className="text-xs leading-relaxed text-zinc-400">{t.settings.editProfileHint}</p>
      {error && <p className="text-sm text-rose-300" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => onDone(false)} disabled={busy} className="btn-ghost flex-1 text-sm">{t.common.cancel}</button>
        <button type="submit" disabled={busy} className="btn-primary flex-1 text-sm">{busy ? t.log.saving : t.common.save}</button>
      </div>
    </form>
  )
}

/** Ends every session of this account, here too (lost phone, shared computer). */
function SignOutEverywhere() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true)
    setError('')
    const result = await signOutEverywhere(supabase)
    setBusy(false)
    if (!result.ok) setError(t.account.signOutEverywhereFailed)
  }
  return (
    <div className="mt-3">
      <button onClick={run} disabled={busy} className="btn-ghost w-full text-sm">
        {t.account.signOutEverywhere}
      </button>
      {error && <p className="mt-2 text-sm text-rose-300" role="alert">{error}</p>}
    </div>
  )
}

function Row({ label, value, capitalize }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-zinc-500">{label}</dt>
      <dd className={`truncate text-right font-medium ${capitalize ? 'capitalize' : ''}`}>{value || '-'}</dd>
    </div>
  )
}
