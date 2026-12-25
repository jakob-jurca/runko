/**
 * Which local notifications to schedule. Pure, tested without a device.
 *
 * Who gets a reminder and what it says is decided by the SAME rules as the web
 * push reminders (supabase/functions/_shared/reminder-rules.js): at most one a
 * day at the chosen time, none once the day's run is logged, none during a
 * break, one friendly line after a week away and then silence. The server asks
 * those rules "now"; the phone asks them for each of the next days in advance,
 * and again after every change (lib/notifications.js).
 */
import { dueReminder } from '../../supabase/functions/_shared/reminder-rules.js'
import { addDaysISO, todayISO } from '../../src/core/dates.js'

/** iOS keeps at most 64 scheduled notifications; two weeks is plenty. */
export const HORIZON_DAYS = 14

export const DEFAULT_REMINDERS = { enabled: false, minute_of_day: 1050, on_run_days: true, on_rest_days: false, on_sunday: true }
export const KINDS = ['on_run_days', 'on_rest_days', 'on_sunday']

export const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Ljubljana'

const at = (iso, minute) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d, Math.floor(minute / 60), minute % 60, 0, 0)
}

/**
 * @returns {{id: string, date: string, at: Date, type: string, title: string, body: string, url: string}[]}
 *   only what is still ahead, soonest first
 */
export function buildReminders({ settings, plans = [], runs = [], breaks = [], now = new Date(), tz = deviceZone(), days = HORIZON_DAYS }) {
  if (!settings?.enabled) return []
  const today = todayISO(now)
  // The app is open now: that is when the runner was last seen.
  const prefs = { ...settings, tz, last_seen_on: today, comeback_sent_on: null }
  const out = []
  for (let i = 0; i < days; i++) {
    const date = addDaysISO(today, i)
    const when = at(date, settings.minute_of_day)
    if (when <= now) continue
    const due = dueReminder({ prefs, plans, runs, breaks, now: when })
    if (!due) continue
    if (due.type === 'comeback') prefs.comeback_sent_on = due.date
    out.push({ id: `runko-${date}`, at: when, ...due })
  }
  return out
}
