import { useCallback, useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import Constants from 'expo-constants'
import { useFocusEffect, useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { changePassword, signOutEverywhere, MIN_PASSWORD_LENGTH } from '../../../src/core/auth-flows'
import { updateProfile } from '../../../src/core/db'
import { friendlyError } from '../../../src/core/errors'
import { clearUsage, dropAllSubscriptions, savePrefs } from '../../../src/core/habit'
import { maxHeartRate } from '../../../src/core/heart-rate'
import { getMemories, deleteMemory } from '../../../src/core/memory'
import { formatDuration } from '../../../src/core/periodization'
import { formatDateSl } from '../../../src/core/subscription'
import { supabase } from '../../../src/core/supabase'
import { t } from '../../../src/core/strings'
import { DeleteAccount, ExportData } from '../../components/AccountActions'
import AiConsent, { saveAiChoice } from '../../components/AiConsent'
import { UnitInput } from '../../components/Fields'
import Icon from '../../components/Icon'
import { ReminderForm } from '../../components/ReminderForm'
import Sheet from '../../components/Sheet'
import { Button, ErrorText, Input, LinkRow, LinkText, PasswordInput, Screen, StatusText, Text, Title, Toggle } from '../../components/ui'
import { SUPPORT_EMAIL } from '../../lib/config'
import { planNote } from '../../lib/neutral'
import { cancelReminders } from '../../lib/notifications'
import { colors } from '../../lib/theme'
import { setUsageOff, usageOff } from '../../lib/track'

const S = t.settings

export default function Settings() {
  const { session, profile, access, signOut, refreshProfile } = useAuth()
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [password, setPassword] = useState(false)
  const [passwordDone, setPasswordDone] = useState('')

  return (
    <Screen>
      <Title className="mt-2">{S.title}</Title>

      <Section title={S.profile} action={S.editProfile} onAction={() => setEditing(true)}>
        <View className="mt-1">
          <Row label={S.name} value={profile.name} />
          <Row label={S.email} value={session.user.email} />
          <Row label={S.age} value={profile.age} />
          <Row label={S.weight} value={profile.weight ? `${String(profile.weight).replace('.', ',')} kg` : null} />
          <Row label={S.level} value={S.levels[profile.fitness_level]} />
          <Row label={S.goal} value={goalText(profile)} />
          <Row label={S.maxHr} value={maxHeartRate(profile.age) ? `${maxHeartRate(profile.age)} bpm` : null} last />
        </View>
      </Section>

      <Section title={S.planTitle}>
        <Text className="mt-2 leading-relaxed text-zinc-300">{S.planBody}</Text>
        <Button className="mt-4" variant="ghost" title={S.createNewPlan} onPress={() => router.push('/onboarding?rebuild=1')} />
        {planNote(access) && <Text className="mt-2 text-sm leading-relaxed text-zinc-400">{planNote(access)}</Text>}
      </Section>

      <Section title={t.push.title}><ReminderForm userId={profile.id} /></Section>

      <AiSection />
      <Memories userId={profile.id} />

      <Section title={S.health.title}>
        <Text className="mt-2 leading-relaxed text-zinc-300">{S.health.body}</Text>
        <Button className="mt-4" variant="ghost" title={S.health.openEdit} onPress={() => router.push('/zdravje')} />
      </Section>

      <Section title={S.account.title}>
        <StatusText className="mt-2">{passwordDone}</StatusText>
        <View className="mt-4 gap-3">
          <Button variant="ghost" title={S.account.changePassword} onPress={() => { setPasswordDone(''); setPassword(true) }} />
          <Button variant="ghost" title={S.signOut} onPress={signOut} />
          <SignOutEverywhere />
        </View>
      </Section>

      <Section title={t.account.sectionTitle}>
        <Text className="mt-3 font-semibold text-zinc-100">{t.account.exportTitle}</Text>
        <Text className="mb-4 mt-1 leading-relaxed text-zinc-300">{t.account.exportBody}</Text>
        <ExportData />
        <UsageChoice userId={profile.id} />
        <Text className="mt-6 font-semibold text-zinc-100">{t.account.deleteTitle}</Text>
        <Text className="mb-4 mt-1 leading-relaxed text-zinc-300">{t.account.deleteBody}</Text>
        <DeleteAccount />
      </Section>

      <Section title={t.mobile.contactTitle}>
        <View className="mt-3 border-t border-surface-line">
          <LinkRow title={t.legal.privacy} onPress={() => router.push('/zasebnost')} />
          <LinkRow title={t.legal.terms} onPress={() => router.push('/pogoji')} />
          {SUPPORT_EMAIL !== '' && <LinkRow title={t.account.contact(SUPPORT_EMAIL)} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {})} />}
        </View>
        <Text className="mt-5 text-sm leading-relaxed text-zinc-400">{t.mobile.health}</Text>
      </Section>
      <Text className="mt-8 text-center text-sm text-zinc-500">{t.mobile.version(Constants.expoConfig?.version ?? '')}</Text>

      {editing && <ProfileSheet profile={profile} onClose={() => setEditing(false)} onSaved={refreshProfile} />}
      {password && <PasswordSheet email={session.user.email} onClose={() => setPassword(false)} onDone={(message) => { setPassword(false); setPasswordDone(message) }} />}
    </Screen>
  )
}

