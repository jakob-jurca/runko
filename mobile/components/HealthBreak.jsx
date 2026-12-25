import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { reportHealthBreak, undoHealthBreak } from '../../src/core/plan'
import { doctorAdvised, BREAK_KINDS, MIN_BREAK_DAYS, MAX_BREAK_DAYS } from '../../src/core/health-break'
import { friendlyError } from '../../src/core/errors'
import { todayISO, dayMonthLongSl } from '../../src/core/dates'
import { t } from '../../src/core/strings'
import { useAuth } from '../context/AuthContext'
import { colors } from '../lib/theme'
import Icon from './Icon'
import Sheet from './Sheet'
import { Button, CheckRow, Chip, Chips, ErrorText, Label, LinkRow, LinkText, StatusText, Text } from './ui'

const H = t.healthBreak

/**
 * "Poškodba, bolezen ali dopust": the runner says what and for how long, and
 * the plan changes at once by code (core/health-break.js): rest, then a
 * gradual return. No AI call.
 */
export function HealthBreakButton({ plans, onChanged, row = false, label = H.button, initialKind = 'injury', initialDays = 3 }) {
  const [open, setOpen] = useState(false)
  if (!plans?.length) return null
  return (
    <>
      {row ? <LinkRow title={label} onPress={() => setOpen(true)} /> : <LinkText tone="plain" onPress={() => setOpen(true)}>{label}</LinkText>}
      {open && <BreakSheet plans={plans} onChanged={onChanged} initialKind={initialKind} initialDays={initialDays} onClose={() => setOpen(false)} />}
    </>
  )
}

function BreakSheet({ plans, onChanged, initialKind, initialDays, onClose }) {
  const { profile, ai } = useAuth()
  const [kind, setKind] = useState(initialKind)
  const [days, setDays] = useState(initialDays)
  const [strongPain, setStrongPain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      setResult(await reportHealthBreak(profile, plans, { kind, days, strongPain }))
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }
  // The screen behind changes once the sheet is gone, not under it.
  const close = () => {
    onClose()
    if (result) onChanged?.(result.plans, result.breakRow)
  }
  const step = (n) => setDays((d) => Math.min(MAX_BREAK_DAYS, Math.max(MIN_BREAK_DAYS, d + n)))

  return (
    <Sheet title={H.title} onClose={close} busy={busy}>
      {result ? (
        <View className="gap-4">
          <StatusText>{H.done(dayMonthLongSl(result.breakRow.rest_until), dayMonthLongSl(result.breakRow.return_until))}</StatusText>
          {doctorAdvised({ days: result.breakRow.days, strongPain: result.breakRow.strong_pain }) && <DoctorNote kind={result.breakRow.kind} />}
          {result.raceAtRisk && <Text className="leading-relaxed text-amber-200">{H.raceAtRisk}</Text>}
        </View>
      ) : (
        <View className="gap-6">
          <Text className="leading-relaxed text-zinc-300">{H.intro}</Text>
          <View>
            <Label>{H.whatLabel}</Label>
            <Chips label={H.whatLabel} value={kind} onChange={setKind} options={BREAK_KINDS.map((k) => ({ value: k, label: H.kinds[k] }))} />
          </View>
          <View>
            <Label>{H.daysLabel}</Label>
            <View className="flex-row items-center justify-between rounded-xl bg-canvas/60 p-1.5">
              <Step icon="Minus" label={H.fewer} onPress={() => step(-1)} disabled={days <= MIN_BREAK_DAYS} />
              <Text className="display text-3xl leading-[34px] text-zinc-50" accessibilityLiveRegion="polite">{days} {H.daysUnit(days)}</Text>
              <Step icon="Plus" label={H.more} onPress={() => step(1)} disabled={days >= MAX_BREAK_DAYS} />
            </View>
            <View className="mt-2 flex-row flex-wrap gap-2">
              {[3, 7, 14].map((n) => <Chip key={n} label={`${n} ${H.daysUnit(n)}`} selected={days === n} onPress={() => setDays(n)} />)}
            </View>
          </View>
          <CheckRow checked={strongPain} onChange={setStrongPain} label={H.strongPain}>{H.strongPain}</CheckRow>
          {doctorAdvised({ days, strongPain }) && <DoctorNote kind={kind} />}
          <Text className="text-sm leading-relaxed text-zinc-400">{ai === 'allowed' ? `${t.legal.injuryNotice} ${t.mobile.ask}` : t.mobile.ask}</Text>
          <ErrorText>{error}</ErrorText>
          <Button title={H.confirm} onPress={submit} busy={busy} />
        </View>
      )}
    </Sheet>
  )
}

function Step({ icon, label, onPress, disabled }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} className={`h-12 w-12 items-center justify-center rounded-full bg-surface-raised active:bg-zinc-800 ${disabled ? 'opacity-40' : ''}`}>
      <Icon name={icon} size={18} color={colors.zinc[100]} />
    </Pressable>
  )
}

/** The calm recommendation to see a doctor: more than 14 days, or strong pain. */
function DoctorNote({ kind }) {
  return (
    <View className="flex-row gap-3 rounded-xl bg-sky-500/10 p-4">
      <Icon name="Stethoscope" size={20} color="#BAE6FD" />
      <Text className="flex-1 text-[15px] leading-relaxed text-sky-100">{kind === 'injury' ? H.doctorInjury : H.doctor}</Text>
    </View>
  )
}

/** The active break on Today: where the runner is in it, and how to undo it. */
export function HealthBreakNotice({ breakRow, plans, onUndone }) {
  const { profile } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!breakRow) return null
  const resting = todayISO() <= breakRow.rest_until
  const undo = async () => {
    setBusy(true)
    setError('')
    try {
      onUndone?.(await undoHealthBreak(profile, plans, breakRow))
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }
  return (
    <View className="mt-5 flex-row gap-3 rounded-card bg-surface p-5">
      <Icon name="FirstAidKit" size={22} color={colors.rose} />
      <View className="flex-1">
        <Text accessibilityRole="header" className="font-semibold text-zinc-100">{H.activeTitle[breakRow.kind] || H.activeTitle.other}</Text>
        <Text className="mt-0.5 leading-relaxed text-zinc-300">{resting ? H.resting(dayMonthLongSl(breakRow.rest_until)) : H.returning(dayMonthLongSl(breakRow.return_until))}</Text>
        {doctorAdvised({ days: breakRow.days, strongPain: breakRow.strong_pain }) && <View className="mt-3"><DoctorNote kind={breakRow.kind} /></View>}
        <ErrorText className="mt-2">{error}</ErrorText>
        <LinkText tone="plain" className="mt-1" onPress={undo} disabled={busy}>{busy ? H.saving : H.undo}</LinkText>
      </View>
    </View>
  )
}
