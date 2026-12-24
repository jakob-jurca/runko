/**
 * habit.js — reads and writes behind Vzpon, the check-in and reminders.
 * A database without migration_v13 reads as "nothing there yet": the climb
 * still works from the plan and the runs alone.
 */
import { supabase } from './supabase'
import { getPlans, getWorkouts } from './db'
import { todayISO, addDaysISO } from './dates.js'

const MISSING = new Set(['PGRST205', '42P01'])
const soft = async (query) => {
  const { data, error } = await query
  if (error) {
    if (MISSING.has(error.code)) return []
    throw error
  }
  return data ?? []
}

/** Every logged row counts towards the climb; this is the API's own page size. */
export const ALL_RUNS = 1000

/** The three small tables the climb needs besides plans and runs. */
export async function getClimbExtras(userId) {
  const [archive, breaks, checkins] = await Promise.all([
    soft(supabase.from('plan_weeks').select('week_start, days').eq('user_id', userId)),
    soft(supabase.from('training_breaks').select('id, kind, start_date, rest_until, undone_at').eq('user_id', userId)),
    soft(supabase.from('daily_checkins').select('date, kind').eq('user_id', userId)),
  ])
  return { archive, breaks, checkins }
}

/** Everything climb() takes, for screens that have nothing loaded yet. */
export async function getClimbInput(userId) {
  const [plans, workouts, extras] = await Promise.all([
    getPlans(userId), getWorkouts(userId, { limit: ALL_RUNS }), getClimbExtras(userId).catch(() => ({ archive: [], breaks: [], checkins: [] })),
  ])
  return { plans, workouts, ...extras, today: todayISO() }
}

/** kind 'here': looked in today. 'rest': gave up today's session for the body. */
export async function saveCheckin(userId, kind, date = todayISO()) {
  const { error } = await supabase.from('daily_checkins').upsert({ user_id: userId, date, kind }, { onConflict: 'user_id,date' })
  if (error && !MISSING.has(error.code)) throw error
  return { date, kind }
}

/**
 * "The time away was illness / a holiday": pauses those weeks. A past break
 * only; it does not touch the plan (core/health-break.js does that for a
 * break that starts today).
 */
export async function savePastBreak(userId, { kind, since, today = todayISO() }) {
  const start = addDaysISO(since, 1)
  const end = addDaysISO(today, -1)
  const days = Math.min(60, Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1))
  const row = { user_id: userId, kind, days, start_date: addDaysISO(end, 1 - days), rest_until: end, return_until: end, original_weeks: [] }
  const { data, error } = await supabase.from('training_breaks').insert(row).select().single()
  if (error) throw error
  return data
}

// ---------- runner_prefs ----------

export const DEFAULT_PREFS = { enabled: false, minute_of_day: 1050, on_run_days: true, on_rest_days: false, on_sunday: true, usage_off: false }

/** null when there is no row yet; throws when it could not be read. */
export async function getPrefs(userId) {
  return (await soft(supabase.from('runner_prefs').select('*').eq('user_id', userId)))[0] ?? null
}

export async function savePrefs(userId, patch) {
  const { data, error } = await supabase
    .from('runner_prefs')
    .upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function saveSubscription(userId, { endpoint, p256dh, auth }) {
  const { error } = await supabase.from('push_subscriptions').upsert({ user_id: userId, endpoint, p256dh, auth }, { onConflict: 'user_id,endpoint' })
  if (error) throw error
}

export async function dropSubscription(userId, endpoint) {
  await supabase.from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', endpoint)
}

/** Every device: "sign out everywhere". */
export async function dropAllSubscriptions(userId) {
  await supabase.from('push_subscriptions').delete().eq('user_id', userId)
}

// ---------- usage_events ----------

/** One row per runner, day and event; a repeat is ignored. Never throws. */
export async function addUsage(userId, event) {
  try {
    await supabase.from('usage_events').upsert({ user_id: userId, day: todayISO(), event }, { onConflict: 'user_id,day,event', ignoreDuplicates: true })
  } catch {
    /* counting is never worth an error */
  }
}

/** The runner said no: stop, and delete what was counted. */
export async function clearUsage(userId) {
  const { error } = await supabase.from('usage_events').delete().eq('user_id', userId)
  if (error && !MISSING.has(error.code)) throw error
}