function Section({ title, action, onAction, children }) {
  return (
    <View className="mt-9 border-t border-surface-line pt-6">
      <View className="flex-row items-center justify-between gap-3">
        <Text accessibilityRole="header" className="display flex-1 text-2xl text-zinc-50">{title}</Text>
        {action && <LinkText className="-my-2" onPress={onAction} accessibilityLabel={`${title}: ${action}`}>{action}</LinkText>}
      </View>
      {children}
    </View>
  )
}

function Row({ label, value, last }) {
  return (
    <View accessible className={`flex-row justify-between gap-4 py-3 ${last ? '' : 'border-b border-surface-line'}`}>
      <Text className="text-zinc-400">{label}</Text>
      <Text className="flex-1 text-right font-medium">{value || '-'}</Text>
    </View>
  )
}

/** "Polmaraton, 19. september 2027, 1:45 h" the way a runner would say it. */
function goalText(p) {
  const km = Number(p.target_distance_km)
  const time = Number(p.target_time_min)
  return [km > 0 ? t.journey.distance(km) : S.generalGoal, time > 0 && formatDuration(time), p.event_date && formatDateSl(p.event_date)].filter(Boolean).join(', ')
}

/** Name, age and weight. Goal and training days change with a new plan. */
function ProfileSheet({ profile, onClose, onSaved }) {
  const [name, setName] = useState(profile.name || '')
  const [age, setAge] = useState(profile.age ? String(profile.age) : '')
  const [weight, setWeight] = useState(profile.weight ? String(profile.weight) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await updateProfile(profile.id, { name: name.trim() || null, age: age ? Number(age) : null, weight: weight ? Number(weight) : null })
      await onSaved()
      onClose()
    } catch (err) {
      setError(err.code === 'under_15' ? err.message : friendlyError(err))
      setBusy(false)
    }
  }
  return (
    <Sheet title={S.profile} onClose={onClose} busy={busy}>
      <View className="gap-5">
        <Input label={S.name} value={name} onChangeText={setName} maxLength={80} autoComplete="name" textContentType="name" />
        <View className="flex-row gap-3">
          <UnitInput className="flex-1" label={S.age} value={age} onChange={setAge} />
          <UnitInput className="flex-1" decimal label={`${S.weight} (${t.common.optional})`} unit="kg" value={weight} onChange={setWeight} />
        </View>
        <Text className="text-sm leading-relaxed text-zinc-400">{S.editProfileHint}</Text>
        <ErrorText>{error}</ErrorText>
        <Button title={t.common.save} onPress={save} busy={busy} />
      </View>
    </Sheet>
  )
}

/** The current password is checked with the auth server before anything is saved (core/auth-flows.js). */
function PasswordSheet({ email, onClose, onDone }) {
  const A = S.account
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    setBusy(true)
    setError('')
    const result = await changePassword(supabase, { email, current, next, confirm })
    setBusy(false)
    if (result.ok) onDone(result.message)
    else setError(result.message)
  }
  return (
    <Sheet title={A.changePassword} onClose={onClose} busy={busy}>
      <View className="gap-5">
        <PasswordInput label={A.currentPassword} value={current} onChangeText={setCurrent} autoComplete="current-password" textContentType="password" />
        <PasswordInput label={A.newPassword} value={next} onChangeText={setNext} autoComplete="new-password" textContentType="newPassword" />
        <PasswordInput label={A.confirmPassword} value={confirm} onChangeText={setConfirm} autoComplete="new-password" textContentType="newPassword" />
        <ErrorText>{error}</ErrorText>
        <Button title={A.save} onPress={save} busy={busy} disabled={!current || next.length < MIN_PASSWORD_LENGTH || !confirm} />
        <Text className="text-sm leading-relaxed text-zinc-400">{A.forgot}</Text>
      </View>
    </Sheet>
  )
}

