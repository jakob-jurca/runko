/** The stretch between two places as terrain (the web's components/Climb.jsx), as numbers. */
import { PLACES } from '../../src/core/climb.js'

/** Every leg has its own shape, made from the place it leads to. */
export function legPoints(index, W, H) {
  const n = 9
  const rand = (i) => {
    const v = Math.sin((index + 1) * 97.13 + i * 41.7) * 10_000
    return v - Math.floor(v)
  }
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = i / n
    const bump = i === 0 || i === n ? 0 : (rand(i) - 0.5) * 0.2
    return { x: p * W, y: H - (0.08 + 0.78 * Math.max(0, p ** 1.25 + bump)) * H }
  })
}

export const yAt = (pts, x) => {
  const i = Math.max(1, pts.findIndex((p) => p.x >= x))
  const [a, b] = [pts[i - 1], pts[i]]
  return a.y + ((x - a.x) / (b.x - a.x || 1)) * (b.y - a.y)
}

/** Where a height sits between two places. */
export function legOf(height) {
  const index = PLACES.findIndex((p) => p.m > height)
  if (index < 0) return { index: PLACES.length - 1, share: 1 }
  const from = PLACES[index - 1]?.m ?? 0
  return { index, share: (height - from) / (PLACES[index].m - from) }
}

/** Part of the way on one leg, never past its flag. */
export const legShare = (height, index) => {
  const from = PLACES[index - 1]?.m ?? 0
  return Math.min(1, Math.max(0, (height - from) / (PLACES[index].m - from)))
}
