import { useState } from 'react'
import { View } from 'react-native'
import { supabase } from '../../src/core/supabase'
import { legalAcceptance } from '../../src/core/legal'
import { t } from '../../src/core/strings'
import { useAuth } from '../context/AuthContext'
import { DeleteAccount, ExportData } from '../components/AccountActions'
import AiConsent from '../components/AiConsent'
import AuthShell from '../components/AuthShell'
import LegalConsent from '../components/LegalConsent'
import { Button, ErrorText, FullScreenSpinner, LinkText, StatusText, Text } from '../components/ui'

/** What stands between a signed-in runner and the app (lib/gate.js decides which). */
export default function Gate() {
  const { gate } = useAuth()
  if (gate === 'legal') return <LegalGate />
  if (gate === 'error') return <LoadFailed />
  if (gate === 'ended') return <AccessEnded />
  if (gate === 'ai') return <AuthShell compact title={t.mobile.ai.title} subtitle={t.mobile.ai.intro}><AiConsent /><SignOut /></AuthShell>
  return <FullScreenSpinner />
}

function SignOut({ button = false }) {
  const { signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    await signOut()
  }
  return button
    ? <Button variant="ghost" title={t.settings.signOut} onPress={go} busy={busy} />
    : <LinkText tone="plain" className="mt-4 self-center" onPress={go} disabled={busy}>{t.settings.signOut}</LinkText>
}

/** The current terms and privacy policy, not yet accepted. */
function LegalGate() {
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const accept = async () => {
    setBusy(true)
    setError('')
    const { error: err } = await supabase.auth.updateUser({ data: legalAcceptance() })
    setBusy(false)
    if (err) setError(t.legal.gateFailed)
  }
  return (
    <AuthShell title={t.legal.gateTitle} subtitle={t.legal.gateBody}>
      <View className="gap-5">
        <LegalConsent checked={checked} onChange={setChecked} />
        <ErrorText>{error}</ErrorText>
        <Button title={t.legal.gateAccept} onPress={accept} busy={busy} disabled={!checked} />
      </View>
      <SignOut />
    </AuthShell>
  )
}

/** Not the same as "no profile": say what happened and offer another try. */
function LoadFailed() {
  const { retry } = useAuth()
  return (
    <AuthShell title={t.errors.network.split('.')[0]} subtitle={t.auth.profileLoadFailed}>
      <Button title={t.auth.retry} onPress={retry} />
      <SignOut />
    </AuthShell>
  )
}

/**
 * Access has ended. Neutral by the owner's decision and the store rules: no
 * price, no offer, no hint where access comes from. The runner's data stays
 * theirs: export and deletion work here.
 */
function AccessEnded() {
  const { refreshAccess } = useAuth()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const check = async () => {
    setBusy(true)
    setNote('')
    await refreshAccess().catch(() => setNote(t.mobile.offlineAccess))
    setBusy(false)
  }
  return (
    <AuthShell title={t.mobile.ended.title} subtitle={t.mobile.ended.body}>
      <View className="gap-3">
        <Button title={t.mobile.ended.check} onPress={check} busy={busy} />
        <StatusText>{note}</StatusText>
        <Text className="mt-4 leading-relaxed text-zinc-300">{t.mobile.ended.data}</Text>
        <ExportData />
        <SignOut button />
        <DeleteAccount />
      </View>
    </AuthShell>
  )
}
