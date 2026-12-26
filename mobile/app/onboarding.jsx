import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, BackHandler, KeyboardAvoidingView, Pressable, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DRAFT_KEY, useAuth } from '../context/AuthContext'
import { saveProfile, addWorkout, getWorkouts, addDaysISO, todayISO, startOfWeekISO } from '../../src/core/db'
import { isUnderAge } from '../../src/core/legal'
import { BLOCK_WEEKS, goalsOffered } from '../../src/core/planning/goals'
import { OVERRIDE_GOAL } from '../../src/core/planning/feasibility'
import { recentVolume } from '../../src/core/goal-progress'
import { createInitialPlan, previewPlan, ClarificationNeededError, PlanBlockedError, PlanLimitError } from '../../src/core/plan'
import { formatDateSl } from '../../src/core/subscription'
import { parseDuration, targetTimeFromParts, targetTimeToParts, targetTimeHasSeconds, targetPaceCheck } from '../../src/core/periodization'
import { friendlyError } from '../../src/core/errors'
import { t } from '../../src/core/strings'
import { DeleteAccount } from '../components/AccountActions'
import DateField from '../components/DateField'
import { EffortScale, UnitInput } from '../components/Fields'
import { Choice } from '../components/HealthProfile'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import { Button, Card, CheckRow, Chip, Chips, ErrorText, FullScreenSpinner, Input, Label, LinkText, Notice, Option, Screen, Text, Title } from '../components/ui'
import { neutral, planNote } from '../lib/neutral'
import { note } from '../lib/notes'
import { readSeed } from '../lib/onboarding-seed'
import { colors } from '../lib/theme'
import { track } from '../lib/track'

const O = t.onboarding
const DISTANCES = [[5, '5 km'], [10, '10 km'], [21.1, 'Polmaraton'], [42.2, 'Maraton']]
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const YES_NO = [{ value: true, label: O.yes }, { value: false, label: O.no }]

const emptyRun = (daysAgo = 0) => ({ date: addDaysISO(todayISO(), -daysAgo), distance: '', duration: '', effort: 3, hr: '' })
const runValid = (r) => Number(r.distance) > 0 && Number(r.duration) > 0
const num = (v) => (v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : null)

function readDraft() {
  try {
    return JSON.parse(note.get(DRAFT_KEY)) || {}
  } catch {
    return {}
  }
}
/** The draft's answer, then what the profile already knows, then a blank. */
function prefill(draft, stored, fallback = '') {
  if (draft !== undefined && draft !== null && draft !== '') return draft
  return stored ?? fallback
}

/** Everything the runner answers, in the draft's own keys (the same as the web's). */
function startForm(saved, prof, seed) {
  return {
    path: seed ? 'quick' : saved.path || '',
    // A draft saved before this question existed was a race plan.
    aim: seed ? (seed.next === 'race' ? 'race' : 'goal') : saved.aim || (saved.step && saved.step !== 'aim' ? 'race' : ''),
    goalMain: seed ? seed.main : saved.goalMain || '',
    goalSecondary: seed ? seed.secondary : saved.goalSecondary || '',
    blockWeeks: seed?.weeks || saved.blockWeeks || 8,
    blockLevel: seed?.next === 'repeat' ? seed.level : saved.blockLevel || 1,
    name: prefill(saved.name, prof.name),
    age: prefill(saved.age, prof.age),
    weight: prefill(saved.weight, prof.weight),
    level: prefill(saved.level, prof.fitness_level),
    eventDate: prefill(saved.eventDate, prof.event_date),
    targetDistance: prefill(saved.targetDistance, prof.target_distance_km),
    hasDate: saved.hasDate ?? Boolean(prof.event_date),
    targetTimeParts: saved.targetTimeParts ?? targetTimeToParts(saved.targetTime ? parseDuration(saved.targetTime) : prof.target_time_min),
    experienceMonths: prefill(saved.experienceMonths, prof.experience_months),
    weeklyVolume: prefill(saved.weeklyVolume, prof.weekly_volume_km),
    longestRun: prefill(saved.longestRun, prof.longest_run_km),
    daysPerWeek: prefill(saved.daysPerWeek, prof.days_per_week, '4'),
    availableDays: saved.availableDays ?? (Array.isArray(prof.available_days) ? prof.available_days : []),
    hasRun: saved.hasRun ?? null,
    runs: saved.runs || [emptyRun(2)],
    testRun: saved.testRun || { ...emptyRun(0), distance: '3' },
    notes: prefill(saved.notes, prof.coach_notes),
    // Safety questions (core/planning/gate.js): null until answered.
    pregnancyStatus: prefill(saved.pregnancyStatus, prof.pregnancy_status),
    weeksPostpartum: prefill(saved.weeksPostpartum, prof.weeks_postpartum),
    painAtRest: saved.painAtRest ?? prof.pain_at_rest ?? null,
    injury12m: saved.injury12m ?? prof.injury_last_12m ?? null,
    breakBand: saved.breakBand ?? (prof.break_days === null || prof.break_days === undefined ? '' : String(prof.break_days)),
    answers: saved.answers || {},
  }
}

