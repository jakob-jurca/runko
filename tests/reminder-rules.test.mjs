// Reminders: the runner's time, at most one a day, silence when it is right.
import fs from 'node:fs'
import { dueReminder, localNow, planDay, sessionLine } from '../supabase/functions/_shared/reminder-rules.js'
import { fromScheduler } from '../supabase/functions/_shared/cron-secret.js'
import { check, summary } from './harness.mjs'

console.log('\n=== Reminders ===')
const T = { R: 'rest', E: 'easy', L: 'long' }
const week = (s) => s.split('').map((c) => ({ type: T[c], title: { R: 'Počitek', E: 'Lahkoten tek', L: 'Dolgi tek' }[c], distance_km: { R: 0, E: 5, L: 10.5 }[c] }))
const plans = [1, 2, 3].map((n) => ({ week_number: n, created_at: '2027-01-04T09:00:00Z', plan_json: { days: week('RERERLR') } }))
const prefs = { enabled: true, minute_of_day: 18 * 60, on_run_days: true, on_rest_days: false, on_sunday: true, tz: 'Europe/Ljubljana', last_seen_on: '2027-01-05' }
const at = (iso, o = {}) => dueReminder({ prefs: { ...prefs, ...o.prefs }, plans: o.plans ?? plans, runs: o.runs, breaks: o.breaks, now: new Date(iso) })

check('a run day at the chosen time', at('2027-01-05T17:00:00Z')?.title === 'Danes: Lahkoten tek, 5 km')
check('not before, not an hour later', !at('2027-01-05T16:59:00Z') && !at('2027-01-05T18:00:00Z'))
check('a late cron still gets it out', at('2027-01-05T17:40:00Z')?.type === 'run')
check('off means off', !at('2027-01-05T17:00:00Z', { prefs: { enabled: false } }) && !at('2027-01-05T17:00:00Z', { prefs: { on_run_days: false } }))
check('once a day', !at('2027-01-05T17:15:00Z', { prefs: { last_sent_on: '2027-01-05' } }))
check('not when the run is already logged', !at('2027-01-05T17:00:00Z', { runs: [{ date: '2027-01-05', distance: 5 }] }))
check('not during a break', !at('2027-01-05T17:00:00Z', { breaks: [{ start_date: '2027-01-04', rest_until: '2027-01-08' }] }))
check('an undone break does not silence', Boolean(at('2027-01-05T17:00:00Z', { breaks: [{ start_date: '2027-01-04', rest_until: '2027-01-08', undone_at: 'x' }] })))
check('a rest day only if asked for', !at('2027-01-06T17:00:00Z') && at('2027-01-06T17:00:00Z', { prefs: { on_rest_days: true } })?.body === 'Naslednji trening: jutri, Lahkoten tek, 5 km.')
check('Sunday looks at the week ahead', at('2027-01-10T17:00:00Z')?.type === 'week' && /3 treningi/.test(at('2027-01-10T17:00:00Z').body))
const ny = { tz: 'America/New_York', minute_of_day: 7 * 60 }
check('another time zone gets its own 7:00', !at('2027-01-05T06:00:00Z', { prefs: ny }) && at('2027-01-05T12:00:00Z', { prefs: ny })?.type === 'run')
check('summer time: 18:00 stays 18:00', localNow(new Date('2027-03-28T16:00:00Z'), 'Europe/Ljubljana').minute === 1080 && localNow(new Date('2027-03-27T17:00:00Z'), 'Europe/Ljubljana').minute === 1080)
check('an unknown zone falls back to Ljubljana', localNow(new Date('2027-01-05T17:00:00Z'), 'Mars/Base').minute === 1080)
const gone = { last_seen_on: '2027-01-05' }
check('a week away: one message', at('2027-01-14T17:00:00Z', { prefs: gone })?.type === 'comeback')
check('... then silence', !at('2027-01-16T17:00:00Z', { prefs: { ...gone, comeback_sent_on: '2027-01-14', last_sent_on: '2027-01-14' } }))
check('... until they have been back', at('2027-01-16T17:00:00Z', { prefs: { last_seen_on: '2027-01-15', comeback_sent_on: '2027-01-14' } })?.type === 'run')
check('nothing after the plan ends', !at('2027-02-02T17:00:00Z', { prefs: { last_seen_on: '2027-02-01' } }))
check('plan days line up', planDay(plans, '2027-01-09', 'Europe/Ljubljana').type === 'long' && planDay(plans, '2027-01-03', 'Europe/Ljubljana') === null)
check('decimal comma', sessionLine(week('L')[0]) === 'Dolgi tek, 10,5 km')
const words = fs.readFileSync('supabase/functions/_shared/reminder-rules.js', 'utf8')
check('no guilt, no urgency', !/(izgubi|zamudi|zadnja priložnost|razočara|pogrešam|še danes|!')/i.test(words))

const sql = fs.readFileSync('supabase/migration_v13.sql', 'utf8')
check('reminders are off until switched on', /enabled boolean not null default false/.test(sql))
check('plan_weeks cannot be written by a client', /revoke insert, update, delete on public\.plan_weeks from anon, authenticated/.test(sql))
check('creator_stats is for the service role only', /revoke all on function public\.creator_stats\(\) from public, anon, authenticated/.test(sql))
check('the stats function checks the creator before it reads', (() => { const s = fs.readFileSync('supabase/functions/stats/index.ts', 'utf8'); return s.indexOf('creator !== true') < s.indexOf("rpc('creator_stats')") })())
check('the check-in stores no answer about the body', /kind in \('here', 'rest'\)/.test(sql))

console.log('\n=== Only the scheduler, only additions ===')
const secret = 'a1'.repeat(32)
const call = (auth, stored = secret, method = 'POST') => fromScheduler(new Request('https://x.test', { method, headers: auth ? { Authorization: auth } : {} }), stored)
check('the right secret passes', await call(`Bearer ${secret}`))
check('none, wrong, partial, longer and bare secrets are refused', !(await Promise.all([call(null), call('Bearer wrong'), call(`Bearer ${secret.slice(1)}`), call(`Bearer ${secret}0`), call(secret), call('Bearer ')])).some(Boolean))
check('no stored secret, an empty or a short one refuses everybody', !(await Promise.all([call('Bearer undefined', undefined), call('Bearer ', ''), call('Bearer short', 'short')])).some(Boolean))
check('GET is refused', !(await call(`Bearer ${secret}`, secret, 'GET')))
const reminders = fs.readFileSync('supabase/functions/reminders/index.ts', 'utf8')
check('reminders asks before it reads anything about runners', reminders.indexOf('fromScheduler(req') < reminders.indexOf("from('runner_prefs')"))
const code = sql.replace(/--.*$/gm, '')
check('migration v13 drops, replaces and unschedules nothing', !/\b(drop|truncate|unschedule)\b|or replace|alter policy|disable row/i.test(code))
check('its only top-level delete is the new counts, inside their own function', (code.match(/delete from/gi) || []).length === 1 && /delete from public\.usage_events/.test(code))
check('it is one transaction', /^\s*begin;/.test(code) && /commit;\s*$/.test(code))

export default summary('reminder-rules')
