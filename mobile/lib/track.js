/**
 * First-party usage counting, the same rows as the web (src/web/track.js):
 * one per runner, day and event, in our own database. No content, no device,
 * no health data, and off if the runner says so.
 */
import { addUsage, getPrefs, savePrefs } from '../../src/core/habit'
import { todayISO } from '../../src/core/dates'
import { note } from './notes'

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

/** The day counts as used; web reminders learn when the runner was last seen. */
export async function noteOpened(userId) {
  try {
    const prefs = await getPrefs(userId)
    if (prefs) setUsageOff(userId, prefs.usage_off)
    track(userId, 'open')
    if (prefs?.enabled && prefs.last_seen_on !== todayISO()) await savePrefs(userId, { last_seen_on: todayISO() })
  } catch {
    /* counting never gets in the way */
  }
}
