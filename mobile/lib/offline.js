/**
 * The last good copy of what a screen shows, so the app opens in a tunnel or
 * on a trail. Reading only: nothing is written offline and sent later.
 */
import { note } from './notes'

/** No answer at all (offline, timeout), as opposed to a refusal from the server. */
export function isOffline(err) {
  if (!err) return false
  if (err.name === 'AuthRetryableFetchError') return true
  if (err.status || err.code) return false
  return err instanceof TypeError || /network request failed|failed to fetch|networkerror|load failed|timed? ?out|aborted/i.test(String(err.message || '')) || err.status === null
}

const MAX_AGE_MS = 14 * 86_400_000

export function remember(userId, name, value) {
  note.set(`runko_copy_${name}_${userId}`, JSON.stringify({ at: Date.now(), value }))
}

export function recall(userId, name, now = Date.now()) {
  try {
    const row = JSON.parse(note.get(`runko_copy_${name}_${userId}`))
    return row && now - row.at < MAX_AGE_MS ? row.value : null
  } catch {
    return null
  }
}

/** How long a screen waits for the network before it shows the last copy. */
const PATIENCE_MS = 1200

/**
 * Load something and show it; on a slow connection the last copy comes first,
 * and without a connection it stays, marked as old.
 *
 * @param {(value: any, stale: boolean) => void} show  may be called twice
 * @returns {Promise<void>} rejects when there is nothing to show
 */
export async function withCopy(userId, name, load, show) {
  let done = false
  const timer = setTimeout(() => {
    const copy = done ? null : recall(userId, name)
    if (copy) show(copy, false)
  }, PATIENCE_MS)
  try {
    const value = await load()
    done = true
    remember(userId, name, value)
    show(value, false)
  } catch (err) {
    done = true
    const copy = isOffline(err) ? recall(userId, name) : null
    if (!copy) throw err
    show(copy, true)
  } finally {
    clearTimeout(timer)
  }
}
