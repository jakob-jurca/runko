import { useState } from 'react'
import { View } from 'react-native'
import { deleteMyAccount, exportFileName, exportMyData } from '../../src/core/account'
import { friendlyError } from '../../src/core/errors'
import { t } from '../../src/core/strings'
import { useAuth } from '../context/AuthContext'
import { shareJson } from '../lib/files'
import { deleteAccountHere } from '../lib/leave'
import { neutral } from '../lib/neutral'
import Sheet from './Sheet'
import { Button, ErrorText, PasswordInput, Text } from './ui'

/** Every row the runner owns, as one JSON file in the phone's share sheet. */
export function ExportData() {
  const { session } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true)
    setError('')
    try {
      const data = await exportMyData(session.user)
      await shareJson(exportFileName(), data).catch((err) => {
        console.warn('[export] sharing failed:', err?.message)
        throw new Error(t.mobile.exportFailed)
      })
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <View className="gap-3">
      <Button variant="ghost" icon="ShareNetwork" title={busy ? t.account.exporting : t.account.exportButton} onPress={run} busy={busy} />
      <ErrorText>{error}</ErrorText>
    </View>
  )
}

/**
 * Deletes the account at once and for good (delete-account Edge Function),
 * then clears this phone. The password is asked for once a profile exists;
 * an account stopped at the age question has none.
 */
export function DeleteAccount({ needsPassword = true }) {
  const { signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    const result = await deleteAccountHere({ password, deleteOnServer: deleteMyAccount, clearPhone: signOut })
    if (result.ok) return // signed out: the guards show the login screen
    setBusy(false)
    setError(result.code === 'subscription_active' ? t.mobile.deleteBlocked : neutral(result.message, t.errors.generic))
  }
  const close = () => {
    setOpen(false)
    setPassword('')
    setError('')
  }

  return (
    <>
      <Button variant="danger" icon="Trash" title={t.account.deleteButton} onPress={() => setOpen(true)} />
      {open && (
        <Sheet title={t.account.deleteConfirmTitle} onClose={close} busy={busy}>
          <View className="gap-5">
            <Text className="leading-relaxed text-zinc-300">{t.account.deleteBody}</Text>
            {needsPassword && <PasswordInput label={t.settings.account.currentPassword} value={password} onChangeText={setPassword} autoComplete="current-password" textContentType="password" />}
            <ErrorText>{error}</ErrorText>
            <Button variant="danger" title={busy ? t.account.deleting : t.account.deleteConfirmButton} onPress={submit} busy={busy} disabled={needsPassword && !password} />
          </View>
        </Sheet>
      )}
    </>
  )
}
