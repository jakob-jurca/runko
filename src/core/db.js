/**
 * db.js — thin data-access layer over Supabase.
 * Every table read/write goes through here so pages stay declarative.
 */
import { supabase } from './supabase'
import { t } from './strings'
// Imported for use INSIDE this file. The re-export at the bottom is a
// convenience for callers and does NOT bind these names locally — assuming
// it did is what left currentWeekNumber calling an undefined startOfWeekISO.
import { currentWeekNumber, todayISO as todayLocalISO } from './dates.js'
import { assertAgeAllowed } from './legal.js'
import { sanitizeText, LIMITS, validateWorkout, userError } from './validate.js'

// ---------- read cache (AUDIT P3) ----------
// Every visit to Dashboard, Plan, Chat and Log used to refetch all plan weeks
// (with full plan_json) and the latest runs. Reads of plans and workouts are
// now kept for a short while per runner, and EVERY write below drops them,
// so a screen never shows data older than its own last write.

const CACHE_MS = 30_000
const readCache = new Map() // key -> { at, promise }

function cachedRead(key, load, { fresh = false } = {}) {
  const hit = readCache.get(key)
  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.promise.then((rows) => structuredClone(rows))
  const promise = load()
  readCache.set(key, { at: Date.now(), promise })
  // A failed read is not kept.
  promise.catch(() => readCache.get(key)?.promise === promise && readCache.delete(key))
  return promise.then((rows) => structuredClone(rows))
}

/** Drop cached reads of one kind ('plans' or 'workouts') for a runner. */
export function invalidateReads(kind, userId) {
  for (const key of readCache.keys()) if (key.startsWith(`${kind}:${userId}`)) readCache.delete(key)
}

/** Forget everything (sign-out, account switch). */
export function clearReadCache() {
  readCache.clear()
}

// ---------- users (profile) ----------

export async function getProfile(userId) {
  const { data, error } = await supabase.from('users').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  return data
}

