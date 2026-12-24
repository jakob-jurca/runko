/** Small physical responses: vibration and counting numbers. Web only. */
import { useEffect, useRef, useState } from 'react'

export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

const PATTERNS = { tap: 8, done: [14, 40, 22], big: [18, 50, 18, 50, 40] }
/** A short vibration where the phone supports it (Android); nothing elsewhere. */
export function buzz(kind = 'tap') {
  if (reducedMotion()) return
  try {
    navigator.vibrate?.(PATTERNS[kind])
  } catch {
    /* not supported */
  }
}

/** A number travelling from `from` to `to` once; the end value at once with reduced motion. */
export function useTravel(from, to, { ms = 1400, delay = 0 } = {}) {
  const [value, setValue] = useState(() => (reducedMotion() ? to : from))
  const start = useRef(from)
  useEffect(() => {
    if (reducedMotion() || start.current === to) {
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

/** Per-runner notes on this device; quiet when storage is blocked. */
export const note = {
  get: (key) => { try { return localStorage.getItem(key) } catch { return null } },
  set: (key, value) => { try { localStorage.setItem(key, String(value)) } catch { /* private mode */ } },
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
