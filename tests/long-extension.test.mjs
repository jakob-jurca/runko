/**
 * The long run past three hours (core/planning/long-extension.js): the owner's
 * rule of 2026-12-23. Three hours by default; 3.5 with walk breaks, at most
 * twice, never in the last three weeks, only after a pain-free 3-hour run.
 */
import { RUNNERS } from './quality/runners.mjs'
import { planFor } from './quality/print.mjs'
import { extensionOffer, answerExtension, withdrawExtension, runWalkKm, EXTENSION } from '../src/core/planning/long-extension.js'
import { repaceWeeks } from '../src/core/planning/adapt.js'
import { applyHealthBreak } from '../src/core/health-break.js'
import { addDaysISO } from '../src/core/dates.js'
import { check, summary } from './harness.mjs'

console.log('\n=== LONG RUN PAST THREE HOURS ===')
const START = '2026-09-21'
const rowsOf = (id) => {
  const p = planFor(RUNNERS.find((r) => r.id === id))
  return p.weeks.map((w) => ({ week_number: w.week_number, plan_json: { ...w, paces: p.skeleton.paces, vdot: p.skeleton.vdot, target_distance_km: p.skeleton.target_distance_km } }))
}
const days = (rows, key) => rows.flatMap((r) => r.plan_json.days.filter((d) => d[key]).map((d) => ({ ...d, week: r.week_number })))
const slow = rowsOf('mar-24w-slow')
const options = days(slow, 'long_option')
check('every plan is built at three hours at most', RUNNERS.every((r) => planFor(r).weeks.every((w) => w.days.every((d) => d.type !== 'long' || d.time_based || d.duration_min <= 185))))
check('a slow marathoner gets one or two runs that may grow', options.length >= 1 && options.length <= 2, String(options.length))
check('none of them in the last three weeks', options.every((d) => d.week <= slow.length - 3))
const firstMax = slow.find((r) => r.plan_json.days.some((d) => d.type === 'long' && d.duration_min >= EXTENSION.provedMin))
check('a three-hour run comes before them', firstMax && firstMax.week_number < options[0].week)
for (const id of ['mar-18w-advanced', 'half-52w-2d', '10k-12w-novice', 'against-advice-mar']) check(`${id}: nothing to extend`, !days(rowsOf(id), 'long_option').length)
check('the intro explains the limit', /tri ure na nogah/.test(planFor(RUNNERS.find((r) => r.id === 'mar-24w-slow')).planning.explain.intro))

const week = firstMax.week_number
const run = { date: addDaysISO(START, week * 7 - 1), distance: 22, duration: 178 }
const ask = (over = {}) => extensionOffer({ plans: slow, workouts: [run], currentWeek: week, planStart: START, ...over })
check('asks after a three-hour run', ask()?.weeks.length === options.length)
check('not before it', !ask({ workouts: [{ ...run, duration: 150 }] }) && !ask({ workouts: [] }))
check('not for a run from before the plan', !ask({ workouts: [{ ...run, date: '2026-08-01' }] }))
check('not during a break', !ask({ resting: true }))
check('not when only the last weeks are left', !ask({ currentWeek: slow.length - 3 }))

const merge = (rows, changed) => rows.map((r) => changed.find((c) => c.week_number === r.week_number) ?? r)
const yes = merge(slow, answerExtension(slow, { weeks: ask().weeks, painFree: true, age: 52 }))
const grown = days(yes, 'extended')
check('pain-free: the runs grow', grown.length === options.length && grown.every((d) => d.distance_km > slow[d.week - 1].plan_json.days.find((x) => x.type === 'long').distance_km))
check('never past 3.5 hours', grown.every((d) => d.duration_min <= 210 && d.duration_range.max <= 210), grown.map((d) => d.duration_min).join())
check('always with walk breaks', grown.every((d) => d.kind === 'long_walk_max' && /1 minuto hoje/.test(d.how)))
check('never more than 10% past the last four weeks', grown.every((d) => {
  const before = yes.slice(Math.max(0, d.week - 5), d.week - 1).flatMap((r) => r.plan_json.days).filter((x) => x.type !== 'race').map((x) => x.distance_km || 0)
  return d.distance_km <= Math.floor(Math.max(...before) * 1.1)
}))
check('the week total follows', grown.every((d) => yes[d.week - 1].plan_json.target_volume_km === yes[d.week - 1].plan_json.days.reduce((s, x) => s + (x.distance_km || 0), 0)))
check('asked once', !extensionOffer({ plans: yes, workouts: [run], currentWeek: week, planStart: START }))
const four = slow.map((r) => ({ ...r, plan_json: { ...r.plan_json, days: r.plan_json.days.map((d) => (d.type === 'long' ? { ...d, long_option: true } : d)) } }))
check('never more than twice, whatever is marked', days(merge(four, answerExtension(four, { weeks: four.slice(10, 21).map((r) => r.week_number), painFree: true })), 'extended').length <= 2)

const no = merge(slow, answerExtension(slow, { weeks: ask().weeks, painFree: false }))
check('with pain nothing grows and nobody asks again', !days(no, 'extended').length && !days(no, 'long_option').length && no.every((r, i) => r.plan_json.target_volume_km === slow[i].plan_json.target_volume_km))

const slower = repaceWeeks(yes, { fromWeek: week + 1, distanceKm: 10, minutes: 72, age: 52 })
check('slower paces keep it inside 3.5 hours', Boolean(slower) && days(slower.changed, 'extended').every((d) => d.duration_min <= 210))
const dated = yes.map((r) => ({ ...r, start: addDaysISO(START, (r.week_number - 1) * 7) }))
const broken = applyHealthBreak({ weeks: dated, kind: 'injury', days: 3, startDate: addDaysISO(START, week * 7), age: 52 })
check('an injury takes it back to three hours', !days(merge(yes, broken.changed), 'extended').length)
check('and the later weeks are not marked as a break', broken.changed.filter((c) => addDaysISO(START, (c.week_number - 1) * 7) > broken.window.returnUntil).every((c) => !c.plan_json.health_break))
check('an ordinary week is left alone', withdrawExtension(slow[0].plan_json) === null)
check('run-walk covers less than running', runWalkKm(8) < 210 / 8)

export default summary('long run past three hours')
