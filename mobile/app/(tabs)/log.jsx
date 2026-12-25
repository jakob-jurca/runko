import { useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { addWorkout, getPlans, getWorkouts, currentWeekNumber, todayISO } from '../../../src/core/db'
import { coachReaction } from '../../../src/core/ai'
import { maybeAdaptPlan, applyTestResult } from '../../../src/core/plan'
import { climb } from '../../../src/core/climb'
import { getClimbInput } from '../../../src/core/habit'
import { validateLogDate, DEFAULT_EFFORT } from '../../../src/core/logging'
import { friendlyError } from '../../../src/core/errors'
import { t } from '../../../src/core/strings'
import DateField from '../../components/DateField'
import { EffortScale, UnitInput } from '../../components/Fields'
import { MomentBody } from '../../components/Moment'
import { ReminderAsk } from '../../components/ReminderForm'
import ReportAnswer from '../../components/ReportAnswer'
import { Button, ErrorText, Input, Label, LinkText, Notice, Screen, Text, Title } from '../../components/ui'
import { parseDecimal, parseWhole } from '../../lib/parse'

/**
 * Vpiši: a tab stays alive, so the form is keyed. Every opening from a session
 * brings its own `from`; a finished one is thrown away when the runner leaves.
 */
export default function LogTab() {
  const params = useLocalSearchParams()
  const [form, setForm] = useState({ id: 'start', params })
  const finished = useRef(false)
  useEffect(() => {
    if (params.from && params.from !== form.id) {
      finished.current = false
      setForm({ id: params.from, params })
    }
  }, [params, form.id])
  useFocusEffect(useCallback(() => () => {
    if (!finished.current) return
    finished.current = false
    // The id stays the last `from`, so the old params do not come back.
    setForm((f) => ({ id: f.id, params: {}, round: (f.round ?? 0) + 1 }))
  }, []))
  return <Log key={`${form.id}-${form.round ?? 0}`} params={form.params} onFinished={() => { finished.current = true }} />
}

function Log({ params, onFinished }) {
  const { profile, ai } = useAuth()
  const router = useRouter()
  const isTrial = params.type === 'time_trial'
  const [distance, setDistance] = useState(params.distance || '')
  const [duration, setDuration] = useState(params.duration || '')
  const [seconds, setSeconds] = useState('')
  const [effort, setEffort] = useState(Number(params.effort) || DEFAULT_EFFORT)
  const [date, setDate] = useState(params.date || todayISO())
  const [notes, setNotes] = useState(isTrial ? params.title || '' : '')
  const [missed, setMissed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)
  const [moment, setMoment] = useState(null)
  // A run already logged on this date: shown, and a second save needs a confirm.
  const [duplicate, setDuplicate] = useState(null)

  const submit = async () => {
    if (busy) return
    const check = validateLogDate(date)
    if (!check.ok) return setError(check.reason === 'future' ? t.log.futureDate : t.log.invalidDate)
    const km = parseDecimal(distance)
    const min = parseDecimal(duration)
    const sec = parseWhole(seconds)
    if (!missed && !(km > 0 && km <= 500 && min > 0 && min <= 6000 && sec >= 0 && sec < 60)) return setError(t.log.invalidNumbers)
    setBusy(true)
    setError('')
    try {
      if (!missed && !duplicate) {
        const sameDay = (await getWorkouts(profile.id, { since: date, limit: 20 })).find((w) => w.date === date && Number(w.distance) > 0)
        if (sameDay) {
          setDuplicate(sameDay)
          return setBusy(false)
        }
      }
      const workout = await addWorkout({
        user_id: profile.id,
        date,
        distance: missed ? 0 : km,
        duration: missed ? 0 : isTrial ? Math.round((min + sec / 60) * 100) / 100 : min,
        effort: missed ? 1 : effort,
        notes: missed ? `Izpuščen trening${params.day ? ` (${params.day})` : ''}. ${notes}`.trim() : notes,
        source: 'manual',
      })
      // Saved: confirm now. What follows can fail without inviting a second save.
      setDone({ pending: true })
      onFinished()
      if (!missed) {
        getClimbInput(profile.id)
          .then((input) => {
            const others = input.workouts.filter((w) => w.id !== workout.id)
            setMoment({ before: climb({ ...input, workouts: others }), after: climb({ ...input, workouts: [workout, ...others] }), run: workout })
          })
          .catch(() => {})
      }
      followUp(workout)
    } catch (err) {
      setError(friendlyError(err))
    }
    setBusy(false)
  }

  /** After the save: the coach's reaction (where AI is allowed) and any change to the plan. */
  const followUp = async (workout) => {
    const result = { reaction: missed ? t.log.fallbackMissed : t.log.fallbackReaction, adapted: false, repaced: null, fromCoach: false, pending: false }
    try {
      const [plans, recent] = await Promise.all([getPlans(profile.id), getWorkouts(profile.id, { limit: 8 })])
      const plan = plans.find((p) => p.week_number === currentWeekNumber(plans)) ?? null
      const test = isTrial && !missed
      const [reaction, change] = await Promise.allSettled([
        ai === 'allowed'
          ? coachReaction(profile, plan, { distance: workout.distance, duration: workout.duration, effort: workout.effort, notes })
          : Promise.reject(new Error('ai off')),
        // A test is meant to be hard: it moves the paces, not the week.
        test ? applyTestResult(profile, plans, workout) : maybeAdaptPlan(profile, plans, workout, recent),
      ])
      if (reaction.status === 'fulfilled') Object.assign(result, { reaction: reaction.value.trim(), fromCoach: true })
      if (change.status === 'fulfilled') {
        if (test) result.repaced = change.value
        else result.adapted = Boolean(change.value)
      }
    } catch {
      /* the run is saved; the built-in line stands */
    }
    setDone(result)
  }

  if (done) {
    const quiet = moment && !done.pending && !done.fromCoach && !done.adapted && !done.repaced
    return (
      <Screen contentClassName="flex-grow pt-8">
        {moment ? <MomentBody {...moment} userId={profile.id} knownKm={profile.longest_run_km} /> : (
          <>
            <Title>{missed ? t.log.missedDone : t.log.doneTitle}</Title>
            {!missed && (
              <View className="mt-4 flex-row gap-5">
                <Text className="display text-3xl text-primary-light">{String(distance).replace('.', ',')} km</Text>
                <Text className="display text-3xl text-primary-light">{duration}{isTrial && seconds ? `:${String(seconds).padStart(2, '0')}` : ''} min</Text>
              </View>
            )}
          </>
        )}
        {!quiet && (
          <View className="mt-8 border-t border-surface-line pt-5" accessibilityLiveRegion="polite">
            {done.fromCoach && <Text className="font-semibold text-zinc-100">{t.chat.title}</Text>}
            {done.pending
              ? <Text className="leading-relaxed text-zinc-400">{ai === 'allowed' ? t.common.thinking : t.log.saving}</Text>
              : (!moment || done.fromCoach) && <Text className="mt-1 leading-relaxed text-zinc-200">{done.reaction}</Text>}
            {done.adapted && <Text className="mt-3 leading-relaxed text-zinc-200">{t.log.adapted}</Text>}
            {done.repaced && <Text className="mt-3 leading-relaxed text-zinc-200">{done.repaced.faster ? t.log.repacedFaster : t.log.repacedSlower}</Text>}
            {done.fromCoach && <ReportAnswer place="run" text={done.reaction} onHide={() => setDone((d) => ({ ...d, fromCoach: false, reaction: t.log.fallbackReaction }))} />}
          </View>
        )}
        {moment && <ReminderAsk userId={profile.id} />}
        <Button className="mt-8" title={t.log.backToDashboard} onPress={() => router.navigate('/')} />
      </Screen>
    )
  }

  const change = (set) => (v) => {
    set(v)
    setError('')
  }
  return (
    <Screen>
      <Title className="mt-2">{missed ? t.log.missedTitle : t.log.title}</Title>
      {params.day && <Text className="mt-3 text-zinc-300">{t.log.fromPlan}: {params.title || params.day}</Text>}
      <View className="mt-7 gap-7">
        {!missed && (
          <>
            <View className="flex-row gap-3">
              <UnitInput big decimal className="flex-1" label={t.log.distanceLabel} unit="km" placeholder="5" value={distance} onChange={change(setDistance)} />
              <UnitInput big decimal={!isTrial} className="flex-1" label={t.log.durationLabel} unit="min" placeholder={isTrial ? '25' : '30'} value={duration} onChange={change(setDuration)} />
            </View>
            {isTrial && (
              <View>
                <UnitInput big label={t.goals.logSeconds} unit="s" placeholder="30" value={seconds} onChange={change(setSeconds)} />
                <Text className="mt-1.5 text-sm text-zinc-400">{t.goals.logTrialHint}</Text>
              </View>
            )}
          </>
        )}
        <DateField label={t.log.date} value={date} max={todayISO()} onChange={(d) => { setDate(d); setDuplicate(null); setError('') }} />
        {!missed && <View><Label>{t.log.effort}</Label><EffortScale value={effort} onChange={setEffort} /></View>}
        <Input label={t.log.notes} placeholder={t.log.notesPlaceholder} value={notes} onChangeText={setNotes} multiline maxLength={2000} textAlignVertical="top" numberOfLines={3} />
        {error ? <ErrorText>{error}</ErrorText> : null}
        {duplicate && <Notice tone="amber" title={t.log.duplicateTitle}>{t.log.duplicateBody(duplicate.distance)}</Notice>}
        <Button title={missed ? t.log.missedSave : duplicate ? t.log.duplicateConfirm : t.log.submit} onPress={submit} busy={busy} />
      </View>
      <LinkText tone="plain" className="mt-2 self-center" onPress={() => { setMissed((m) => !m); setError(''); setDuplicate(null) }}>{missed ? t.log.didRun : t.log.missed}</LinkText>
    </Screen>
  )
}
