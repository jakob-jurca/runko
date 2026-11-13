/**
 * validate.js: nothing reaches the database or an AI prompt unchecked.
 *
 * Supabase parameterises queries, so SQL injection is not the threat here.
 * The real ones are:
 *   - junk or hostile values persisted forever (a 2 MB "note", NaN distance,
 *     an effort of 900) that then break every later read;
 *   - text that lands inside a PROMPT, where control characters and
 *     instruction-shaped strings can steer the model;
 *   - raw database errors reaching the screen, which leak table and
 *     constraint names to anyone who can trigger them.
 *
 * Platform-agnostic (see ./README.md): no React, no DOM, no network.
 */
import { t } from './strings.js'
import { todayISO } from './dates.js'

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** Field length ceilings. Generous for humans, fatal for abuse. */
export const LIMITS = {
  name: 80,
  notes: 2000,
  chatMessage: 4000,
  /** A stored coach reply (the proxy caps replies at 1,024 tokens). */
  chatReply: 8000,
  memory: 200,
  eventName: 120,
}

/**
 * Clean a string for storage AND for prompt inclusion.
 *
 * Strips control characters (which can hide text from a reviewer while the
 * model still reads it), normalises whitespace, and truncates. Returns null
 * for empty input so callers can store NULL rather than ''.
 */
export function sanitizeText(value, max = LIMITS.notes) {
  if (value === null || value === undefined) return null
  const cleaned = String(value)
    // C0/C1 controls and zero-width characters, keeping \n and \t
    // eslint-disable-next-line no-control-regex -- stripping control characters is the point
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!cleaned) return null
  return cleaned.slice(0, max)
}

/** A finite number inside [min, max], or null. */
export function clampNumber(value, { min, max, decimals = 2 } = {}) {
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  const bounded = Math.min(Math.max(n, min), max)
  const factor = 10 ** decimals
  return Math.round(bounded * factor) / factor
}