const FK_VIOLATION = '23503' // Postgres foreign_key_violation
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * Returns the id of a CONFIRMED auth user. Unlike getSession() — which just
 * reads the cached token from localStorage — getUser() validates the JWT with
 * the auth server, so a stale session (e.g. the auth user was deleted, or a
 * fresh signup isn't fully settled yet) is caught here instead of blowing up
 * as a users_id_fkey violation. Falls back to one token refresh before
 * giving up.
 */
export async function getConfirmedUserId() {
  const { data, error } = await supabase.auth.getUser()
  if (!error && data?.user) return data.user.id

  const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession()
  if (!refreshErr && refreshed?.user) return refreshed.user.id

  throw new Error(t.errors.sessionInvalid)
}

/**
 * Insert-or-update the profile row. trial_end is set by a DB default on insert.
 *
 * The row id always comes from a server-confirmed auth user (never from a
 * cached session the caller happens to hold), and a users_id_fkey violation —
 * a just-created auth user not visible to the insert yet — is retried with a
 * growing delay before surfacing a readable error.
 */
export async function saveProfile(profile, { retries = 3 } = {}) {
  // Nothing is stored for a runner under 15 (checked before the first write).
  ageGuard(profile)
  const row = { ...cleanProfileText(profile), id: await getConfirmedUserId() }

  for (let attempt = 0; ; attempt++) {
    const { data, error } = await supabase.from('users').upsert(row).select().single()
    if (!error) return data
    if (error.code !== FK_VIOLATION) throw error

    if (attempt >= retries) {
      throw new Error(t.errors.linkFailed)
    }
    await sleep(1000 * (attempt + 1)) // 1s, 2s, 3s
    // Re-confirm (and possibly refresh) the auth user before the next try.
    row.id = await getConfirmedUserId()
  }
}

/**
 * Free-text profile columns, cleaned and cut to their limits before storage
 * (control characters out, AUDIT S8). Other keys pass through unchanged; the
 * database checks the same limits (migration_v11).
 */
function cleanProfileText(patch) {
  const out = { ...patch }
  if ('name' in out) out.name = sanitizeText(out.name, LIMITS.name)
  if ('coach_notes' in out) out.coach_notes = sanitizeText(out.coach_notes, LIMITS.notes)
  if ('event_name' in out) out.event_name = sanitizeText(out.event_name, LIMITS.eventName)
  return out
}

/** Throws a readable error for an under-15 profile (core/legal.js). */
function ageGuard(profile) {
  try {
    assertAgeAllowed(profile)
  } catch (err) {
    err.message = t.legal.underAgeError
    throw err
  }
}

/** Patch a few columns on the profile row, leaving the rest untouched. */
export async function updateProfile(userId, patch) {
  ageGuard(patch)
  const { data, error } = await supabase
    .from('users')
    .update(cleanProfileText(patch))
    .eq('id', userId)
    .select()
    .single()
  if (error) throw error
  return data
}

/**
 * Stamp users.last_plan_created_at — this starts the clock on the
 * once-a-month plan rebuild limit (see core/plan.js).
 */
export async function markPlanCreated(userId) {
  return updateProfile(userId, { last_plan_created_at: new Date().toISOString() })
}

// ---------- health_profiles (optional, special-category data) ----------

/** Columns the plan engine reads; nothing else is ever stored (GDPR). */
export const HEALTH_FIELDS = [
  'sex', 'height_cm', 'cardiac_symptoms', 'known_condition', 'medical_clearance',
  'caesarean', 'postpartum_cleared', 'marathons_completed',
  'pelvic_floor_symptoms', 'severe_tear', 'height_gain_cm_3mo',
]

const MISSING_TABLE = new Set(['PGRST205', '42P01'])

/**
 * The runner's health profile, or null if they have not filled one in.
 * A database that has not run migration_v7 yet reads as "no profile".
 */
export async function getHealthProfile(userId) {
  const { data, error } = await supabase
    .from('health_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) {
    if (MISSING_TABLE.has(error.code)) return null
    throw error
  }
  return data
}

/**
 * Save the health profile. Only called after the runner has accepted the
 * consent line; `consent_at` records when. Unknown keys are dropped.
 */
export async function saveHealthProfile(userId, fields, consentAt) {
  const row = { user_id: userId, consent_at: consentAt, updated_at: new Date().toISOString() }
  // Columns added by migration v8 are written only when answered, so saving
  // still works on a database that has not run it yet.
  const LATE = new Set(['pelvic_floor_symptoms', 'severe_tear', 'height_gain_cm_3mo'])
  for (const k of HEALTH_FIELDS) {
    if (LATE.has(k) && (fields[k] ?? null) === null) continue
    row[k] = fields[k] ?? null
  }
  const { data, error } = await supabase.from('health_profiles').upsert(row).select().single()
  if (error) throw error
  return data
}

/** Delete the health profile entirely (withdrawing consent). */
export async function deleteHealthProfile(userId) {
  const { error } = await supabase.from('health_profiles').delete().eq('user_id', userId)
  if (error) throw error
}

// ---------- training_plans ----------

/** All plan weeks, ascending. The full plan is one row per week. */
export async function getPlans(userId, { fresh = false } = {}) {
  return cachedRead(`plans:${userId}`, async () => {
    const { data, error } = await supabase
      .from('training_plans')
      .select('*')
      .eq('user_id', userId)
      .order('week_number', { ascending: true })
    if (error) throw error
    return data ?? []
  }, { fresh })
}

/** The plan row for the week the runner is currently in. */
export async function getCurrentPlan(userId) {
  const plans = await getPlans(userId)
  if (!plans.length) return null
  const week = currentWeekNumber(plans)
  return plans.find((p) => p.week_number === week) ?? plans[plans.length - 1]
}

/**
 * Replace the runner's whole plan (AUDIT P4). Was: delete everything, then
 * one upsert per week, so a failure midway left a partial plan with the old
 * one gone. Now ONE bulk upsert writes every week (a single statement: all
 * or nothing, the old plan stays if it fails), with created_at reset so the
 * week counter starts again; only then are old weeks beyond the new length
 * removed (retried once; a second failure is reported, the new weeks stand).
 *
 * @param {string} userId
 * @param {Array<{week_number: number, plan_json: object}>} weeks
 * @returns {Promise<Array>} the saved rows, by week
 */
export async function replacePlan(userId, weeks) {
  invalidateReads('plans', userId)
  const createdAt = new Date().toISOString()
  const rows = weeks.map((w) => ({ user_id: userId, week_number: w.week_number, plan_json: w.plan_json, created_at: createdAt }))
  const { data, error } = await supabase
    .from('training_plans')
    .upsert(rows, { onConflict: 'user_id,week_number' })
    .select()
  if (error) throw error
  const last = Math.max(...weeks.map((w) => w.week_number))
  const trim = () => supabase.from('training_plans').delete().eq('user_id', userId).gt('week_number', last)
  let { error: trimError } = await trim()
  if (trimError) ({ error: trimError } = await trim())
  if (trimError) throw trimError
  invalidateReads('plans', userId) // a read that raced the write
  return (data ?? []).sort((a, b) => a.week_number - b.week_number)
}

export async function savePlan(userId, weekNumber, planJson) {
  invalidateReads('plans', userId)
  const { data, error } = await supabase
    .from('training_plans')
    .upsert(
      { user_id: userId, week_number: weekNumber, plan_json: planJson },
      { onConflict: 'user_id,week_number' }
    )
    .select()
    .single()
  if (error) throw error
  invalidateReads('plans', userId)
  return data
}

/** Save several weeks of the plan in one write; the plan's start date stays. */
export async function savePlanWeeks(userId, weeks) {
  invalidateReads('plans', userId)
  const { error } = await supabase
    .from('training_plans')
    .upsert(weeks.map((w) => ({ user_id: userId, week_number: w.week_number, plan_json: w.plan_json })), { onConflict: 'user_id,week_number' })
  if (error) throw error
  invalidateReads('plans', userId)
}

// ---------- training_breaks ("Poškodba / bolezen") ----------

/**
 * The break still in effect (resting or returning) on `today`, or null.
 * A database without migration_v9 reads as "no break".
 */
export async function getActiveBreak(userId, today = todayLocalISO()) {
  const { data, error } = await supabase
    .from('training_breaks')
    .select('*')
    .eq('user_id', userId)
    .is('undone_at', null)
    .gte('return_until', today)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) {
    if (MISSING_TABLE.has(error.code)) return null
    throw error
  }
  return data
}