/**
 * The questions before a plan, as on the web (pages/Onboarding.jsx): a short
 * and a thorough path, then the planning rules run here without AI and either
 * ask up to three things, show the verdict on an unsafe goal, or build.
 * Leaving keeps the draft; it is dropped only once a plan exists.
 * The same screen builds a new plan later (?rebuild=1).
 */
export default function Onboarding() {
  const { session, profile, access, gate, refreshProfile, refreshAccess, signOut } = useAuth()
  const router = useRouter()
  const params = useLocalSearchParams()
  const saved = useRef(readDraft()).current
  const prof = useRef(profile).current || {}
  const rebuilding = Boolean(prof.id)
  const seed = useRef(readSeed(params)).current
  const userId = session?.user?.id

  const [step, setStep] = useState(seed ? { repeat: 'experience', switch: 'goals', race: 'goal' }[seed.next] : (saved.step === 'body' ? 'name' : saved.step) || 'aim')
  const [f, setF] = useState(() => startForm(saved, prof, seed))
  const set = (key) => (value) => setF((x) => ({ ...x, [key]: value }))
  const [working, setWorking] = useState('') // the message while something is being made
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  // Under 15 (core/legal.js): stop at the age question, store nothing.
  const [underAge, setUnderAge] = useState(false)
  const [leaveTo, setLeaveTo] = useState(null)
  // Runs of the questionnaire already stored: a second try must not store them twice.
  const storedRuns = useRef(new Set())
  const scroll = useRef(null)

  // The guards open the app a moment after the profile is saved; go only then.
  useEffect(() => {
    if (leaveTo && gate === 'app') router.replace(leaveTo)
  }, [leaveTo, gate, router])

  // The draft: a little after the last change, and at once when the app is left.
  const pending = useRef(null)
  const flush = useCallback(() => {
    if (pending.current) note.set(DRAFT_KEY, pending.current)
    pending.current = null
  }, [])
  const finished = underAge || leaveTo !== null
  useEffect(() => {
    if (finished) return
    pending.current = JSON.stringify({ ...f, step })
    const timer = setTimeout(flush, 400)
    return () => clearTimeout(timer)
  }, [f, step, finished, flush])
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && flush())
    return () => {
      flush()
      sub.remove()
    }
  }, [flush])
  const dropDraft = () => {
    pending.current = null
    note.drop(DRAFT_KEY)
  }

  // A repeat starts from what was actually run in the last block.
  useEffect(() => {
    if (seed?.next !== 'repeat' || !prof.id) return
    getWorkouts(prof.id, { limit: 60 })
      .then((rows) => {
        const { weeklyKm, longestKm } = recentVolume(rows)
        if (weeklyKm !== null) setF((x) => ({ ...x, weeklyVolume: String(weeklyKm), longestRun: String(longestKm) }))
      })
      .catch(() => {})
  }, [seed, prof.id])

  const order = useMemo(() => {
    const s = ['aim', 'path', 'name', 'level', ...(f.aim === 'goal' ? ['goals', 'block'] : ['goal']), 'experience', 'safety', 'days']
    if (f.path === 'thorough') {
      s.push('runbefore')
      if (f.hasRun === true) s.push('runs')
      if (f.hasRun === false) s.push('gorun')
    }
    s.push('notes')
    if (step === 'clarify' || step === 'blocked') s.push(step)
    return s
  }, [f.aim, f.path, f.hasRun, step])
  const index = Math.max(0, order.indexOf(step))
  const go = (dir) => {
    setError('')
    setStep(order[Math.min(order.length - 1, Math.max(0, index + dir))])
  }
  const to = (name) => {
    setError('')
    setStep(name)
  }
  useEffect(() => {
    scroll.current?.scrollTo?.({ y: 0, animated: false })
    // Where new runners stop (the step's name, never an answer).
    if (!rebuilding) track(userId, `onb_${step}`)
  }, [step, rebuilding, userId])

  // Android back goes one question back before it leaves the screen.
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (working) return true
      if (index === 0 || underAge) return false
      setError('')
      setStep(order[index - 1])
      return true
    })
    return () => sub.remove()
  }, [index, order, working, underAge]))

  // --- what the answers mean ---------------------------------------------
  const km = num(f.targetDistance)
  const distanceValid = km > 0 && km <= 200
  // Seconds only count where the field is shown (under 10 km).
  const showSeconds = targetTimeHasSeconds(f.targetDistance)
  const targetTimeMin = targetTimeFromParts({ ...f.targetTimeParts, seconds: showSeconds ? f.targetTimeParts.seconds : '' })
  const pace = distanceValid ? targetPaceCheck(targetTimeMin, km) : null
  const offered = goalsOffered(num(f.age))
  const goalChosen = offered.includes(f.goalMain)
  const isGoal = f.aim === 'goal'
  const goalPlan = isGoal && goalChosen ? { main: f.goalMain, secondary: f.goalSecondary || null, blockWeeks: f.blockWeeks, level: f.blockLevel } : null
  const shared = {
    age: num(f.age),
    weight: num(f.weight),
    goal: !isGoal && f.hasDate && f.eventDate ? 'event' : 'general',
    target_distance_km: !isGoal && distanceValid ? km : null,
    target_time_min: isGoal ? null : targetTimeMin,
    event_date: !isGoal && f.hasDate ? f.eventDate || null : null,
    experience_months: num(f.experienceMonths),
    weekly_volume_km: num(f.weeklyVolume),
    longest_run_km: num(f.longestRun),
    days_per_week: num(f.daysPerWeek),
    available_days: f.availableDays.length ? f.availableDays : null,
  }
  const profileFields = () => ({
    ...shared,
    name: String(f.name).trim() || null,
    fitness_level: f.level || null,
    event_name: null,
    coach_notes: String(f.notes).trim() || null,
    pregnancy_status: f.pregnancyStatus || null,
    weeks_postpartum: f.pregnancyStatus === 'postpartum' ? num(f.weeksPostpartum) : null,
    pain_at_rest: f.painAtRest,
    injury_last_12m: f.injury12m,
    break_days: f.breakBand === '' || f.breakBand === 'never' ? null : Number(f.breakBand),
  })
  const intake = () => (f.path === 'thorough' || goalPlan
    ? { ...shared, goalPlan, name: String(f.name).trim(), fitness_level: f.level, hasRunBefore: f.hasRun, runs: (f.hasRun === false ? [f.testRun] : f.runs).filter(runValid), notes: f.notes }
    : null)
  const safetyAnswered = Boolean(f.pregnancyStatus) && (f.pregnancyStatus !== 'postpartum' || f.weeksPostpartum !== '') && f.painAtRest !== null && f.injury12m !== null

  /** Leave without a plan: what is known is saved, the draft stays for later. */
  const skip = async () => {
    if (rebuilding) return router.canGoBack() ? router.back() : router.replace('/')
    setWorking(O.saving)
    setError('')
    try {
      await saveProfile(profileFields())
      flush()
      await refreshProfile()
      setLeaveTo('/')
    } catch (err) {
      setError(friendlyError(err))
      setWorking('')
    }
  }

  /** Run the planning rules on this phone: ask, warn, or build. */
  const prepare = async (given = f.answers) => {
    if (!safetyAnswered) return to('safety')
    setWorking(O.saving)
    setError('')
    try {
      // A choice or a risk confirmation from an earlier goal must never carry over.
      const { safe_goal: _choice, override_confirmed: _risk, ...answers } = given
      set('answers')(answers)
      const result = await previewPlan({ ...prof, ...profileFields() }, intake(), answers)
      setPreview(result)
      if (result.status === 'blocked') {
        setWorking('')
        return setStep('blocked')
      }
      if (result.status === 'needs_answers' || (result.status === 'ready' && result.verdict === 'unsafe')) {
        setWorking('')
        return setStep('clarify')
      }
      await build(answers)
    } catch (err) {
      setError(friendlyError(err))
      setWorking('')
    }
  }
  const answer = (id, value) => {
    const next = { ...f.answers, [id]: value }
    set('answers')(next)
    if (!(preview?.questions || []).some((q) => next[q.id] === undefined)) prepare(next)
  }

  const build = async (answers) => {
    setWorking(O.building)
    setError('')
    try {
      const row = await saveProfile(profileFields())
      // The runs told here become real ones, so the whole app sees them.
      const given = intake()
      for (const r of given?.runs ?? []) {
        const key = `${r.date} ${r.distance} ${r.duration}`
        if (storedRuns.current.has(key)) continue
        await addWorkout({
          user_id: row.id, date: r.date, distance: Number(r.distance), duration: Number(r.duration), effort: Number(r.effort),
          notes: `Logged during onboarding${r.hr ? `, avg HR ${r.hr}` : ''}`, source: 'manual',
        })
        storedRuns.current.add(key)
      }
      await createInitialPlan(row, given, answers)
      dropDraft()
      setLeaveTo(rebuilding ? '/' : '/zacetek')
      await refreshProfile()
      refreshAccess().catch(() => {}) // the build was counted
      if (!rebuilding) track(row.id, 'onb_done')
    } catch (err) {
      if (err instanceof PlanBlockedError) {
        setPreview({ status: 'blocked', block: err.block })
        setStep('blocked')
      } else if (err instanceof PlanLimitError) {
        refreshAccess().catch(() => {})
        setError(neutral(friendlyError(err), t.mobile.planLimit))
      } else if (err instanceof ClarificationNeededError) {
        // The saved profile knew something the preview did not: ask rather than guess.
        setPreview({ status: 'needs_answers', questions: err.questions })
        setStep('clarify')
      } else setError(neutral(friendlyError(err)))
      setWorking('')
    }
  }

  if (working || leaveTo) return <FullScreenSpinner message={working} />

  // A new plan that is not allowed yet: said before any question is asked.
  const limit = rebuilding ? planNote(access) : null
  if (limit) {
    return (
      <Screen edges={['top', 'bottom']} contentClassName="flex-grow justify-center">
        <Title>{t.mobile.planLimitTitle}</Title>
        <Text className="mt-4 leading-relaxed text-zinc-300">{limit}</Text>
        <Button className="mt-8" title={t.common.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </Screen>
    )
  }
  if (underAge) {
    return (
      <Screen edges={['top', 'bottom']} contentClassName="flex-grow justify-center">
        <Title>{t.legal.underAgeTitle}</Title>
        <Text className="mb-8 mt-4 leading-relaxed text-zinc-300">{t.legal.underAgeBody}</Text>
        <DeleteAccount needsPassword={rebuilding} />
        <Button className="mt-3" variant="ghost" title={t.legal.underAgeSignOut} onPress={signOut} />
      </Screen>
    )
  }

  const plain = STEPS[step] ?? STEPS.aim
  const props = { f, set, setF, go, to, rebuilding, distanceValid, showSeconds, targetTimeMin, pace, offered, goalChosen }
  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-canvas">
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <View className="min-h-[56px] flex-row items-center gap-3 px-5">
          {index > 0 ? (
            <Pressable onPress={() => go(-1)} accessibilityRole="button" accessibilityLabel={O.previous} className="-ml-3 h-12 w-12 items-center justify-center active:opacity-60">
              <Icon name="CaretLeft" size={22} color={colors.zinc[200]} />
            </Pressable>
          ) : <Logo size={34} />}
          <View className="h-1 flex-1 overflow-hidden rounded-full bg-surface-raised">
            <View className="h-full rounded-full bg-primary" style={{ width: `${((index + 1) / order.length) * 100}%` }} />
          </View>
          <Text className="text-sm text-zinc-400" accessibilityLiveRegion="polite">{O.stepOf(index + 1, order.length)}</Text>
        </View>
        <Screen edges={[]} scrollRef={scroll} automaticallyAdjustKeyboardInsets={false} contentClassName="flex-grow pt-5">
          {step === 'clarify' && preview ? (
            <Clarify
              preview={preview}
              answers={f.answers}
              onAnswer={answer}
              onChoose={(id) => build({ ...f.answers, safe_goal: id, override_confirmed: false })}
              // The original goal, after the one explicit confirmation (the engine ignores the choice without it).
              onOverride={() => build({ ...f.answers, safe_goal: OVERRIDE_GOAL, override_confirmed: true })}
              onChangeGoal={() => to(isGoal ? 'goals' : 'goal')}
            />
          ) : step === 'blocked' && preview?.block ? (
            <>
              <Title>{t.planning.gate.title}</Title>
              <Text className="mt-4 leading-relaxed text-zinc-200">{preview.block.message}</Text>
              <Button className="mt-7" title={O.blockedToApp} onPress={skip} />
              <LinkText tone="plain" className="mt-2 self-center" onPress={() => to('safety')}>{O.blockedBack}</LinkText>
            </>
          ) : step === 'name' ? (
            <NameStep {...props} onNext={() => {
              if (!isUnderAge(f.age)) return go(1)
              dropDraft() // under 15: nothing is kept
              setUnderAge(true)
            }} />
          ) : step === 'safety' ? <SafetyStep {...props} ready={safetyAnswered} />
            : step === 'notes' ? <NotesStep {...props} onBuild={() => prepare()} />
              : plain(props)}
          {error ? <ErrorText className="mt-5">{error}</ErrorText> : null}
          {step !== 'blocked' && <View className="mt-auto items-center pt-8"><LinkText tone="plain" className="self-center" onPress={skip}>{rebuilding ? O.notNow : O.skipForNow}</LinkText></View>}
        </Screen>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function Head({ title, children }) {
  return (
    <View className="mb-7">
      <Title className="text-[40px] leading-[40px]">{title}</Title>
      {children && <Text className="mt-3 leading-relaxed text-zinc-300">{children}</Text>}
    </View>
  )
}
const Next = ({ onPress, disabled }) => <Button className="mt-8" title={t.common.continue} onPress={onPress} disabled={disabled} />

function NameStep({ f, set, onNext }) {
  return (
    <>
      <Head title={O.nameTitle}>{O.nameQuestion}</Head>
      <Input label={O.namePlaceholder} value={String(f.name)} onChangeText={set('name')} maxLength={80} autoComplete="given-name" textContentType="givenName" returnKeyType="done" />
      <View className="mt-4 flex-row gap-3">
        <UnitInput className="flex-1" label={O.age} placeholder="35" value={f.age} onChange={set('age')} />
        <UnitInput className="flex-1" decimal unit="kg" label={`${t.settings.weight} (${t.common.optional})`} placeholder="72" value={f.weight} onChange={set('weight')} />
      </View>
      <Text className="mt-3 text-sm leading-relaxed text-zinc-400">{O.bodySubtitle}</Text>
      <Next disabled={!String(f.name).trim() || !(num(f.age) > 0 && num(f.age) <= 100)} onPress={onNext} />
    </>
  )
}

function SafetyStep({ f, set, go, ready }) {
  const pick = (key) => (v) => set(key)(v ?? (key === 'pregnancyStatus' || key === 'breakBand' ? '' : null))
  return (
    <>
      <Head title={O.safetyTitle}>{O.safetyConsent}</Head>
      <View className="gap-7">
        <Choice label={O.pregnancyQuestion} options={O.pregnancyOptions} value={f.pregnancyStatus} onChange={pick('pregnancyStatus')} />
        {f.pregnancyStatus === 'postpartum' && <UnitInput label={O.weeksPostpartum} placeholder="12" value={f.weeksPostpartum} onChange={set('weeksPostpartum')} />}
        <Choice label={O.painQuestion} options={YES_NO} value={f.painAtRest} onChange={pick('painAtRest')} />
        <Choice label={O.injuryQuestion} options={YES_NO} value={f.injury12m} onChange={pick('injury12m')} />
        <Choice label={O.breakQuestion} options={O.breakOptions} value={f.breakBand} onChange={pick('breakBand')} />
      </View>
      <Text className="mt-6 text-sm leading-relaxed text-zinc-400">{t.mobile.health}</Text>
      <Next disabled={!ready} onPress={() => go(1)} />
    </>
  )
}

function NotesStep({ f, set, onBuild }) {
  return (
    <>
      <Head title={O.notesTitle}>{O.notesSubtitle}</Head>
      <Input accessibilityLabel={O.notesTitle} multiline numberOfLines={5} maxLength={2000} textAlignVertical="top" style={{ minHeight: 140, outlineStyle: 'none' }} placeholder={O.notesPlaceholder} value={String(f.notes)} onChangeText={set('notes')} />
      <Button className="mt-6" title={O.buildMyPlan} onPress={onBuild} />
    </>
  )
}

/** The plain questions, one function each. */
const STEPS = {
  aim: ({ f, set, to, rebuilding }) => (
    <>
      <Head title={t.goals.aimTitle}>{t.goals.aimSubtitle}</Head>
      {rebuilding && <Notice tone="amber" className="mb-5">{O.rebuildReplaces(formatDateSl(startOfWeekISO()))}</Notice>}
      <View className="gap-3">
        {[['race', t.goals.aimRace, t.goals.aimRaceDesc], ['goal', t.goals.aimGoal, t.goals.aimGoalDesc]].map(([id, title, desc]) => (
          <Option key={id} title={title} desc={desc} selected={f.aim === id} onPress={() => { set('aim')(id); to('path') }} />
        ))}
      </View>
    </>
  ),
  path: ({ f, set, to }) => (
    <>
      <Head title={O.pathQuestion} />
      <View className="gap-3">
        <Option title={O.thoroughTitle} badge={O.thoroughBadge} desc={O.thoroughDesc} selected={f.path === 'thorough'} onPress={() => { set('path')('thorough'); to('name') }} />
        <Option title={O.quickTitle} desc={O.quickDesc} selected={f.path === 'quick'} onPress={() => { set('path')('quick'); to('name') }} />
      </View>
    </>
  ),
  level: ({ f, set, go }) => (
    <>
      <Head title={O.levelTitle}>{O.levelSubtitle}</Head>
      <View className="gap-3">{O.levels.map((l) => <Option key={l.id} title={l.title} desc={l.desc} selected={f.level === l.id} onPress={() => { set('level')(l.id); go(1) }} />)}</View>
    </>
  ),
  goal: ({ f, set, setF, go, distanceValid, showSeconds, targetTimeMin, pace }) => (
    <>
      <Head title={O.goalTitle}>{O.goalSubtitle}</Head>
      <Label>{O.targetDistance}</Label>
      <View className="mb-3 flex-row flex-wrap gap-2">
        {DISTANCES.map(([km, label]) => <Chip key={km} label={label} selected={Number(f.targetDistance) === km} onPress={() => set('targetDistance')(String(km))} />)}
      </View>
      <UnitInput decimal unit="km" accessibilityLabel={O.targetDistance} placeholder={O.distancePlaceholder} value={f.targetDistance} onChange={set('targetDistance')} />
      <View className="mt-7">
        <Label>{O.when}</Label>
        <Chips label={O.when} value={f.hasDate} options={[{ value: true, label: O.onADate }, { value: false, label: O.noDate }]} onChange={(v) => setF((x) => ({ ...x, hasDate: v, eventDate: v ? x.eventDate : '' }))} />
        {f.hasDate && <View className="mt-3"><DateField label={O.date} value={f.eventDate} min={todayISO()} onChange={set('eventDate')} /></View>}
      </View>
      <View className="mt-7">
        <Label>{O.targetTime}</Label>
        <View className="flex-row gap-2">
          {[['hours', '0'], ['minutes', '00'], ...(showSeconds ? [['seconds', '00']] : [])].map(([key, placeholder]) => (
            <UnitInput key={key} className="flex-1" unit={O[key]} accessibilityLabel={O[key]} placeholder={placeholder} maxLength={2} value={f.targetTimeParts[key]} onChange={(v) => setF((x) => ({ ...x, targetTimeParts: { ...x.targetTimeParts, [key]: v } }))} />
          ))}
        </View>
        <Text className={`mt-2 text-sm ${targetTimeMin && pace ? 'text-primary-light' : 'text-zinc-400'}`} accessibilityLiveRegion="polite">
          {!targetTimeMin ? O.targetTimeHint : !pace ? O.pickDistanceFirst : O.requiredPace(pace.label)}
        </Text>
        {pace?.warning && <Text className="mt-1 text-sm text-amber-200">{pace.warning === 'too_fast' ? O.paceTooFast(pace.label) : O.paceTooSlow(pace.label)}</Text>}
      </View>
      <Next disabled={!distanceValid || (f.hasDate && !f.eventDate)} onPress={() => go(1)} />
    </>
  ),
  goals: ({ f, set, setF, go, offered, goalChosen }) => {
    // A time trial sits only beside endurance or base work.
    const fits = (g, main) => g !== main && (g !== 'hitrost' || ['kondicija', 'baza'].includes(main))
    return (
      <>
        <Head title={t.goals.mainTitle}>{t.goals.mainSubtitle}</Head>
        <View className="gap-3">
          {offered.map((g) => (
            <Option key={g} title={t.goals.items[g].label} desc={t.goals.items[g].desc} selected={f.goalMain === g} onPress={() => setF((x) => ({ ...x, goalMain: g, goalSecondary: fits(x.goalSecondary, g) ? x.goalSecondary : '' }))} />
          ))}
        </View>
        {goalChosen && (
          <View className="mt-8">
            <Text className="font-semibold">{t.goals.secondaryTitle}</Text>
            <Text className="mb-3 mt-1 text-sm text-zinc-400">{t.goals.secondaryHint}</Text>
            <Chips label={t.goals.secondaryTitle} value={f.goalSecondary} onChange={set('goalSecondary')} options={['', ...offered.filter((g) => fits(g, f.goalMain))].map((g) => ({ value: g, label: g ? t.goals.items[g].label : t.goals.noSecondary }))} />
          </View>
        )}
        <Next disabled={!goalChosen} onPress={() => go(1)} />
      </>
    )
  },
  block: ({ f, set, go }) => (
    <>
      <Head title={t.goals.blockTitle}>{t.goals.blockSubtitle}</Head>
      <View className="gap-3">{BLOCK_WEEKS.map((w) => <Option key={w} title={t.goals.blockWeeks(w)} desc={t.goals.blockHints[w]} selected={f.blockWeeks === w} onPress={() => { set('blockWeeks')(w); go(1) }} />)}</View>
    </>
  ),
  experience: ({ f, set, go }) => (
    <>
      <Head title={O.experienceTitle}>{O.experienceSubtitle}</Head>
      <Choice label={O.howLongRunning} value={f.experienceMonths === '' ? null : Number(f.experienceMonths)} options={O.experienceOptions.map((o) => ({ value: Number(o.months), label: o.label }))} onChange={(v) => set('experienceMonths')(v ?? '')} />
      <View className="mt-7 flex-row items-end gap-3">
        <UnitInput className="flex-1" decimal unit="km" label={O.weeklyVolume} placeholder="30" value={f.weeklyVolume} onChange={set('weeklyVolume')} />
        <UnitInput className="flex-1" decimal unit="km" label={O.longestRun} placeholder="12" value={f.longestRun} onChange={set('longestRun')} />
      </View>
      <Text className="mt-3 text-sm leading-relaxed text-zinc-400">{O.experienceHint}</Text>
      <Next onPress={() => go(1)} />
    </>
  ),
  days: ({ f, set, go }) => {
    const n = f.availableDays.length
    return (
      <>
        <Head title={O.daysTitle}>{O.daysSubtitle}</Head>
        <Label>{O.daysPerWeek}</Label>
        <View className="flex-row gap-1.5" accessibilityRole="radiogroup" accessibilityLabel={O.daysPerWeek}>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => <Chip key={d} role="radio" className="flex-1 px-0" label={String(d)} selected={Number(f.daysPerWeek) === d} onPress={() => set('daysPerWeek')(String(d))} />)}
        </View>
        <View className="mt-7">
          <Label>{O.whichDays}</Label>
          <View className="flex-row gap-1.5">
            {WEEKDAYS.map((d, i) => (
              <Chip key={d} role="checkbox" className="flex-1 rounded-xl px-0" label={O.weekdays[i]} selected={f.availableDays.includes(d)} onPress={() => set('availableDays')(f.availableDays.includes(d) ? f.availableDays.filter((x) => x !== d) : [...f.availableDays, d])} />
            ))}
          </View>
          <Text className="mt-3 text-sm leading-relaxed text-zinc-400" accessibilityLiveRegion="polite">
            {n === 0 ? O.noDaysPicked : n < Number(f.daysPerWeek || 0) ? O.daysConflict(n, f.daysPerWeek) : O.daysAvailable(n)}
          </Text>
        </View>
        <Next onPress={() => go(1)} />
      </>
    )
  },
  runbefore: ({ f, set, to }) => (
    <>
      <Head title={O.runBeforeTitle}>{O.runBeforeSubtitle}</Head>
      <View className="gap-3">
        <Option title={O.yesRegularly} desc={O.yesRecent} selected={f.hasRun === true} onPress={() => { set('hasRun')(true); to('runs') }} />
        <Option title={O.noBrandNew} desc={O.noDesc} selected={f.hasRun === false} onPress={() => { set('hasRun')(false); to('gorun') }} />
      </View>
    </>
  ),
  runs: ({ f, set, go }) => (
    <>
      <Head title={O.recentTitle}>{O.recentSubtitle}</Head>
      <View className="gap-4">
        {f.runs.map((r, i) => (
          <Card key={i}>
            <View className="mb-3 min-h-[44px] flex-row items-center justify-between">
              <Text className="font-semibold text-zinc-200">{O.runLabel(i + 1)}</Text>
              {i > 0 && <LinkText tone="plain" onPress={() => set('runs')(f.runs.filter((_, x) => x !== i))}>{O.remove}</LinkText>}
            </View>
            <RunFields run={r} onChange={(patch) => set('runs')(f.runs.map((x, n) => (n === i ? { ...x, ...patch } : x)))} dated />
          </Card>
        ))}
      </View>
      <Button className="mt-4" variant="ghost" title={O.addRun} onPress={() => set('runs')([...f.runs, emptyRun(2 + f.runs.length * 3)])} />
      <Next disabled={!f.runs.some(runValid) || f.runs.some((r) => Boolean(r.distance) !== Boolean(r.duration))} onPress={() => go(1)} />
    </>
  ),
  gorun: ({ f, set, go }) => (
    <>
      <Head title={O.testRunTitle}>{O.testRunBody}</Head>
      <Text className="mb-4 font-semibold text-zinc-200">{O.logTestRun}</Text>
      <RunFields run={f.testRun} onChange={(patch) => set('testRun')({ ...f.testRun, ...patch })} />
      <Next disabled={!runValid(f.testRun)} onPress={() => go(1)} />
      <LinkText tone="plain" className="mt-2 self-center" onPress={() => go(1)}>{O.skipTestRun}</LinkText>
    </>
  ),
}

