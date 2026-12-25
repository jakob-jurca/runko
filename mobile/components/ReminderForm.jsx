import { useEffect, useState } from 'react'
import { AppState, View } from 'react-native'
import { t } from '../../src/core/strings'
import { KINDS, toTime } from '../lib/reminders'
import { askPermission, loadReminderSettings, openPhoneSettings, permissionGranted, remindersPossible, saveReminderSettings, syncReminders } from '../lib/notifications'
import { note } from '../lib/notes'
import { track } from '../lib/track'
import { TimeField } from './DateField'
import { Button, LinkText, StatusText, Text, Toggle } from './ui'

const R = t.push
const M = t.mobile.reminders

/** The time and the kinds, then the button that asks the phone. */
export function ReminderForm({ userId, onEnabled }) {
  const [s, setS] = useState(loadReminderSettings)
  const [blocked, setBlocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  // Switched off in the phone's settings meanwhile, or back on again.
  useEffect(() => {
    if (!s.enabled) return
    const look = async () => {
      const ok = await permissionGranted()
      setBlocked(!ok)
      if (ok) syncReminders(userId)
    }
    look()
    const sub = AppState.addEventListener('change', (state) => state === 'active' && look())
    return () => sub.remove()
  }, [s.enabled, userId])

  if (!remindersPossible()) return <Text className="mt-3 leading-relaxed text-zinc-300">{M.unavailable}</Text>

  const apply = (next) => {
    setS(next)
    saveReminderSettings(next)
    return syncReminders(userId)
  }
  const change = (patch) => {
    setMessage('')
    apply({ ...s, ...patch })
  }
  const enable = async () => {
    setBusy(true)
    const answer = await askPermission()
    if (answer === 'granted') {
      setBlocked(false)
      await apply({ ...s, enabled: true })
      setMessage(M.isOn(toTime(s.minute_of_day)))
      track(userId, 'push_on')
      onEnabled?.()
    } else if (answer === 'denied') setBlocked(true)
    else setMessage(M.unavailable)
    setBusy(false)
  }
  const disable = async () => {
    setBusy(true)
    await apply({ ...s, enabled: false })
    setBlocked(false)
    setMessage(R.isOff)
    setBusy(false)
  }

  return (
    <View className="mt-4">
      <TimeField label={R.time} value={s.minute_of_day} onChange={(minute_of_day) => change({ minute_of_day })} />
      <View className="mt-2">
        {KINDS.map((k) => <Toggle key={k} label={R[k]} hint={R[`${k}_hint`]} value={s[k]} onChange={(v) => change({ [k]: v })} />)}
      </View>
      {blocked && (
        <View className="mt-3">
          <Text className="leading-relaxed text-amber-100">{M.denied}</Text>
          <LinkText onPress={openPhoneSettings}>{M.openSettings}</LinkText>
        </View>
      )}
      <StatusText className="mt-3">{message}</StatusText>
      <Button
        className="mt-4"
        variant="ghost"
        icon="BellSimple"
        title={s.enabled ? R.disable : R.enable}
        onPress={s.enabled ? disable : enable}
        busy={busy}
        disabled={!s.enabled && !KINDS.some((k) => s[k])}
      />
    </View>
  )
}

/** Offered after a run, when the runner has just seen what it is for. Twice "not now" and never again. */
export function ReminderAsk({ userId }) {
  const key = `runko_ask_push_${userId}`
  const [open, setOpen] = useState(false)
  const [gone, setGone] = useState(() => Number(note.get(key)) >= 2 || loadReminderSettings().enabled || !remindersPossible())
  if (gone) return null
  const later = () => {
    note.set(key, (Number(note.get(key)) || 0) + 1)
    setGone(true)
  }
  return (
    <View className="mt-8 rounded-card bg-surface p-5">
      <Text accessibilityRole="header" className="font-semibold text-zinc-100">{R.askTitle}</Text>
      {open ? <ReminderForm userId={userId} /> : (
        <>
          <Text className="mt-1 leading-relaxed text-zinc-300">{R.askBody}</Text>
          <View className="mt-3 flex-row items-center gap-3">
            <Button variant="ghost" className="flex-1" title={R.askYes} onPress={() => setOpen(true)} />
            <LinkText tone="plain" onPress={later}>{R.askNo}</LinkText>
          </View>
        </>
      )}
    </View>
  )
}