/** A whole number inside [min, max], or null. */
export function clampInt(value, { min, max } = {}) {
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  return Math.min(Math.max(Math.round(n), min), max)
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

/**
 * Validate a workout before it is inserted.
 * @returns {{ok: true, row: object} | {ok: false, message: string}}
 */
export function validateWorkout(row) {
  if (!row?.user_id) return { ok: false, message: t.errors.generic }

  const date = String(row.date ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: t.log.invalidDate }
  if (date > todayISO()) return { ok: false, message: t.log.futureDate }
  // Nothing before the app could plausibly have been used.
  if (date < '2000-01-01') return { ok: false, message: t.log.invalidDate }

  // 0 is legitimate: it is how a missed session is recorded.
  const distance = clampNumber(row.distance, { min: 0, max: 500, decimals: 2 })
  const duration = clampNumber(row.duration, { min: 0, max: 24 * 60, decimals: 0 })
  if (distance === null || duration === null) return { ok: false, message: t.log.invalidNumbers }
  if (distance > 0 && duration === 0) return { ok: false, message: t.log.invalidNumbers }

  return {
    ok: true,
    row: {
      user_id: row.user_id,
      date,
      distance,
      duration,
      effort: clampInt(row.effort, { min: 1, max: 5 }) ?? 3,
      notes: sanitizeText(row.notes, LIMITS.notes),
      source: ['manual', 'strava', 'garmin', 'healthkit'].includes(row.source) ? row.source : 'manual',
    },
  }
}

/**
 * Clean a profile patch. Unknown keys are dropped rather than forwarded:
 * a client should never be able to set columns the UI does not own.
 */
export function sanitizeProfile(patch = {}) {
  const out = {}
  const put = (key, value) => {
    if (value !== undefined) out[key] = value
  }

  if ('name' in patch) put('name', sanitizeText(patch.name, LIMITS.name))
  if ('age' in patch) put('age', patch.age === null ? null : clampInt(patch.age, { min: 15, max: 100 }))
  if ('weight' in patch)
    put('weight', patch.weight === null ? null : clampNumber(patch.weight, { min: 30, max: 250, decimals: 1 }))
  if ('fitness_level' in patch)
    put('fitness_level', ['beginner', 'intermediate', 'advanced'].includes(patch.fitness_level) ? patch.fitness_level : null)
  if ('goal' in patch) put('goal', ['event', 'general'].includes(patch.goal) ? patch.goal : null)
  if ('event_name' in patch) put('event_name', sanitizeText(patch.event_name, LIMITS.eventName))
  if ('event_date' in patch)
    put('event_date', /^\d{4}-\d{2}-\d{2}$/.test(String(patch.event_date ?? '')) ? patch.event_date : null)
  if ('target_distance_km' in patch)
    put('target_distance_km', patch.target_distance_km === null ? null : clampNumber(patch.target_distance_km, { min: 1, max: 200, decimals: 2 }))
  if ('target_time_min' in patch)
    put('target_time_min', patch.target_time_min === null ? null : clampNumber(patch.target_time_min, { min: 5, max: 24 * 60, decimals: 2 }))
  if ('experience_months' in patch)
    put('experience_months', patch.experience_months === null ? null : clampInt(patch.experience_months, { min: 0, max: 1200 }))
  if ('weekly_volume_km' in patch)
    put('weekly_volume_km', patch.weekly_volume_km === null ? null : clampNumber(patch.weekly_volume_km, { min: 0, max: 400, decimals: 1 }))
  if ('longest_run_km' in patch)
    put('longest_run_km', patch.longest_run_km === null ? null : clampNumber(patch.longest_run_km, { min: 0, max: 300, decimals: 1 }))
  if ('days_per_week' in patch)
    put('days_per_week', patch.days_per_week === null ? null : clampInt(patch.days_per_week, { min: 1, max: 7 }))
  if ('available_days' in patch) {
    const valid = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    put('available_days', Array.isArray(patch.available_days)
      ? valid.filter((d) => patch.available_days.includes(d))
      : null)
  }
  if ('coach_notes' in patch) put('coach_notes', sanitizeText(patch.coach_notes, LIMITS.notes))
  if ('last_plan_created_at' in patch) put('last_plan_created_at', patch.last_plan_created_at)

  return out
}

/** A chat message the runner typed. */
export function sanitizeChatMessage(content) {
  return sanitizeText(content, LIMITS.chatMessage)
}

/** A memory the model proposed. Stored AND shown, so it gets both treatments. */
export function sanitizeMemoryContent(content) {
  return sanitizeText(content, LIMITS.memory)
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/**
 * Postgres and PostgREST errors name tables, columns, constraints and
 * policies. Useful in a log, never in front of a user: they describe the
 * schema to anyone who can provoke one.
 *
 * Known failure shapes get a specific, actionable Slovenian message;
 * everything else gets a generic one, with the detail left for the console.
 */
export function safeErrorMessage(err, { log = true } = {}) {
  if (!err) return t.errors.generic
  const raw = typeof err === 'string' ? err : err.message || ''
  const code = err?.code || ''

  if (log && typeof console !== 'undefined') {
    console.error('[runko] handled error:', code || '(no code)', raw)
  }

  // Errors we raised ourselves are already user-facing.
  if (err?.userFacing) return raw

  const byCode = {
    '23505': t.errors.duplicate,
    '23503': t.errors.linkFailed,
    '23514': t.errors.invalidValue,
    '42501': t.errors.notAllowed,
    PGRST301: t.errors.sessionInvalid,
  }
  if (byCode[code]) return byCode[code]

  if (/row-level security|permission denied/i.test(raw)) return t.errors.notAllowed
  if (/jwt|token|not authenticated|session/i.test(raw)) return t.errors.sessionInvalid
  if (/fetch|network|Failed to fetch|timeout/i.test(raw)) return t.errors.network

  return t.errors.generic
}

/** Mark an error as safe to show verbatim. */
export function userError(message) {
  const err = new Error(message)
  err.userFacing = true
  return err
}
