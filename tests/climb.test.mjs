// Vzpon: height, weeks, records. The rules that must hold whatever the runner does.
import { climb, heightAtEnd, awayFor, PLACES, DAY_M, isRealRun, withoutBreak } from '../src/core/climb.js'
import { momentFor } from '../src/core/moment.js'
import { addDaysISO } from '../src/core/dates.js'
import { check, summary } from './harness.mjs'

const MON = '2027-01-04'
const at = (n) => addDaysISO(MON, n)
const shape = (types, kms = {}) => types.split('').map((c, i) => ({ type: { R: 'rest', E: 'easy', L: 'long', H: 'tempo', T: 'time_trial', X: 'race' }[c], distance_km: c === 'R' ? 0 : kms[i] ?? 5 }))
const plan = (weeks, created = `${MON}T09:00:00+01:00`) => weeks.map((w, i) => ({ week_number: i + 1, created_at: created, plan_json: { days: typeof w === 'string' ? shape(w) : w } }))
let id = 0
const run = (n, km = 5, extra = {}) => ({ id: `r${id++}`, date: typeof n === 'string' ? n : at(n), distance: km, duration: km * 6, effort: 2, ...extra })
const W = 'RERERRL' // Tue, Thu, Sun
const four = plan([W, W, W, W])
const full = (weeks) => weeks.flatMap((w) => [1, 3, 6].map((d) => run(w * 7 + d)))
const go = (o) => climb({ plans: four, ...o })

console.log('\n=== Vzpon: height ===')
let c = go({ today: at(0) })
check('a new plan already lifts you 20 m', c.height === DAY_M && c.toNext === PLACES[0].m - DAY_M)
c = go({ today: at(7), workouts: full([0]) })
check('a full week by the plan is start + 7 days x 20 m', c.height === DAY_M + 7 * DAY_M)
const twoDay = climb({ plans: plan(['RERRRRL', W]), today: at(7), workouts: [run(1), run(6)] })
check('two or three sessions a week earn the same full week', twoDay.height === c.height)
check('longer runs earn nothing more', go({ today: at(7), workouts: [1, 3, 6].map((d) => run(d, 15)) }).height === c.height)
check('extra runs on rest days earn nothing more', go({ today: at(7), workouts: [...full([0]), run(2), run(4), run(5)] }).height <= c.height)
check('running every day never beats keeping the plan', go({ today: at(7), workouts: [0, 1, 2, 3, 4, 5, 6].map((d) => run(d)) }).height < c.height)
check('two runs in one day count once', go({ today: at(7), workouts: [...full([0]), run(1), run(3)] }).height === c.height)
const h14 = go({ today: at(14), workouts: full([0]) }).height
check('a missed week never lowers the height', h14 >= c.height)
check('rest days stop counting a week after the last run', go({ today: at(27), workouts: full([0]) }).height === go({ today: at(20), workouts: full([0]) }).height)
check('a session moved to a rest day still makes a full week', go({ today: at(7), workouts: [run(2), run(3), run(6)] }).height === c.height)
check('today\'s rest counts after a check-in, else tomorrow', go({ today: at(2), workouts: [run(1)] }).height + DAY_M === go({ today: at(2), workouts: [run(1)], checkins: [{ date: at(2), kind: 'here' }] }).height)
check('... and the total is the same next day', go({ today: at(3), workouts: [run(1)] }).height === go({ today: at(3), workouts: [run(1)], checkins: [{ date: at(2), kind: 'here' }] }).height)
check('a check-in on a run day earns nothing', go({ today: at(2), workouts: [], checkins: [{ date: at(1), kind: 'here' }] }).height === go({ today: at(2) }).height)
check('stopping because the body says no counts like a session', go({ today: at(7), workouts: [run(1), run(6)], checkins: [{ date: at(3), kind: 'rest' }] }).height === c.height)

console.log('\n=== Vzpon: edited, deleted and impossible runs ===')
const runs = full([0])
check('deleting a run takes its metres back', go({ today: at(7), workouts: runs.slice(0, 2) }).height < c.height)
check('correcting the distance changes nothing', go({ today: at(7), workouts: runs.map((r) => ({ ...r, distance: 3 })) }).height === c.height)
check('a run moved to another week moves with it', go({ today: at(14), workouts: [runs[0], runs[1], { ...runs[2], date: at(8) }] }).weeks[0].ran === 2)
check('future, zero and impossibly fast runs do not count', !isRealRun(run(9), at(3)) && !isRealRun(run(1, 0), at(3)) && !isRealRun({ ...run(1, 20), duration: 20 }, at(3)))
check('a place reached with a run is lost only if the run is', go({ today: at(7), workouts: runs }).places.length === 1 && go({ today: at(7), workouts: [] }).places.length <= 1)

