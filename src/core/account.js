/**
 * account.js — data export and account deletion (AUDIT S2). Shared by web and mobile.
 *
 * Export reads every table the runner can read under RLS and returns one
 * plain object (the UI turns it into a JSON download). Deletion is the
 * delete-account Edge Function: the auth user and every row, immediately.
 */
import { supabase } from './supabase'
import { callFunction } from './subscription'

/** Tables in the export, with the column that names the runner. */
export const EXPORT_TABLES = [
  ['users', 'id'],
  ['training_plans', 'user_id'],
  ['workouts', 'user_id'],
  ['chat_messages', 'user_id'],
  ['coach_memory', 'user_id'],
  ['health_profiles', 'user_id'],
  ['training_breaks', 'user_id'],
  ['weekly_reviews', 'user_id'],
  ['subscriptions', 'user_id'],
  ['plan_weeks', 'user_id'],
  ['daily_checkins', 'user_id'],
  ['runner_prefs', 'user_id'],
  ['push_subscriptions', 'user_id'],
  ['usage_events', 'user_id'],
  ['answer_reports', 'user_id'],
]

/**
 * Everything stored about the signed-in runner, as one object.
 * A table that does not exist yet on this project is skipped; any other
 * read error fails the whole export (a partial file would look complete).
 */
export async function exportMyData(user) {
  const out = {
    exported_at: new Date().toISOString(),
    account: {
      id: user.id,
      email: user.email,
      created_at: user.created_at,
      legal: {
        version: user.user_metadata?.legal_version ?? null,
        accepted_at: user.user_metadata?.legal_accepted_at ?? null,
      },
    },
  }
  for (const [table, column] of EXPORT_TABLES) {
    const { data, error } = await supabase.from(table).select('*').eq(column, user.id)
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') continue
      throw error
    }
    out[table] = data ?? []
  }
  return out
}

/** File name for the download: runko-podatki-2026-11-12.json */
export const exportFileName = (now = new Date()) => `runko-podatki-${now.toISOString().slice(0, 10)}.json`

/**
 * Delete the account and everything in it. Throws an Error with a Slovenian
 * message (wrong password, active subscription, failure).
 */
export async function deleteMyAccount(password = '') {
  return callFunction('delete-account', { password })
}
