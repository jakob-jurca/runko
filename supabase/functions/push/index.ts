/**
 * push — what the browser needs to receive reminders.
 *
 *   POST { action: 'key' }   -> { publicKey }   the server's VAPID public key
 *   POST { action: 'test' }  -> { sent }        one sample to the caller's own devices
 *
 * Subscriptions and choices are the runner's own rows (push_subscriptions,
 * runner_prefs), written by the app under RLS. Sending is `reminders`.
 *
 * Deploy: npx supabase@latest functions deploy push
 */
// @ts-ignore — resolved by Deno at deploy time.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.110.0'
import { cors, serveWithCors, json, fail, BUSY, UNAVAILABLE } from '../_shared/http.ts'
import { userFromRequest } from '../_shared/access.ts'
import { vapidKeys } from '../_shared/vapid.ts'
// @ts-ignore — plain JS, shared with the tests.
import { sendPush } from '../_shared/webpush.js'

/** One sample every half minute per runner is plenty. */
const lastTest = new Map<string, number>()

serveWithCors(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return fail(405, 'Method not allowed.', 'method_not_allowed')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) return fail(500, UNAVAILABLE, 'server_misconfigured')
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })

  const user = await userFromRequest(admin, req)
  if (!user) return fail(401, 'Seja je potekla. Prijavi se znova.', 'unauthenticated')
  const body = await req.json().catch(() => ({}))

  try {
    const keys = await vapidKeys(admin)
    if (body?.action === 'key') return json({ publicKey: keys.publicKey })
    if (body?.action === 'test') {
      if (Date.now() - (lastTest.get(user.id) ?? 0) < 30_000) return fail(429, 'Poskusno obvestilo je že na poti.', 'too_soon')
      lastTest.set(user.id, Date.now())
      const { data: subs } = await admin.from('push_subscriptions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(5)
      let sent = 0
      for (const sub of subs ?? []) {
        const result = await sendPush(sub, { title: 'Opomniki delujejo', body: 'Takole bo videti obvestilo ob uri, ki jo izbereš.', url: '/' }, keys)
        if (result === 'sent') sent++
        if (result === 'gone') await admin.from('push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', sub.endpoint)
      }
      return json({ sent })
    }
    return fail(400, 'Neznana zahteva.', 'bad_action')
  } catch (err) {
    console.error('push failed', (err as Error).message)
    return fail(503, BUSY, 'push_failed')
  }
})
