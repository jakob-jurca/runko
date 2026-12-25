// Account deletion and export (AUDIT S2): every row goes, nothing is missed.
import fs from 'node:fs'
import path from 'node:path'
import { USER_TABLES, deleteAccount, deletionRequirements, remainingRows } from '../supabase/functions/_shared/account-deletion.js'
import { check, summary } from './harness.mjs'

console.log('\n=== S2: account deletion ===')

// --- every table that holds a runner's rows is covered and cascades -------
const sql = fs.readdirSync('supabase').filter((f) => f.endsWith('.sql'))
  .map((f) => fs.readFileSync(path.join('supabase', f), 'utf8')).join('\n').replace(/--[^\n]*/g, '')
const tables = [...sql.matchAll(/create table (?:if not exists )?public\.(\w+)\s*\(([\s\S]*?)\n\);/g)]
const owned = tables.filter(([, , body]) => /references\s+(auth|public)\.users/.test(body))
const listed = new Set(USER_TABLES.map(([name]) => name))
for (const [, name, body] of owned) {
  check(`${name}: listed for deletion`, listed.has(name))
  check(`${name}: references users ON DELETE CASCADE`, /references\s+(auth|public)\.users\s*\(id\)\s*on delete cascade/.test(body))
}
check('public.users itself cascades from auth.users', /id uuid primary key references auth\.users \(id\) on delete cascade/.test(sql))
check('found the owned tables', owned.length >= 10)

// --- an in-memory Supabase with the same cascade ---------------------------
function fakeAdmin(uid, { subscription = null, withProfile = true, failDelete = false } = {}) {
  const db = Object.fromEntries(USER_TABLES.map(([name, col]) => [name, [{ [col]: uid }, { [col]: 'someone-else' }]]))
  if (!withProfile) db.users = db.users.filter((r) => r.id !== uid)
  db.subscriptions = subscription ? [{ user_id: uid, ...subscription }] : []
  const deleted = []
  const admin = {
    db,
    deleted,
    from(table) {
      const rows = db[table]
      const q = {
        _col: null, _val: null, _head: false,
        select(_c, opts) { this._head = Boolean(opts?.head); return this },
        eq(col, val) { this._col = col; this._val = val; return this },
        async maybeSingle() { return { data: rows.find((r) => r[this._col] === this._val) ?? null, error: null } },
        then(resolve) {
          const hit = rows.filter((r) => r[this._col] === this._val)
          resolve({ data: this._head ? null : hit, count: hit.length, error: null })
        },
      }
      return q
    },
    auth: {
      admin: {
        async deleteUser(id) {
          if (failDelete) return { error: { message: 'boom' } }
          deleted.push(id)
          for (const [name, col] of USER_TABLES) db[name] = db[name].filter((r) => r[col] !== id)
          return { error: null }
        },
      },
    },
  }
  return admin
}

const user = { id: 'u1', email: 'a@b.si' }
const goodPw = async (_e, pw) => pw === 'pravilno-geslo'

{
  const admin = fakeAdmin('u1')
  const res = await deleteAccount(admin, user, { password: 'pravilno-geslo', verifyPassword: goodPw })
  check('deletion with the right password succeeds', res.ok === true)
  check('deletion removes every row of the runner', USER_TABLES.every(([name, col]) => !admin.db[name].some((r) => r[col] === 'u1')))
  check("another runner's rows stay", admin.db.workouts.some((r) => r.user_id === 'someone-else'))
  check('nothing reported left over', (await remainingRows(admin, 'u1')).length === 0)
}
{
  const admin = fakeAdmin('u1')
  const res = await deleteAccount(admin, user, { password: 'napacno', verifyPassword: goodPw })
  check('wrong password is refused', !res.ok && res.code === 'wrong_password' && res.status === 403)
  check('wrong password deletes nothing', admin.deleted.length === 0 && admin.db.workouts.some((r) => r.user_id === 'u1'))
  const none = await deleteAccount(admin, user, { verifyPassword: goodPw })
  check('missing password is refused when a profile exists', !none.ok && none.code === 'password_required')
}
{
  const admin = fakeAdmin('u1', { withProfile: false })
  const res = await deleteAccount(admin, user, { verifyPassword: async () => false })
  check('no profile (signup only / under 15): deleted without a password', res.ok === true && admin.deleted[0] === 'u1')
}
{
  const admin = fakeAdmin('u1', { subscription: { stripe_subscription_id: 'sub_1', status: 'active', cancel_at_period_end: false } })
  const res = await deleteAccount(admin, user, { password: 'pravilno-geslo', verifyPassword: goodPw })
  check('a billing Stripe subscription blocks deletion (cancel first)', !res.ok && res.code === 'subscription_active' && admin.deleted.length === 0)
  check('a cancelled subscription does not block', deletionRequirements({ hasProfile: true, sub: { stripe_subscription_id: 'sub_1', status: 'canceled' } }).blocked === null)
}
{
  const admin = fakeAdmin('u1', { failDelete: true })
  const res = await deleteAccount(admin, user, { password: 'pravilno-geslo', verifyPassword: goodPw })
  check('an auth delete failure is reported, not hidden', !res.ok && res.code === 'delete_failed')
}

// --- export covers every client-readable table -----------------------------
const account = fs.readFileSync('src/core/account.js', 'utf8')
for (const name of ['users', 'training_plans', 'workouts', 'chat_messages', 'coach_memory', 'health_profiles', 'training_breaks', 'weekly_reviews', 'answer_reports']) {
  check(`export includes ${name}`, account.includes(`['${name}',`))
}

export default summary('account-deletion')