function RunFields({ run, onChange, dated = false }) {
  return (
    <View className="gap-5">
      <View className="flex-row gap-3">
        <UnitInput className="flex-1" decimal unit="km" label={t.log.distanceLabel} placeholder="5" value={run.distance} onChange={(distance) => onChange({ distance })} />
        <UnitInput className="flex-1" unit="min" label={t.log.durationLabel} placeholder="30" value={run.duration} onChange={(duration) => onChange({ duration })} />
      </View>
      {dated && <DateField label={O.date} value={run.date} max={todayISO()} onChange={(date) => onChange({ date })} />}
      <View><Label>{O.howHard}</Label><EffortScale value={run.effort} onChange={(effort) => onChange({ effort })} /></View>
      <UnitInput label={O.avgHr} placeholder="150" value={run.hr} onChange={(hr) => onChange({ hr })} />
    </View>
  )
}

/** Up to three questions, or the verdict on an unsafe goal and what to build instead. */
function Clarify({ preview, answers, onAnswer, onChoose, onOverride, onChangeGoal }) {
  // Going against the advice is two steps: open it, then tick the confirmation.
  const [overriding, setOverriding] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const P = t.planning

  if (preview.status === 'needs_answers') {
    return (
      <>
        <Head title={O.clarifyTitle}>{O.clarifySubtitle}</Head>
        <View className="gap-8">
          {preview.questions.map((q) => (
            <View key={q.id}>
              <Text className="font-semibold">{q.text}</Text>
              <Text className="mb-3 mt-1 text-sm leading-relaxed text-zinc-400">{q.why}</Text>
              <Chips label={q.text} value={answers[q.id]} options={q.options} onChange={(v) => onAnswer(q.id, v)} />
              {q.id === 'event_date' && <LinkText tone="plain" onPress={onChangeGoal}>{O.changeGoal}</LinkText>}
            </View>
          ))}
        </View>
      </>
    )
  }

  const all = preview.proposal?.alternatives || []
  const moreDays = all.find((a) => a.kind === 'more_days')
  const risks = preview.explain?.risk_texts || []
  const canOverride = Boolean(preview.proposal?.override_allowed)
  const list = (lines) => lines.map((r) => <Text key={r} className="leading-relaxed text-zinc-300">{r}</Text>)

  if (overriding && canOverride) {
    return (
      <>
        <Head title={O.overrideButton} />
        <Card>
          <Text className="font-semibold text-rose-300">{P.verdicts.unsafe}</Text>
          <Text className="mb-2 mt-2 font-medium">{preview.explain?.original_goal_text}</Text>
          <View className="gap-2">{list([...risks, O.overrideBody])}</View>
        </Card>
        <View className="mt-5"><CheckRow checked={confirmed} onChange={setConfirmed} label={O.overrideConfirm}>{O.overrideConfirm}</CheckRow></View>
        <Button className="mt-5" title={O.overrideButton} onPress={onOverride} disabled={!confirmed} />
        <LinkText tone="plain" className="mt-2 self-center" onPress={() => { setOverriding(false); setConfirmed(false) }}>{O.overrideBack}</LinkText>
      </>
    )
  }
  return (
    <>
      <Head title={O.verdictTitle} />
      <Card>
        <Text className="font-semibold text-rose-300">{P.verdicts.unsafe}</Text>
        <Text className="mt-2 leading-relaxed text-zinc-200">{preview.explain?.intro}</Text>
        {risks.length > 0 && (
          <View className="mt-4 gap-2">
            <Text className="text-sm font-semibold text-zinc-400">{O.verdictWhy}</Text>
            {list([...risks, P.risk.body])}
          </View>
        )}
      </Card>
      <Text className="mb-3 mt-6 font-semibold">{O.chooseGoal}</Text>
      <View className="gap-2">
        {all.filter((a) => a.kind !== 'more_days').map((a) => (
          <Option key={a.id} title={a.kind === 'no_event' ? P.alternative.no_event : P.goal(a.distance_km, a.event_date, a.walk_breaks)} onPress={() => onChoose(a.id)} />
        ))}
        {canOverride && <Button variant="danger" title={O.overrideButton} onPress={() => setOverriding(true)} />}
      </View>
      {!canOverride && <Text className="mt-4 text-sm leading-relaxed text-zinc-400">{O.overrideNotAllowed}</Text>}
      {moreDays && <Text className="mt-4 text-sm leading-relaxed text-zinc-400">{P.alternative.more_days(P.goal(moreDays.distance_km, moreDays.event_date, false), moreDays.run_days)}</Text>}
      <LinkText tone="plain" className="mt-2 self-center" onPress={onChangeGoal}>{O.changeGoal}</LinkText>
    </>
  )
}
