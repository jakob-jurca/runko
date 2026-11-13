/**
 * delete-account — "Izbriši račun" (AUDIT S2). Immediate and final.
 *
 *   POST { password }  -> { ok: true } once the auth user and every row are gone
 *
 * The password is checked against Supabase Auth when a profile exists; an
 * account without a profile (signup only, or stopped at the under-15 step)
 * holds only an e-mail address and needs only the session. The rules and the
 * check that nothing is left live in _shared/account-deletion.js (tested).
 *
 * Deploy: npx supabase@latest functions deploy delete-account
 */

// @ts-ignore — resolved by Deno at deploy time.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.110.0'
import { cors, serveWithCors, json, fail, UNAVAILABLE } from '../_shared/http.ts'
import { userFromRequest } from '../_shared/access.ts'
// @ts-ignore — plain JS, shared with the tests.
import { deleteAccount } from '../_shared/account-deletion.js'

serveWithCors(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return fail(405, 'Method not allowed.', 'method_not_allowed')

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !serviceKey || !anonKey) {
    console.error('delete-account misconfigured: missing Supabase env')
    return fail(500, UNAVAILABLE, 'server_misconfigured')
  }
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })

  const user = await userFromRequest(admin, req)
  if (!user) return fail(401, 'Seja je potekla. Prijavi se znova.', 'unauthenticated')

  let body: Record<string, unknown> = {}
  try {
    body = (await req.json()) ?? {}
  } catch {
    body = {}
  }

  // A throwaway client: signing in here must not touch any real session.
  const verifyPassword = async (email: string, password: string) => {
    const probe = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await probe.auth.signInWithPassword({ email, password })
    if (error || data?.user?.id !== user.id) return false
    await probe.auth.signOut({ scope: 'local' }).catch(() => {})
    return true
  }

  const result = await deleteAccount(admin, user, {
    password: typeof body.password === 'string' ? body.password.slice(0, 200) : '',
    verifyPassword,
  })
  if (!result.ok) {
    if (result.status >= 500) console.error('delete-account failed', result.code)
    return fail(result.status, result.message, result.code)
  }
  return json({ ok: true })
})
