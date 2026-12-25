import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { getHealthProfile, saveHealthProfile, deleteHealthProfile, updateProfile } from '../../src/core/db'
import { healthConsentCurrent } from '../../src/core/legal'
import { friendlyError } from '../../src/core/errors'
import { t } from '../../src/core/strings'
import { parseDecimal } from '../lib/parse'
import { Button, Chip, ErrorText, Input, LinkText, Skeleton, StatusText, Text } from './ui'

const H = t.settings.health

/** Onboarding's safety answers, cleared together with the health profile. */
const SAFETY_COLUMNS = {
  pregnancy_status: null,
  weeks_postpartum: null,
  pain_at_rest: null,
  break_days: null,
  injury_last_12m: null,
}

const EMPTY = {
  sex: null,
  height_cm: '',
  cardiac_symptoms: null,
  known_condition: null,
  medical_clearance: null,
  caesarean: null,
  postpartum_cleared: null,
  marathons_completed: '',
  pelvic_floor_symptoms: null,
  severe_tear: null,
  height_gain_cm_3mo: '',
}

const YES_NO = [
  { value: true, label: t.onboarding.yes },
  { value: false, label: t.onboarding.no },
]

const numOrNull = (v) => (v === '' || v == null ? null : parseDecimal(v))

/**
 * "Zdravstveni profil" — optional health data (GDPR special category).
 * Nothing is asked before the runner accepts the consent line, only what the
 * plan engine reads is stored, and one button deletes all of it (including the
 * safety answers from onboarding). Empty fields make the engine choose the
 * conservative option. Same behaviour as the web component.
 */
export default function HealthProfile({ profile, onChanged }) {
  const [stored, setStored] = useState(undefined) // undefined = loading, null = none
  const [form, setForm] = useState(EMPTY)
  const [consent, setConsent] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    getHealthProfile(profile.id)
      .then((row) => {
        if (cancelled) return
        setStored(row)
        if (row) {
          // Consent given to the old text: show the new one first.
          setConsent(healthConsentCurrent(row.consent_at))
          setForm({
            ...EMPTY,
            ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, row[k] ?? EMPTY[k]])),
            height_cm: row.height_cm != null ? String(row.height_cm) : '',
            marathons_completed: row.marathons_completed != null ? String(row.marathons_completed) : '',
            height_gain_cm_3mo: row.height_gain_cm_3mo != null ? String(row.height_gain_cm_3mo) : '',
          })
        }
      })
      .catch((err) => !cancelled && setError(friendlyError(err)))
    return () => {
      cancelled = true
    }
  }, [profile.id])

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const postpartum = profile.pregnancy_status === 'postpartum'
  const teen = Number(profile.age) > 0 && Number(profile.age) < 18
  const needsClearance = form.cardiac_symptoms === true || form.known_condition === true

  const flash = (msg) => {
    setStatus(msg)
    setTimeout(() => setStatus(''), 4000)
  }

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      const fields = {
        ...form,
        height_cm: numOrNull(form.height_cm),
        marathons_completed: numOrNull(form.marathons_completed),
        medical_clearance: needsClearance ? form.medical_clearance : null,
        caesarean: postpartum ? form.caesarean : null,
        postpartum_cleared: postpartum ? form.postpartum_cleared : null,
        pelvic_floor_symptoms: postpartum ? form.pelvic_floor_symptoms : null,
        severe_tear: postpartum ? form.severe_tear : null,
        height_gain_cm_3mo: teen ? numOrNull(form.height_gain_cm_3mo) : null,
      }
      for (const k of ['height_cm', 'marathons_completed', 'height_gain_cm_3mo']) {
        if (Number.isNaN(fields[k])) fields[k] = null
      }
      const row = await saveHealthProfile(profile.id, fields, healthConsentCurrent(stored?.consent_at) ? stored.consent_at : new Date().toISOString())
      setStored(row)
      flash(H.saved)
      onChanged?.()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  const removeAll = async () => {
    setBusy(true)
    setError('')
    try {
      await deleteHealthProfile(profile.id)
      await updateProfile(profile.id, SAFETY_COLUMNS)
      setStored(null)
      setForm(EMPTY)
      setConsent(false)
      flash(H.deleted)
      onChanged?.()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  const number = (key, label, placeholder, keyboardType = 'number-pad') => (
    <Input label={label} keyboardType={keyboardType} placeholder={placeholder} value={form[key]} onChangeText={set(key)} />
  )
  const yesNo = (key, label) => <Choice label={label} value={form[key]} onChange={set(key)} options={YES_NO} />

  return (
    <View>
      <Text className="leading-relaxed text-zinc-300">{H.body}</Text>
      {stored === undefined && !error ? (
        <View className="mt-6 gap-3"><Skeleton className="h-12" /><Skeleton className="h-24" /></View>
      ) : !consent ? (
        <View className="mt-6 gap-4">
          {stored && <Text className="font-medium text-amber-200">{H.consentUpdated}</Text>}
          <Text className="rounded-xl bg-surface p-4 leading-relaxed text-zinc-300">{H.consent}</Text>
          <Button title={H.accept} onPress={() => setConsent(true)} />
        </View>
      ) : (
        <View className="mt-6 gap-7">
          <Text className="text-sm text-zinc-400">{H.optionalHint}</Text>
          <Choice label={H.sex} value={form.sex} onChange={set('sex')} options={H.sexOptions} />
          {number('height_cm', `${H.height} (cm)`, '172')}
          {yesNo('cardiac_symptoms', H.cardiac)}
          {yesNo('known_condition', H.condition)}
          {needsClearance && yesNo('medical_clearance', H.clearance)}
          {postpartum && yesNo('caesarean', H.caesarean)}
          {postpartum && yesNo('postpartum_cleared', H.postpartumCleared)}
          {postpartum && yesNo('pelvic_floor_symptoms', H.pelvicFloor)}
          {postpartum && yesNo('severe_tear', H.severeTear)}
          {teen && number('height_gain_cm_3mo', H.heightGain, '0', 'decimal-pad')}
          {number('marathons_completed', H.marathons, '0')}
          <Button title={H.save} onPress={save} busy={busy} />
        </View>
      )}
      <StatusText className="mt-4 text-primary-light">{status}</StatusText>
      <ErrorText className="mt-4">{error}</ErrorText>
      <LinkText tone="danger" icon="Trash" className="mt-6" onPress={removeAll} disabled={busy}>{H.deleteAll}</LinkText>
    </View>
  )
}

/** A question with short answers; tapping the chosen one again clears it. */
export function Choice({ label, value, onChange, options }) {
  return (
    <View>
      <Text className="font-medium leading-relaxed text-zinc-200">{label}</Text>
      <View className="mt-2 flex-row flex-wrap gap-2">
        {options.map((o) => <Chip key={String(o.value)} label={o.label} accessibilityLabel={`${label} ${o.label}`} selected={value === o.value} onPress={() => onChange(value === o.value ? null : o.value)} />)}
      </View>
    </View>
  )
}
