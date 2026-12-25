/**
 * account-deletion.js — the rules of "Izbriši račun" (AUDIT S2), plain JS so
 * the Edge Function (Deno) and the tests (Node) share one copy.
 *
 * Deleting the auth user deletes everything: every table below references
 * auth.users or public.users with ON DELETE CASCADE (tests/account-deletion
 * checks that against the SQL). The function then counts what is left and
 * reports a failure if anything survived.
 *
 * Immediate and final (DECISIONS.md Q6).
 */

/** Every table holding a runner's rows, with the column that names the runner. */
export const USER_TABLES = [
  ['users', 'id'],
  ['training_plans', 'user_id'],
  ['workouts', 'user_id'],
  ['chat_messages', 'user_id'],
  ['coach_memory', 'user_id'],
  ['health_profiles', 'user_id'],
  ['training_breaks', 'user_id'],
  ['ai_usage', 'user_id'],
  ['plan_builds', 'user_id'],
  ['subscriptions', 'user_id'],
  ['weekly_reviews', 'user_id'],
  ['plan_weeks', 'user_id'],
  ['daily_checkins', 'user_id'],
  ['runner_prefs', 'user_id'],
  ['push_subscriptions', 'user_id'],
  ['usage_events', 'user_id'],
  ['answer_reports', 'user_id'],
]

/** Stripe statuses that still bill: deleting would leave a charge running. */
const BILLING = new Set(['trialing', 'active', 'past_due', 'unpaid', 'incomplete'])

/**
 * What the request needs before anything is deleted.
 * A password is required once a profile exists. An account with no profile
 * (stopped at signup or at the under-15 step) holds only an e-mail address,
 * so the signed-in session is enough.
 *
 * @param {{hasProfile: boolean, sub: object|null}} state
 * @returns {{needsPassword: boolean, blocked: null|'subscription'}}
 */
export function deletionRequirements({ hasProfile, sub }) {
  const billing = Boolean(sub?.stripe_subscription_id) && BILLING.has(sub?.status) && !sub?.cancel_at_period_end
  return { needsPassword: Boolean(hasProfile), blocked: billing ? 'subscription' : null }
}

export const MESSAGES = {
  password: 'Vpiši geslo, da potrdiš izbris računa.',
  wrongPassword: 'Geslo ni pravilno.',
  subscription: 'Najprej prekliči naročnino v Nastavitvah › Naročnina, nato izbriši račun.',
  failed: 'Računa ni bilo mogoče izbrisati. Poskusi znova čez nekaj minut.',
}

/**
 * Delete the runner and verify nothing is left.
 *
 * @param {object} admin - service-role Supabase client
 * @param {{id: string, email?: string}} user
 * @param {object} opts
 * @param {string} [opts.password]
 * @param {(email: string, password: string) => Promise<boolean>} opts.verifyPassword
 * @returns {Promise<{ok: true}|{ok: false, status: number, code: string, message: string}>}
 */
export async function deleteAccount(admin, user, { password = '', verifyPassword }) {
  const [profile, subRes] = await Promise.all([
    admin.from('users').select('id').eq('id', user.id).maybeSingle(),
    admin.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle(),
  ])
  if (profile.error || subRes.error) return failure(503, 'lookup_failed', MESSAGES.failed)

  const req = deletionRequirements({ hasProfile: Boolean(profile.data), sub: subRes.data ?? null })
  if (req.blocked) return failure(409, 'subscription_active', MESSAGES.subscription)
  if (req.needsPassword) {
    if (!password) return failure(400, 'password_required', MESSAGES.password)
    if (!user.email || !(await verifyPassword(user.email, password))) {
      return failure(403, 'wrong_password', MESSAGES.wrongPassword)
    }
  }

  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) return failure(500, 'delete_failed', MESSAGES.failed)

  const left = await remainingRows(admin, user.id)
  if (left.length) return failure(500, 'rows_left', MESSAGES.failed, { tables: left })
  return { ok: true }
}

/** Tables that still hold a row for this runner (should be none). */
export async function remainingRows(admin, userId) {
  const left = []
  for (const [table, column] of USER_TABLES) {
    const { count, error } = await admin.from(table).select(column, { count: 'exact', head: true }).eq(column, userId)
    if (error && !/does not exist|PGRST205|42P01/.test(`${error.code} ${error.message}`)) left.push(table)
    else if (count) left.push(table)
  }
  return left
}

function failure(status, code, message, extra = {}) {
  return { ok: false, status, code, message, ...extra }
}
