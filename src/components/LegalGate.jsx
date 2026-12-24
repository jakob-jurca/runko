import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../core/supabase'
import { legalAcceptance } from '../core/legal'
import { useAuth } from '../context/AuthContext'
import AuthShell from './AuthShell'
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
    <AuthShell title={t.legal.gateTitle} subtitle={t.legal.gateBody}>
      <label className="flex items-start gap-3 text-sm leading-relaxed text-zinc-300">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
        <span>
          {t.legal.signupConsentPrefix}
          <Link to="/pogoji" className="text-primary-light underline underline-offset-4">{t.legal.termsAccepted}</Link>
          {t.legal.signupConsentAnd}
          <Link to="/zasebnost" className="text-primary-light underline underline-offset-4">{t.legal.privacyAccepted}</Link>
          {t.legal.signupConsentSuffix}
        </span>
      </label>
      {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}
      <button onClick={accept} disabled={!checked || busy} className="btn-primary mt-6 w-full">
        {t.legal.gateAccept}
      </button>
      <button onClick={signOut} className="mt-4 min-h-[44px] text-sm text-zinc-300 underline underline-offset-4 hover:text-zinc-200">
        {t.settings.signOut}
      </button>
    </AuthShell>
  )
}
