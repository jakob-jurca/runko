import { useState } from 'react'
import { View } from 'react-native'
import { supabase } from '../../src/core/supabase'
import { setNewPassword, requestPasswordReset, confirmEmailLink, MIN_PASSWORD_LENGTH } from '../../src/core/auth-flows'
import { t } from '../../src/core/strings'
import { useAuth, resetRedirectUrl } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import { Button, ErrorText, Input, LinkText, PasswordInput, StatusText, Text } from '../components/ui'

/**
 * Where an emailed link opens the app. Three faces: confirm a link that is
 * spent only on a tap, set the new password, or explain a link that did not
 * work and send a fresh one. Open only while there is such a link or a
 * recovery session (lib/gate.js), never for an ordinary session.
 */
export default function ResetPassword() {
  const { session, recovery, link, clearRecovery, dropLink, failLink, signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  const run = async (work) => {
    if (busy) return
    setError('')
    setInfo('')
    setBusy(true)
    try {
      await work()
    } finally {
      setBusy(false)
    }
  }
  const save = () => run(async () => {
    const result = await setNewPassword(supabase, { password, confirm, email: session?.user?.email })
    if (!result.ok) return setError(result.message)
    setDone(true)
    setTimeout(clearRecovery, 900) // long enough to read that it worked
  })
  const spend = () => run(async () => {
    const result = await confirmEmailLink(supabase, { tokenHash: link.tokenHash, type: link.tokenType })
    if (!result.ok) failLink()
    else if (link.tokenType !== 'recovery') dropLink()
    // For a recovery the SDK fires PASSWORD_RECOVERY and the form appears.
  })
  const again = () => run(async () => {
    const result = await requestPasswordReset(supabase, { email, redirectTo: resetRedirectUrl() })
    if (result.ok) setInfo(t.reset.newSent)
    else setError(result.message)
  })

  if (done) return <AuthShell title={t.reset.doneTitle} subtitle={t.reset.doneBody} />

  if (link?.kind === 'confirm') {
    return (
      <AuthShell title={t.reset.confirmTitle} subtitle={t.reset.confirmBody}>
        <Button title={t.reset.confirmButton} onPress={spend} busy={busy} />
        <LinkText tone="plain" className="mt-3 self-center" onPress={dropLink}>{t.reset.backToLogin}</LinkText>
      </AuthShell>
    )
  }

  if (recovery && session && !link) {
    return (
      <AuthShell title={t.reset.title} subtitle={t.reset.subtitle}>
        <View className="gap-5">
          {session.user?.email && <Text className="text-zinc-300">{session.user.email}</Text>}
          <PasswordInput label={t.reset.newPassword} value={password} onChangeText={setPassword} autoComplete="new-password" textContentType="newPassword" placeholder={t.reset.tooShort(MIN_PASSWORD_LENGTH)} />
          <PasswordInput label={t.reset.confirmPassword} value={confirm} onChangeText={setConfirm} autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={save} />
          <ErrorText>{error}</ErrorText>
          <Button title={t.reset.submit} onPress={save} busy={busy} disabled={!password || !confirm} />
          <LinkText tone="plain" className="self-center" disabled={busy} onPress={signOut}>{t.reset.cancel}</LinkText>
        </View>
      </AuthShell>
    )
  }

  return (
    <AuthShell title={t.reset.expiredTitle} subtitle={t.reset.expiredBody}>
      <View className="gap-5">
        <Input label={t.auth.email} value={email} onChangeText={setEmail} placeholder={t.auth.emailPlaceholder} keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} returnKeyType="send" onSubmitEditing={again} />
        <ErrorText>{error}</ErrorText>
        <StatusText>{info}</StatusText>
        <Button title={t.reset.requestNew} onPress={again} busy={busy} disabled={!email.trim()} />
        <LinkText tone="plain" className="self-center" onPress={clearRecovery}>{session ? t.log.backToDashboard : t.reset.backToLogin}</LinkText>
      </View>
    </AuthShell>
  )
}
