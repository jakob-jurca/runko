/**
 * reminders — every 15 minutes (pg_cron, migration_v13), send the web push
 * reminders that are due. The rules and words: _shared/reminder-rules.js.
 *
 * Never called by the app. Deployed without JWT verification; it checks the
 * cron secret kept in app_keys instead.
 *
 * Deploy: npx supabase@latest functions deploy reminders --no-verify-jwt
 */
// @ts-ignore — resolved by Deno at deploy time.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.110.0'
import { vapidKeys } from '../_shared/vapid.ts'
// @ts-ignore — plain JS, shared with the tests.
import { dueReminder, localNow } from '../_shared/reminder-rules.js'
// @ts-ignore — plain JS, shared with the tests.
import { fromScheduler } from '../_shared/cron-secret.js'
// @ts-ignore — plain JS, shared with the tests.
import { sendPush } from '../_shared/webpush.js'

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const PAGE = 500

Deno.serve(async (req: Request) => {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: secret } = await admin.from('app_keys').select('value').eq('name', 'cron_secret').maybeSingle()
  if (!(await fromScheduler(req, secret?.value))) return reply(401, { error: 'unauthorized' })

  const now = new Date()
  const since = new Date(now.getTime() - 3 * 86_400_000).toISOString().slice(0, 10)
  let sent = 0
  let checked = 0
  for (let from = 0; ; from += PAGE) {
    const { data: all, error } = await admin.from('runner_prefs').select('*').eq('enabled', true).order('user_id').range(from, from + PAGE - 1)
    if (error) {
      console.error('reminders: lookup failed', error.message)
      return reply(500, { error: 'lookup failed' })
    }
    // The clock first: almost nobody is due at any given moment.
    const near = (all ?? []).filter((p: Record<string, number & string>) => {
      const late = localNow(now, p.tz).minute - p.minute_of_day
      return late >= 0 && late < 60
    })
    checked += near.length
    for (const prefs of near) {
      try {
        const id = prefs.user_id
        const [plans, runs, breaks, subs] = await Promise.all([
          admin.from('training_plans').select('week_number, plan_json, created_at').eq('user_id', id).order('week_number'),
          admin.from('workouts').select('date, distance').eq('user_id', id).gte('date', since),
          admin.from('training_breaks').select('start_date, rest_until, undone_at').eq('user_id', id).is('undone_at', null).gte('rest_until', since),
          admin.from('push_subscriptions').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(5),
        ])
        if (plans.error || runs.error || breaks.error || subs.error || !subs.data?.length) continue
        const due = dueReminder({ prefs, plans: plans.data, runs: runs.data, breaks: breaks.data, now })
        if (!due) continue
        // Claim the day before sending: an overlapping run finds it taken.
        const patch = { last_sent_on: due.date, ...(due.type === 'comeback' ? { comeback_sent_on: due.date } : {}) }
        const claim = await admin.from('runner_prefs').update(patch).eq('user_id', id)
          .or(`last_sent_on.is.null,last_sent_on.lt.${due.date}`).select('user_id')
        if (claim.error || !claim.data?.length) continue
        const keys = await vapidKeys(admin)
        for (const sub of subs.data) {
          const result = await sendPush(sub, { title: due.title, body: due.body, url: due.url }, keys)
          if (result === 'sent') sent++
          if (result === 'gone') await admin.from('push_subscriptions').delete().eq('user_id', id).eq('endpoint', sub.endpoint)
        }
      } catch (err) {
        console.error('reminders: one runner failed', (err as Error).message)
      }
    }
    if ((all ?? []).length < PAGE) break
  }
  return reply(200, { checked, sent })
})
