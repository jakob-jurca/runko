import { Linking, Platform } from 'react-native'
import { t } from '../../src/core/strings'
import { getPlans, getWorkouts, getActiveBreak } from '../../src/core/db'
import { addDaysISO, todayISO } from '../../src/core/dates'
import { buildReminders, DEFAULT_REMINDERS } from './reminders'
import { oneAtATime } from './latest'
import { note } from './notes'

/**
 * Local notifications: scheduled on the phone, no server, no push token. The
 * choices live on the phone too, apart from the web's push reminders, so
 * turning these on never switches on the other.
 *
 * Every function is quiet where notifications do not exist (the browser
 * preview, a build without the native module).
 */
const SETTINGS_KEY = 'runko_reminders_v2'
const CHANNEL = 'reminders'

let module = null
function native() {
  if (Platform.OS === 'web') return null
  if (module) return module
  try {
    module = require('expo-notifications')
    module.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    })
  } catch (err) {
    console.warn('[reminders] notifications unavailable:', err?.message)
    module = null
  }
  return module
}

export const remindersPossible = () => native() !== null

export function loadReminderSettings() {
  try {
    return { ...DEFAULT_REMINDERS, ...(JSON.parse(note.get(SETTINGS_KEY)) || {}) }
  } catch {
    return { ...DEFAULT_REMINDERS }
  }
}
export const saveReminderSettings = (settings) => note.set(SETTINGS_KEY, JSON.stringify(settings))

/** Asks the phone; only ever called from a tap. @returns {Promise<'granted'|'denied'|'unavailable'>} */
export async function askPermission() {
  const N = native()
  if (!N) return 'unavailable'
  try {
    // Android 13+ shows its question only once a channel exists.
    if (Platform.OS === 'android') await N.setNotificationChannelAsync(CHANNEL, { name: t.push.title, importance: N.AndroidImportance.DEFAULT })
    if ((await N.getPermissionsAsync()).granted) return 'granted'
    return (await N.requestPermissionsAsync()).granted ? 'granted' : 'denied'
  } catch {
    return 'unavailable'
  }
}

export async function permissionGranted() {
  try {
    return Boolean((await native()?.getPermissionsAsync())?.granted)
  } catch {
    return false
  }
}

export const openPhoneSettings = () => Linking.openSettings().catch(() => {})

const jobs = oneAtATime()

async function clearScheduled() {
  try {
    await native()?.cancelAllScheduledNotificationsAsync()
  } catch {
    /* nothing scheduled */
  }
}

/** Nothing stays scheduled, not even by a syncReminders that is still loading. */
export function cancelReminders() {
  jobs.callOff()
  return clearScheduled()
}

/**
 * Replace everything scheduled with what the plan, the log and the breaks say
 * for the next two weeks. Called after every change that could matter; calls
 * wait for each other, so two at once cannot schedule a day twice.
 *
 * @param {{plans?: Array, runs?: Array, breaks?: Array}} [data]  read when not given
 * @returns {Promise<number>} how many are scheduled
 */
export function syncReminders(userId, data = {}) {
  return jobs.add(async (wanted) => {
    const N = native()
    if (!N || !userId || !wanted()) return 0
    const settings = loadReminderSettings()
    if (!settings.enabled || !(await permissionGranted())) {
      await clearScheduled()
      return 0
    }
    const [plans, runs, breaks] = await Promise.all([
      data.plans ?? getPlans(userId),
      data.runs ?? getWorkouts(userId, { since: addDaysISO(todayISO(), -2) }),
      data.breaks ?? getActiveBreak(userId).then((b) => (b ? [b] : [])),
    ])
    const list = buildReminders({ settings, plans, runs, breaks })
    if (!wanted()) return 0
    await clearScheduled()
    for (const r of list) {
      if (!wanted()) break
      await N.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { url: r.url } },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
      })
    }
    if (wanted()) return list.length
    await clearScheduled() // called off while the last one was being written
    return 0
  }).catch((err) => {
    console.warn('[reminders] scheduling failed:', err?.message)
    return 0
  })
}

/** Where a tapped reminder leads, for a cold and a warm start. */
export function onReminderTap(go) {
  const N = native()
  if (!N) return () => {}
  const open = (response) => {
    const url = response?.notification?.request?.content?.data?.url
    if (url === '/' || url === '/plan') go(url)
  }
  try {
    open(N.getLastNotificationResponse?.())
    N.clearLastNotificationResponse?.()
  } catch {
    /* no tap to follow */
  }
  const sub = N.addNotificationResponseReceivedListener(open)
  return () => sub.remove()
}