export async function saveTrainingBreak(row) {
  const { data, error } = await supabase.from('training_breaks').insert(row).select().single()
  if (error) throw error
  return data
}

export async function markBreakUndone(id) {
  const { error } = await supabase.from('training_breaks').update({ undone_at: new Date().toISOString() }).eq('id', id)
  if (error) throw error
}

// ---------- weekly_reviews (written only by the ai-proxy) ----------

/** The stored review of the week starting `weekStart`, or null. */
export async function getWeeklyReview(userId, weekStart) {
  const { data, error } = await supabase
    .from('weekly_reviews')
    .select('*')
    .eq('user_id', userId)
    .eq('week_start', weekStart)
    .maybeSingle()
  if (error) {
    if (MISSING_TABLE.has(error.code)) return null
    throw error
  }
  return data
}

// ---------- workouts ----------

export async function getWorkouts(userId, { since, limit = 50, fresh = false } = {}) {
  return cachedRead(`workouts:${userId}:${since ?? ''}:${limit}`, async () => {
    let q = supabase
      .from('workouts')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .limit(limit)
    if (since) q = q.gte('date', since)
    const { data, error } = await q
    if (error) throw error
    return data ?? []
  }, { fresh })
}

export async function addWorkout(workout) {
  invalidateReads('workouts', workout.user_id)
  const row = 'notes' in workout ? { ...workout, notes: sanitizeText(workout.notes, LIMITS.notes) } : workout
  const { data, error } = await supabase.from('workouts').insert(row).select().single()
  if (error) throw error
  invalidateReads('workouts', workout.user_id)
  return data
}

/**
 * Correct a logged run (AUDIT F1): a typo or the wrong date no longer stays
 * forever in VDOT, adaptation and the weekly review. Same checks as a new
 * run (validate.js validateWorkout).
 */
export async function updateWorkout(userId, id, fields) {
  const checked = validateWorkout({ ...fields, user_id: userId })
  if (!checked.ok) throw userError(checked.message)
  const { user_id: _u, source: _s, ...patch } = checked.row
  invalidateReads('workouts', userId)
  const { data, error } = await supabase.from('workouts').update(patch).eq('id', id).eq('user_id', userId).select().single()
  if (error) throw error
  invalidateReads('workouts', userId)
  return data
}

/** Remove a logged run, e.g. a double log (AUDIT F1). */
export async function deleteWorkout(userId, id) {
  invalidateReads('workouts', userId)
  const { error } = await supabase.from('workouts').delete().eq('id', id).eq('user_id', userId)
  if (error) throw error
  invalidateReads('workouts', userId)
}

// ---------- chat_messages ----------

/**
 * The most RECENT `limit` messages, returned oldest-first for rendering.
 *
 * Ordering descending and reversing matters: ordering ascending with a limit
 * returns the OLDEST messages, so a long-running conversation would show
 * ancient history and never the last thing anyone said.
 *
 * @param {string} userId
 * @param {object} [opts]
 * @param {number} [opts.limit] - how many to fetch (default 50)
 * @param {string} [opts.before] - created_at cursor; fetch older than this
 * @returns {Promise<Array>} oldest-first
 */
export async function getChatMessages(userId, { limit = 50, before = null } = {}) {
  let q = supabase
    .from('chat_messages')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (before) q = q.lt('created_at', before)

  const { data, error } = await q
  if (error) throw error
  return (data ?? []).reverse()
}

/**
 * Wipe the runner's chat history.
 *
 * Deliberately scoped to chat_messages only — coach_memory is a separate
 * table and survives, which is what the confirmation dialog promises.
 */
export async function deleteChatMessages(userId) {
  const { error } = await supabase.from('chat_messages').delete().eq('user_id', userId)
  if (error) throw error
}

export async function addChatMessage(userId, role, content) {
  const { data, error } = await supabase
    .from('chat_messages')
    .insert({
      user_id: userId,
      role,
      content: sanitizeText(content, role === 'user' ? LIMITS.chatMessage : LIMITS.chatReply) ?? '',
    })
    .select()
    .single()
  if (error) throw error
  return data
}

// ---------- helpers ----------

// Date helpers live in ./dates.js (pure, no Supabase) and are re-exported
// here so existing imports keep working.
export {
  todayISO,
  startOfWeekISO,
  addDaysISO,
  weekStartISO,
  currentWeekNumber,
} from './dates.js'