/** Permission for the AI provider: what it says now, and how to change it. */
function AiSection() {
  const { ai } = useAuth()
  const A = t.mobile.ai
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const on = ai === 'allowed'
  const turnOff = async () => {
    setBusy(true)
    setError('')
    if (!(await saveAiChoice(false))) setError(A.failed)
    setBusy(false)
  }
  return (
    <Section title={A.settingsTitle}>
      <Text className="mt-2 leading-relaxed text-zinc-300">{on ? A.settingsOn : A.settingsOff}</Text>
      <ErrorText className="mt-2">{error}</ErrorText>
      <Button className="mt-4" variant="ghost" title={on ? A.turnOff : A.read} onPress={on ? turnOff : () => setOpen(true)} busy={busy} />
      {open && (
        <Sheet title={A.title} onClose={() => setOpen(false)}>
          <Text className="mb-5 leading-relaxed text-zinc-300">{A.intro}</Text>
          <AiConsent onDone={() => setOpen(false)} />
        </Sheet>
      )}
    </Section>
  )
}

function Memories({ userId }) {
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')
  useFocusEffect(useCallback(() => {
    let live = true
    getMemories(userId).then((r) => live && setRows(r)).catch((err) => live && setError(friendlyError(err)))
    return () => { live = false }
  }, [userId]))
  const forget = async (id) => {
    const before = rows
    setRows((r) => r.filter((x) => x.id !== id))
    try {
      await deleteMemory(id)
    } catch (err) {
      setRows(before)
      setError(friendlyError(err))
    }
  }
  return (
    <Section title={S.memoryTitle}>
      <Text className="mt-2 leading-relaxed text-zinc-300">{S.memoryBody}</Text>
      {rows.length === 0 ? <Text className="mt-3 leading-relaxed text-zinc-400">{S.memoryEmpty}</Text> : (
        <View className="mt-4 border-t border-surface-line">
          {rows.map((m) => (
            <View key={m.id} className="flex-row items-center gap-3 border-b border-surface-line py-2">
              <View className="flex-1">
                <Text className="leading-relaxed">{m.content}</Text>
                <Text className="text-sm text-zinc-400">{S.memoryCategories[m.category] || m.category}</Text>
              </View>
              <Pressable onPress={() => forget(m.id)} accessibilityRole="button" accessibilityLabel={`${S.forget}: ${m.content}`} className="-mr-3 h-12 w-12 items-center justify-center active:opacity-60">
                <Icon name="X" size={18} color={colors.zinc[400]} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
      <ErrorText className="mt-3">{error}</ErrorText>
    </Section>
  )
}

/** First-party usage counting: on by default, off with one tap, which also deletes it. */
function UsageChoice({ userId }) {
  const [off, setOff] = useState(() => usageOff(userId))
  const [error, setError] = useState('')
  const change = async (on) => {
    setError('')
    setOff(!on)
    setUsageOff(userId, !on)
    try {
      await savePrefs(userId, { usage_off: !on })
      if (!on) await clearUsage(userId)
    } catch (err) {
      setUsageOff(userId, on)
      setOff(on)
      setError(friendlyError(err))
    }
  }
  return (
    <View className="mt-6">
      <Text className="font-semibold text-zinc-100">{t.usage.title}</Text>
      <Text className="mt-1 leading-relaxed text-zinc-300">{t.usage.body}</Text>
      <Toggle label={t.usage.on} value={!off} onChange={change} />
      {off && <StatusText className="mt-2">{t.usage.offDone}</StatusText>}
      <ErrorText className="mt-2">{error}</ErrorText>
    </View>
  )
}

/** Ends every session of this account, here too (lost phone, shared computer). */
function SignOutEverywhere() {
  const { session } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true)
    setError('')
    await dropAllSubscriptions(session.user.id).catch(() => {})
    await cancelReminders()
    const result = await signOutEverywhere(supabase)
    setBusy(false)
    if (!result.ok) setError(t.account.signOutEverywhereFailed)
  }
  return (
    <>
      <Button variant="ghost" title={t.account.signOutEverywhere} onPress={run} busy={busy} />
      <ErrorText>{error}</ErrorText>
    </>
  )
}
