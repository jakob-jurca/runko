import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { exportMyData, exportFileName, deleteMyAccount } from '../core/account'
import { supabase } from '../core/supabase'
import { friendlyError } from '../core/errors'
import { t } from '../core/strings'

/** Save an object as a .json file in the browser. */
function downloadJson(data, name) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** "Izvozi podatke": every row the runner owns, as one JSON download. */
export function ExportData({ className = '' }) {
  const { session } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true)
    setError('')
    try {
      downloadJson(await exportMyData(session.user), exportFileName())
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={className}>
      <button onClick={run} disabled={busy} className="btn-ghost w-full text-sm">
        {busy ? t.account.exporting : t.account.exportButton}
      </button>
      {error && <p className="mt-2 text-sm text-rose-300" role="alert">{error}</p>}
    </div>
  )
}

/**
 * "Izbriši račun": immediate and final (delete-account Edge Function).
 * `needsPassword` is false only where no profile exists yet (under-15 stop).
 */
export function DeleteAccount({ needsPassword = true, className = '' }) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await deleteMyAccount(password)
      // The user no longer exists: drop the local session and leave.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
      localStorage.clear()
      window.location.assign('/')
    } catch (err) {
      setError(err.message || friendlyError(err))
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <div className={className}>
        <button onClick={() => setOpen(true)} className="btn-ghost w-full text-sm !text-rose-300 hover:!bg-rose-500/10">
          {t.account.deleteButton}
        </button>
      </div>
    )
  }
  return (
    <form onSubmit={submit} className={`rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 ${className}`}>
      <p className="font-semibold text-rose-200">{t.account.deleteConfirmTitle}</p>
      <p className="mt-1 text-sm leading-relaxed text-zinc-300">{t.account.deleteBody}</p>
      {needsPassword && (
        <div className="mt-4">
          <label className="label" htmlFor="delete-password">{t.settings.account.currentPassword}</label>
          <input
            id="delete-password"
            type="password"
            required
            autoComplete="current-password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      )}
      {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary mt-4 w-full !bg-rose-600 text-sm hover:!bg-rose-500">
        {busy ? t.account.deleting : t.account.deleteConfirmButton}
      </button>
      <button
        type="button"
        onClick={() => { setOpen(false); setError(''); setPassword('') }}
        className="mt-3 w-full text-center text-xs text-zinc-400 underline underline-offset-4 hover:text-zinc-200"
      >
        {t.common.cancel}
      </button>
    </form>
  )
}
