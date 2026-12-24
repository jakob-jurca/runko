/**
 * stats — totals for the creator's page (/pregled). Anyone else gets a 404,
 * decided here from subscriptions.creator, which no client can write.
 * Only totals leave the database (creator_stats, migration_v13).
 *
 * Deploy: npx supabase@latest functions deploy stats
 */
// @ts-ignore — resolved by Deno at deploy time.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.110.0'
import { cors, serveWithCors, json, fail, BUSY, UNAVAILABLE } from '../_shared/http.ts'
import { userFromRequest } from '../_shared/access.ts'

serveWithCors(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) return fail(500, UNAVAILABLE, 'server_misconfigured')
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  const user = await userFromRequest(admin, req)
  if (!user) return fail(401, 'Seja je potekla. Prijavi se znova.', 'unauthenticated')
  const { data: sub, error } = await admin.from('subscriptions').select('creator').eq('user_id', user.id).maybeSingle()
  if (error) return fail(503, BUSY, 'lookup_failed')
  if (sub?.creator !== true) return fail(404, 'Strani ni.', 'not_found')
  const stats = await admin.rpc('creator_stats')
  if (stats.error) {
    console.error('stats failed', stats.error.message)
    return fail(503, BUSY, 'stats_failed')
  }
  return json(stats.data)
})
