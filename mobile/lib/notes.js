/**
 * Small per-runner notes on this phone (the web keeps them in localStorage).
 * Read once at start, then answered from memory, so screens can ask during
 * render without a flash of the wrong state.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'

const PREFIX = 'runko_'
const memory = new Map()

export async function loadNotes() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX))
    for (const [k, v] of await AsyncStorage.multiGet(keys)) if (v !== null) memory.set(k, v)
  } catch {
    /* nothing remembered: every note has a sensible default */
  }
}

export const note = {
  get: (key) => memory.get(key) ?? null,
  set: (key, value) => {
    memory.set(key, String(value))
    AsyncStorage.setItem(key, String(value)).catch(() => {})
  },
  drop: (key) => {
    memory.delete(key)
    AsyncStorage.removeItem(key).catch(() => {})
  },
  keys: () => [...memory.keys()],
}

/** Everything this app has written for a runner, at sign-out and after deletion. */
export async function forgetNotes() {
  const keys = [...memory.keys()]
  memory.clear()
  await AsyncStorage.multiRemove(keys).catch(() => {})
}
