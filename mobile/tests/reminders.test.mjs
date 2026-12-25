import { readFileSync } from 'node:fs'
import { check, summary } from '../../tests/harness.mjs'
import { buildReminders, DEFAULT_REMINDERS, HORIZON_DAYS, toTime } from '../lib/reminders.js'
import { oneAtATime } from '../lib/latest.js'
import { mentionsPayment } from '../lib/neutral.js'

const week = ['easy', 'rest', 'tempo', 'easy', 'rest', 'long', 'rest'].map((type) => ({ type, title: type === 'rest' ? 'Počitek' : 'Lahkoten tek', distance_km: type === 'rest' ? 0 : 6 }))
// Week 1 starts Monday 21 Sep 2026.
const plans = [1, 2, 3].map((n) => ({ week_number: n, created_at: '2026-09-21T10:00:00', plan_json: { days: week } }))
const now = new Date(2026, 8, 22, 6, 0) // Tuesday, a rest day, 06:00
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
const on = { ...DEFAULT_REMINDERS, enabled: true, minute_of_day: 7 * 60 + 30, on_sunday: false }
const make = (over = {}) => buildReminders({ settings: on, plans, now, tz, ...over })
const dates = (list) => list.map((r) => r.date)

check('off until switched on', DEFAULT_REMINDERS.enabled === false && buildReminders({ settings: DEFAULT_REMINDERS, plans, now, tz }).length === 0)
const list = make()
check('something is scheduled', list.length > 0)
check('at the chosen time', list.every((r) => r.at.getHours() === 7 && r.at.getMinutes() === 30))
check('another time is respected', make({ settings: { ...on, minute_of_day: 1085 } }).every((r) => r.at.getHours() === 18 && r.at.getMinutes() === 5))
check('at most one a day, soonest first', new Set(dates(list)).size === list.length && list.every((r, i) => !i || list[i - 1].at < r.at))
check('rest days stay quiet by default', !dates(list).includes('2026-09-22') && !dates(list).includes('2026-09-25'))
check('run days get one', dates(list).includes('2026-09-23'))
check('rest days on request', dates(make({ settings: { ...on, on_rest_days: true } })).includes('2026-09-22'))
check('a time that has passed is not scheduled', !dates(make({ now: new Date(2026, 8, 23, 8, 0) })).includes('2026-09-23'))
check('a logged day is skipped', !dates(make({ runs: [{ date: '2026-09-23', distance: 6, duration: 36, source: 'manual' }] })).includes('2026-09-23'))
const paused = dates(make({ breaks: [{ kind: 'illness', start_date: '2026-09-22', rest_until: '2026-09-24', return_until: '2026-09-30', undone_at: null }] }))
check('a break is skipped', !paused.includes('2026-09-23') && !paused.includes('2026-09-24'))
check('never beyond two weeks (iOS keeps 64)', list.length <= HORIZON_DAYS && list.every((r) => r.at - now < (HORIZON_DAYS + 1) * 864e5))
check('unopened for weeks: it goes quiet', list.length < 9)
check('without a plan no session is invented', make({ plans: [] }).every((r) => r.type === 'comeback'))
check('each has a text and a place to open', list.every((r) => r.title && r.body && r.url.startsWith('/')))
check('no reminder is about paying', list.every((r) => !mentionsPayment(`${r.title} ${r.body}`)))
check('ids are stable, so a new schedule replaces the old', JSON.stringify(make().map((r) => r.id)) === JSON.stringify(list.map((r) => r.id)))
check('time label', toTime(450) === '07:30' && toTime(1050) === '17:30')

// Signing out while a reschedule is still loading (lib/notifications.js).
const jobs = oneAtATime()
let answer
const phone = []
const loading = jobs.add(async (wanted) => { await new Promise((r) => { answer = r }); if (wanted()) phone.push('old runner') })
await Promise.resolve()
jobs.callOff()
answer()
await loading
check('signing out beats a reschedule that is still loading', phone.length === 0)
await jobs.add(async () => { throw new Error('x') }).catch(() => {})
await jobs.add(async (wanted) => { if (wanted()) phone.push('new runner') })
check('the next runner gets theirs, also after a failure', phone.join() === 'new runner')
const source = readFileSync(new URL('../lib/notifications.js', import.meta.url), 'utf8')
check('cancelling calls off what is loading', /function cancelReminders\(\) \{\s+jobs\.callOff\(\)/.test(source))

export const result = summary('reminders')
