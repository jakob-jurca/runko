/** Small physical responses: haptics, counting numbers. The phone's version of src/web/feel.js. */
import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'
import * as Haptics from 'expo-haptics'

let reduced = false
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { reduced = Boolean(v) }).catch(() => {})
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => { reduced = Boolean(v) })
export const reducedMotion = () => reduced

export function useReducedMotion() {
  const [on, setOn] = useState(reduced)
  useEffect(() => {
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setOn(Boolean(v))).catch(() => {})
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setOn(Boolean(v)))
    return () => {
      alive = false
      sub?.remove?.()
    }
  }, [])
  return on
}

/** A short tap in the hand. The phone's own haptics setting decides whether it is felt. */
export function buzz(kind = 'tap') {
  if (Platform.OS === 'web') return
  const go = kind === 'tap'
    ? Haptics.selectionAsync()
    : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  go.catch(() => {})
}

/** A number travelling from `from` to `to` once; the end value at once with reduced motion. */
export function useTravel(from, to, { ms = 1400, delay = 0 } = {}) {
  const [value, setValue] = useState(() => (reduced ? to : from))
  const start = useRef(from)
  useEffect(() => {
    if (reduced || start.current === to) {
      setValue(to)
      return
    }
    let frame
    let began = null
    const origin = start.current
    const step = (now) => {
      began ??= now + delay
      const p = Math.min(1, Math.max(0, (now - began) / ms))
      setValue(origin + (to - origin) * (1 - (1 - p) ** 4))
      if (p < 1) frame = requestAnimationFrame(step)
      else start.current = to
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [to, ms, delay])
  return value
}

/** 27.5 -> "27:30", whole minutes as "27 min". */
export const clock = (min) => {
  const total = Math.round(Number(min) * 60)
  const s = total % 60
  const m = Math.floor(total / 60)
  const h = Math.floor(m / 60)
  if (h) return `${h}:${String(m % 60).padStart(2, '0')}${s ? `:${String(s).padStart(2, '0')}` : ''} h`
  return s ? `${m}:${String(s).padStart(2, '0')}` : `${m} min`
}
