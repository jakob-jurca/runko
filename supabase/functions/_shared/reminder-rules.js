/**
 * reminder-rules.js — who gets a reminder now, and what it says. Plain JS,
 * shared by the reminders function and tests/reminder-rules.test.mjs.
 *
 *   - Only what the runner switched on, at the time they chose, in their zone.
 *   - At most one a day. None once today's run is logged, none during a
 *     reported injury, illness or holiday.
 *   - Not opened for a week: one friendly message, then silence until they
 *     come back. No guilt, no countdowns, nothing about what was missed.
 */
const WINDOW_MIN = 60
const QUIET_AFTER_DAYS = 7
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** { date, minute, weekday (Monday 0) } on the runner's own clock. */
export function localNow(now, tz) {
  let f
  const opts = { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' }
  try {
    f = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: tz })
  } catch {
    f = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'Europe/Ljubljana' })
  }
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute), weekday: DAYS.indexOf(p.weekday) }
}

const ms = (iso) => Date.parse(`${iso}T12:00:00Z`)
export const apart = (a, b) => Math.round((ms(b) - ms(a)) / 86_400_000)

/** The plan's day for a date, or null outside the plan. */
export function planDay(plans, date, tz) {
  if (!plans?.length) return null
  const rows = [...plans].sort((a, b) => a.week_number - b.week_number)
  const made = localNow(new Date(rows[0].created_at), tz)
  const n = apart(made.date, date) + made.weekday
  const row = n < 0 ? null : rows.find((r) => r.week_number === rows[0].week_number + Math.floor(n / 7))
  return row?.plan_json?.days?.[n % 7] ?? null
}

const comma = (n) => String(n).replace('.', ',')
export function sessionLine(day) {
  const size = day.time_based && day.type !== 'race' ? (day.duration_min ? `${Math.round(day.duration_min)} min` : '') : Number(day.distance_km) > 0 ? `${comma(day.trial_km ?? day.distance_km)} km` : ''
  return [day.title, size].filter(Boolean).join(', ')
}

const RUN_BODY = [
  'Kako in v kakšnem tempu, piše v Runku.',
  'Opis treninga te čaka v Runku.',
  'Če danes ni pravi dan, ga v Runku prestaviš na drugega.',
]
const REST_BODY = (next) => (next ? `Naslednji trening: ${next}.` : 'Danes ni treninga. Uživaj v prostem dnevu.')

/**
 * @param {object} o
 * @param {object} o.prefs   runner_prefs row
 * @param {Array} o.plans    training_plans rows
 * @param {Array} o.runs     logged runs of the last days: { date, distance }
 * @param {Array} o.breaks   training_breaks rows
 * @param {Date} o.now
 * @returns {null | {type: string, date: string, title: string, body: string, url: string}}
 */
export function dueReminder({ prefs, plans = [], runs = [], breaks = [], now }) {
  if (!prefs?.enabled) return null
  const { date, minute, weekday } = localNow(now, prefs.tz)
  const late = minute - prefs.minute_of_day
  if (late < 0 || late >= WINDOW_MIN) return null
  if (prefs.last_sent_on && prefs.last_sent_on >= date) return null
  if (breaks.some((b) => !b.undone_at && b.start_date <= date && b.rest_until >= date)) return null

  const message = (type, title, body, url = '/') => ({ type, date, title, body, url })
  const seen = prefs.last_seen_on
  if (seen && apart(seen, date) >= QUIET_AFTER_DAYS) {
    if (prefs.comeback_sent_on && prefs.comeback_sent_on > seen) return null
    return message('comeback', 'Tvoja višina te čaka', 'Vsi metri so še vedno tvoji. Začneš lahko z enim lahkotnim tekom.')
  }
  if (runs.some((r) => r.date === date && Number(r.distance) > 0)) return null

  const day = planDay(plans, date, prefs.tz)
  if (!day) return null
  const after = (n) => new Date(ms(date) + n * 86_400_000).toISOString().slice(0, 10)
  if (day.type !== 'rest') {
    return prefs.on_run_days ? message('run', `Danes: ${sessionLine(day)}`, RUN_BODY[apart('2026-01-01', date) % RUN_BODY.length]) : null
  }
  let next = null
  for (let i = 1; i <= 7 && !next; i++) {
    const d = planDay(plans, after(i), prefs.tz)
    if (d && d.type !== 'rest') next = { day: d, i }
  }
  const nextText = next ? `${next.i === 1 ? 'jutri, ' : ''}${sessionLine(next.day)}` : null
  if (weekday === 6 && prefs.on_sunday) {
    const sessions = [1, 2, 3, 4, 5, 6, 7].map((i) => planDay(plans, after(i), prefs.tz)).filter((d) => d && d.type !== 'rest')
    if (sessions.length) {
      const n = sessions.length
      const word = n === 1 ? 'trening' : n === 2 ? 'treninga' : n < 5 ? 'treningi' : 'treningov'
      return message('week', 'Pred tabo je nov teden', `V načrtu: ${n} ${word}. Najprej ${sessionLine(sessions[0])}.`, '/plan')
    }
  }
  return prefs.on_rest_days ? message('rest', 'Danes počivaš', REST_BODY(nextText)) : null
}
