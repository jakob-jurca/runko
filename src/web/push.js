/**
 * Web push in this browser: what is possible here, switching on, switching off.
 *
 * iPhone and iPad: only an app opened from the home screen may ask (iOS 16.4+),
 * and only in answer to a tap.
 */
import { callFunction } from '../core/subscription'
import { saveSubscription, dropSubscription, savePrefs } from '../core/habit'

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

/** 'ready' | 'install' (iPhone, not on the home screen yet) | 'denied' | 'none' */
export function pushState() {
  const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (isApple() && !isInstalled()) return 'install'
  if (!able) return 'none'
  return Notification.permission === 'denied' ? 'denied' : 'ready'
}

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const text = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/**
 * Must be called from a tap. Asks for permission first (Safari insists that
 * nothing is awaited before it), then registers this device and saves the
 * choices.
 * @returns {Promise<{ok: true, prefs: object} | {ok: false, reason: 'denied'|'failed'}>}
 */
export async function enablePush(userId, choices) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return { ok: false, reason: 'denied' }
  try {
    const { publicKey } = await callFunction('push', { action: 'key' })
    await navigator.serviceWorker.register('/sw.js')
    const reg = await navigator.serviceWorker.ready
    const key = bytes(publicKey)
    let sub = await reg.pushManager.getSubscription()
    const old = sub?.options?.applicationServerKey
    if (sub && old && text(old) !== publicKey) {
      await sub.unsubscribe()
      sub = null
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    await saveSubscription(userId, { endpoint: sub.endpoint, p256dh: text(sub.getKey('p256dh')), auth: text(sub.getKey('auth')) })
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Ljubljana'
    return { ok: true, prefs: await savePrefs(userId, { ...choices, tz, enabled: true }) }
  } catch (err) {
    console.error('push:', err.message)
    return { ok: false, reason: 'failed' }
  }
}

/** This device stops receiving. Used on sign-out and when reminders go off. */
export async function forgetDevice(userId) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration('/sw.js')
    const sub = await reg?.pushManager?.getSubscription()
    if (!sub) return
    if (userId) await dropSubscription(userId, sub.endpoint)
    await sub.unsubscribe()
  } catch {
    /* nothing registered here */
  }
}