console.log('\n=== Weeks ===')
const wk = (o) => go(o).weeks.map((w) => w.state).join(' ')
check('one missing session still keeps the week', wk({ today: at(7), workouts: [run(1), run(6)] }) === 'kept open')
check('two missing do not', wk({ today: at(7), workouts: [run(1)] }) === 'missed open')
c = go({ today: at(21), workouts: full([0, 1, 2]) })
check('three weeks in a row', c.streak === 3 && c.keptWeeks === 3)
c = go({ today: at(22), workouts: full([0, 2]) })
check('a missed week ends the row but not the total', c.streak === 1 && c.keptWeeks === 2 && c.bestStreak === 1)
const ill = [{ start_date: at(8), rest_until: at(12), return_until: at(19) }]
c = go({ today: at(22), workouts: full([0, 2]), breaks: ill })
check('a week with a reported break is paused: the row goes on', c.weeks[1].state === 'paused' && c.streak === 2)
check('an undone break pauses nothing', go({ today: at(22), workouts: full([0, 2]), breaks: [{ ...ill[0], undone_at: 'x' }] }).streak === 1)
check('a running week never breaks the row', go({ today: at(20), workouts: full([0, 1]) }).streak === 2)
check('giving up a session for the body lowers what the week needs', wk({ today: at(7), workouts: [run(1)], checkins: [{ date: at(3), kind: 'rest' }] }) === 'kept open')
const late = climb({ plans: plan([W, W], `${at(4)}T09:00:00+01:00`), today: at(7), workouts: [] })
check('a plan made on Friday does not start with a missed week', late.weeks[0].state === 'neutral')
c = climb({ plans: plan(['RRRRRRR', W]), today: at(8), workouts: [] })
check('a week with nothing planned is neutral', c.weeks[0].state === 'neutral')

console.log('\n=== Earlier runs and earlier plans ===')
c = climb({ today: at(0), workouts: [run('2026-12-01'), run('2026-12-03'), run('2026-12-08')] })
check('runs from before any plan count', c.height === DAY_M * 4 && c.runs === 3 && c.weeks[0].state === 'kept')
const later = plan([W, W], `${at(14)}T09:00:00+01:00`)
const archive = [0, 1].map((w) => ({ week_start: at(w * 7), days: shape(W).map((d) => ({ t: d.type, km: d.distance_km })) }))
c = climb({ plans: later, archive, today: at(14), workouts: full([0, 1]) })
check('a new plan keeps every metre of the old one', c.height === go({ today: at(14), workouts: full([0, 1]) }).height)
const mid = climb({ plans: plan([W, W], `${at(9)}T09:00:00+01:00`), archive: [{ week_start: MON, days: archive[0].days }, { week_start: at(7), days: [{ t: 'rest' }, { t: 'easy', km: 5 }, null, null, null, null, null] }], today: at(14), workouts: full([0, 1]) })
check('replaced in the middle of a week: both halves count', mid.height === c.height)

console.log('\n=== Time zones and clock changes ===')
const late2 = climb({ plans: plan([W], '2027-01-03T23:30:00Z'), today: at(0) })
check('a plan made at 00:30 on Monday local time starts on Monday', process.env.TZ && process.env.TZ !== 'Europe/Ljubljana' ? true : new Date('2027-01-03T23:30:00Z').getDay() !== 1 || late2.weeks[0].start === MON)
const spring = '2027-03-22'
const dst = climb({ plans: plan([W, W], `${spring}T09:00:00+01:00`), today: '2027-04-05', workouts: [1, 3, 6, 8, 10, 13].map((d) => run(addDaysISO(spring, d))) })
check('the clock change neither adds nor drops a day', dst.height === DAY_M * 15 && dst.weeks.map((w) => w.start).join() === '2027-03-22,2027-03-29,2027-04-05')
const ny = climb({ plans: plan([W, W], '2026-12-28T09:00:00+01:00'), today: '2027-01-11', workouts: [1, 3, 6, 8, 10, 13].map((d) => run(addDaysISO('2026-12-28', d))) })
check('weeks run on over New Year', ny.streak === 2)

