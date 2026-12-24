/**
 * First-party usage counting: one row per runner, day and event, in our own
 * database. No content, no device, no health data, and off if the runner says so.
 */
import { addUsage, savePrefs } from '../core/habit'
import { todayISO } from '../core/dates'
import { note } from './feel'

const offKey = (id) => `runko_usage_off_${id}`
export const usageOff = (id) => note.get(offKey(id)) === '1'
export const setUsageOff = (id, off) => note.set(offKey(id), off ? '1' : '0')

const sent = new Set()
export function track(userId, event) {
  if (!userId || usageOff(userId)) return
  const key = `${userId}:${todayISO()}:${event}`
  if (sent.has(key)) return
  sent.add(key)
  addUsage(userId, event)
}

/** For the reminders: when the app was last opened. Only for those who use them. */
export async function noteOpened(userId, prefs) {
  if (prefs) setUsageOff(userId, prefs.usage_off)
  track(userId, 'open')
  if (prefs?.enabled && prefs.last_seen_on !== todayISO()) await savePrefs(userId, { last_seen_on: todayISO() }).catch(() => {})
}
