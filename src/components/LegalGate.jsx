import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../core/supabase'
import { legalAcceptance } from '../core/legal'
import { useAuth } from '../context/AuthContext'
import { t } from '../core/strings'

/**
 * Shown to a signed-in runner who has not accepted the CURRENT terms and
 * privacy policy (signed up before they existed, or before a change). The
 * acceptance goes to the auth user's metadata, like at signup (core/legal.js).
 */
export default function LegalGate() {
  const { signOut } = useAuth()
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const accept = async () => {
    setBusy(true)
    setError('')
    // USER_UPDATED refreshes the session in AuthContext, which lifts this gate.
    const { error: err } = await supabase.auth.updateUser({ data: legalAcceptance() })
    setBusy(false)
    if (err) setError(t.legal.gateFailed)
  }

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col justify-center px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">{t.legal.gateTitle}</h1>
      <p className="mt-3 leading-relaxed text-zinc-300">{t.legal.gateBody}</p>
      <label className="mt-6 flex items-start gap-3 text-sm leading-relaxed text-zinc-300">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
        <span>
          {t.legal.signupConsentPrefix}
          <Link to="/pogoji" className="text-primary underline underline-offset-4">{t.legal.terms}</Link>
          {t.legal.signupConsentAnd}
          <Link to="/zasebnost" className="text-primary underline underline-offset-4">{t.legal.privacy}</Link>
          {t.legal.signupConsentSuffix}
        </span>
      </label>
      {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}
      <button onClick={accept} disabled={!checked || busy} className="btn-primary mt-6 w-full">
        {t.legal.gateAccept}
      </button>
      <button onClick={signOut} className="mt-4 text-xs text-zinc-400 underline underline-offset-4 hover:text-zinc-200">
        {t.settings.signOut}
      </button>
    </main>
  )
}