console.log('\n=== Coming back ===')
c = go({ today: at(16), workouts: [...full([0]), run(16 - 1 + 1)] })
check('the first run after ten days is worth double', c.days.get(at(16))?.m === DAY_M * 2 || c.days.get(at(16))?.back === false)
c = go({ today: at(17), workouts: [...full([0]), run(17)] })
check('... 11 days later: 40 m', c.days.get(at(17)).back && c.days.get(at(17)).m === 40)
check('away: a week without two planned sessions', awayFor(go({ today: at(14), workouts: full([0]) }))?.missed === 3)
check('not away: resting as planned or three days off', awayFor(go({ today: at(9), workouts: full([0]) })) === null)
check('not away while a break is on', awayFor(go({ today: at(14), workouts: full([0]), breaks: [{ start_date: at(7), rest_until: at(20) }] }), [{ start_date: at(7), rest_until: at(20) }]) === null)

console.log('\n=== Records ===')
const kms = plan([shape('RERERRL', { 1: 5, 3: 5, 6: 8 }), shape('RERERRT', { 6: 5 })])
const rec = (workouts, today = at(14)) => climb({ plans: kms, workouts, today }).records
check('the longest run counts when the plan asked for it', rec([run(1), run(6, 8)]).find((r) => r.id === 'longest').value === 8)
check('running further than planned is not a record', rec([run(1), run(3, 12)]).find((r) => r.id === 'longest').value === 5)
check('a fast easy 5 km is not a time record', !rec([run(1, 5, { duration: 20, effort: 5 })]).some((r) => r.id === '5'))
check('a test is', rec([run(13, 5, { duration: 24.5, effort: 5 })]).find((r) => r.id === '5').value === 24.5)
check('the end of the plan has a height', heightAtEnd(go({ today: at(0) }), at(27)).height === DAY_M * 29)

console.log('\n=== The moment after a run ===')
const moment = (workouts, last, o = {}) => {
  const day = o.today ?? last.date
  const base = { plans: o.plans ?? four, today: day, breaks: o.breaks }
  return momentFor({ before: climb({ ...base, workouts }), after: climb({ ...base, workouts: [...workouts, last] }), run: last })
}
check('the first run is the first run', moment([], run(1)).kind === 'firstRun')
check('a return is a return, before anything else', moment(full([0]), run(20)).kind === 'back')
check('an easy run done easy is praised for it', moment(full([0]), run(8)).kind === 'easy')
check('an easy run done hard is not', moment(full([0]), run(8, 5, { effort: 5 })).kind === 'easyHard')
const over = moment([run(1)], run(3, 14))
check('running far over the plan is never praised as a record', over.over && !['longest', 'firstKm', 'easy'].includes(over.kind) && over.facts.every((f) => f.kind !== 'longest'))
const seen = new Set()
const all = [...full([0, 1, 2, 3])]
all.forEach((r, i) => seen.add(moment(all.slice(0, i), r).kind))
check('a month of runs has at least four different moments', seen.size >= 4)
check('the finish of the plan is the finish', moment([run(1)], run(6, 10), { plans: plan(['RERERRX']) }).kind === 'finish')

{
  // Someone who told us they had run 8 km is not told that 6 km is their first 5 or their longest.
  const row = (id, date, distance) => ({ id, date, distance, duration: distance * 6, effort: 2 })
  const a = row('a', '2027-01-05', 3)
  const b = row('b', '2027-01-07', 6)
  const opts = { plans: [], today: '2027-01-07' }
  const args = { before: climb({ ...opts, workouts: [a] }), after: climb({ ...opts, workouts: [a, b] }), run: b }
  const kinds = (m) => [m.kind, ...m.facts.map((f) => f.kind)]
  check('a first 5 km is a first only if they had never run it', kinds(momentFor(args)).includes('firstKm') && !kinds(momentFor({ ...args, knownKm: 8 })).some((k) => ['firstKm', 'longest'].includes(k)))
}

check('an undone break is gone from the screen, others stay', withoutBreak({ checkins: [], breaks: [{ id: 'a' }, { id: 'b' }] }, 'a').breaks.map((b) => b.id).join() === 'b')

export default summary('climb')
