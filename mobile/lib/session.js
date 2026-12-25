/** The words around a planned session, shared by several screens. */
import { t } from '../../src/core/strings.js'
import { weekdayLongSl } from '../../src/core/dates.js'
import { daysBetween } from '../../src/core/journey.js'

const comma = (n) => String(n).replace('.', ',')

function distanceOf(day) {
  if (!(day.distance_km > 0)) return null
  return `${day.time_based && day.type !== 'race' ? '~' : ''}${comma(day.distance_km)} km`
}
function timeOf(day) {
  if (day.duration_range) return `${day.duration_range.min}-${day.duration_range.max} min`
  return day.duration_min ? `${day.duration_min} min` : null
}

/** The one or two figures that say how big a session is, minutes first when it is run by the clock. */
export function sessionSize(day) {
  const list = day.time_based && day.type !== 'race' ? [timeOf(day)] : [distanceOf(day), timeOf(day)]
  return list.filter(Boolean)
}

const lower = (s = '') => s.charAt(0).toLowerCase() + s.slice(1)

/** "v nedeljo" would need declension, so the day's name or how far away it is. */
export const whenOf = (day, today) => {
  const n = daysBetween(today, day.date)
  return n === 1 ? t.journey.inDays(1) : n < 7 ? weekdayLongSl(day.date) : t.journey.inDays(n)
}
export const nextUp = (day, today) =>
  t.today.nextUp(whenOf(day, today), [lower(day.title), sessionSize(day)[0]].filter(Boolean).join(', '))

export const milestoneText = (m, isRace) =>
  m.kind === 'test' ? t.journey.test(m.km) : m.kind === 'first' ? t.journey.first(m.km) : isRace ? t.journey.race(m.km) : t.journey.goalDay(m.km)
