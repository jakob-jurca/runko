/**
 * The words around a plan and the changes made to a stored one: the season's
 * blocks, week lines, what is taken from the AI, eased weeks, new paces after
 * a test, and what the coach is told about the season.
 */
import { planFor } from './quality/print.mjs'
import { RUNNERS } from './quality/runners.mjs'
import { planBlocks, mergeDescriptions, cleanText } from '../src/core/plan-words.js'
import { easeWeek, repaceWeeks, isLibraryDay, rebuildDay, withHeartRates } from '../src/core/planning/adapt.js'
import { SESSION_TEXT, BLOCK_TEXT } from '../src/core/session-text.js'
import { buildRunnerContext, seasonContext } from '../src/core/coach-prompt.js'
import { hydrateFree } from './quality/rows.mjs'
import { check, summary } from './harness.mjs'

console.log('\n=== PLAN WORDS AND CHANGES ===')

const plan = (id) => { const p = planFor(RUNNERS.find((r) => r.id === id)); return p.skeleton ?? p }
const km = (days) => days.reduce((s, d) => s + (d.distance_km || 0), 0)

const half = plan('half-52w-2d')
const blocks = planBlocks(half.weeks)
check('a year has several blocks', blocks.length >= 5)
check('blocks cover every week once', blocks[0].from === 1 && blocks.at(-1).to === 52 && blocks.every((b, i) => !i || b.from === blocks[i - 1].to + 1))
check('every block says what it builds', blocks.every((b) => b.note?.length > 30))
check('tests are listed with their week', blocks.flatMap((b) => b.tests).length >= 3)

// -- what the AI may change -----------------------------------------------------
const ai = {
  intro: 'Leto dni je pred tabo.', weeks: [{ week_number: 1, distance_km: 99 }],
  blocks: [{ block: 1, note: 'Prvi blok zate — brez naglice.' }, { block: 99, note: 'ne obstaja' }],
}
const merged = mergeDescriptions(half, ai)
check('the AI intro and block note are used', merged.intro === ai.intro && merged.weeks[0].block.note.startsWith('Prvi blok zate'))
check('...without an em-dash', !/[—–]/.test(merged.weeks[0].block.note))
check('...the other blocks keep the built-in note', merged.weeks[51].block.note === BLOCK_TEXT.taper)
check('no distance, pace or session changes', merged.weeks.every((w, i) => w.days.every((d, j) =>
  d.distance_km === half.weeks[i].days[j].distance_km && d.pace === half.weeks[i].days[j].pace && d.kind === half.weeks[i].days[j].kind)))
const bare = mergeDescriptions(half, {})
check('without the AI the plan is complete', bare.intro.length > 60 && bare.weeks.every((w) => w.focus && w.block.note))
check('the week line varies over the year', new Set(bare.weeks.map((w) => w.focus)).size >= 20)
check('a long text is cut at a sentence', cleanText('Prvi stavek je tu. Drugi se vleče in vleče.', 30) === 'Prvi stavek je tu.')
check('every session text is complete', Object.values(SESSION_TEXT).every((x) => x.title && x.purpose && x.how && x.why))
check('no two sessions explain themselves with the same words', new Set(Object.values(SESSION_TEXT).map((x) => x.why)).size === Object.keys(SESSION_TEXT).length)

// -- the weekly adaptation ----------------------------------------------------------
const week = merged.weeks.find((w) => w.phase === 'build' && !w.is_recovery)
const hard = week.days.find((d) => d.hard_km > 0 && d.type !== 'long')
const long = week.days.find((d) => d.type === 'long')
const restName = week.days.find((d) => d.type === 'rest').day
const same = easeWeek(week, week.days.map((d) => ({ day: d.day, change: 'keep' })))
check('keep changes nothing', !same.changed && same.days.every((d, i) => d === week.days[i]))
const easier = easeWeek(week, [{ day: hard.day, change: 'easier' }, { day: long.day, change: 'shorter', distance_km: 1 }, { day: restName, change: 'easier', distance_km: 9 }], { age: 30 })
const at = (days, name) => days.find((d) => d.day === name)
check('easier: the hard session loses its hard part', at(easier.days, hard.day).hard_km === 0 && at(easier.days, hard.day).title !== hard.title)
check('shorter: at most halved', at(easier.days, long.day).distance_km >= Math.floor(long.distance_km / 2) && at(easier.days, long.day).distance_km < long.distance_km)
check('a rest day stays a rest day', at(easier.days, restName).type === 'rest')
check('an adapted week never grows', km(easier.days) < km(week.days))
check('a longer distance is refused', km(easeWeek(week, [{ day: long.day, change: 'shorter', distance_km: 60 }]).days) <= km(week.days))
check('dropping the long run shortens it instead', at(easeWeek(week, [{ day: long.day, change: 'rest' }]).days, long.day).type === 'long')
check('nonsense from the model keeps the week', !easeWeek(week, 'x').changed && !easeWeek(week, [null, { day: 'Noday', change: 'rest' }]).changed)
const race = merged.weeks.at(-1)
check('the race cannot be touched', at(easeWeek(race, race.days.map((d) => ({ day: d.day, change: 'rest' }))).days, 'Sunday').type === 'race')

// -- every library day survives a rebuild ---------------------------------------------
let rebuilt = 0
const broken = []
for (const r of RUNNERS) {
  const p = plan(r.id)
  for (const w of p.weeks) for (const d of w.days.filter(isLibraryDay)) {
    const again = rebuildDay(d, { paces: p.paces, age: r.profile?.age ?? 30, raceKm: d.race_km ?? p.target_distance_km })
    rebuilt++
    if (again.kind !== d.kind || again.distance_km !== d.distance_km || Math.abs((again.hard_km || 0) - (d.hard_km || 0)) > 0.3) broken.push(`${r.id} w${w.week_number} ${d.kind}: ${d.hard_km} -> ${again.hard_km}`)
  }
}
if (broken.length) console.log(`       ${broken.length}: ${broken.slice(0, 6).join(' | ')}`)
check(`${rebuilt} sessions rebuild to themselves`, broken.length === 0 && rebuilt > 2000)

// -- paces after a test -------------------------------------------------------------------
const rows = hydrateFree(half, merged)
const five = half.paces.interval.min_per_km * 5
const faster = repaceWeeks(rows, { fromWeek: 13, distanceKm: 5, minutes: five * 0.96, age: 27 })
check('a better test speeds the plan up', faster && faster.vdot > faster.before)
check('...only the weeks ahead', faster.changed.every((c) => c.week_number >= 13) && faster.changed.length === 40)
check('...sessions and distances stay', faster.changed.every((c) => {
  const old = rows.find((r) => r.week_number === c.week_number).plan_json
  return c.plan_json.days.every((d, i) => d.kind === old.days[i].kind && d.distance_km === old.days[i].distance_km)
}))
const pick = (list, w) => list.find((c) => c.week_number === w).plan_json
const race1 = pick(rows, 52).days.at(-1)
const race2 = pick(faster.changed, 52).days.at(-1)
check('...the race is predicted faster', race2.duration_min < race1.duration_min)
check('a wild result moves the paces a little, not wildly', repaceWeeks(rows, { fromWeek: 13, distanceKm: 5, minutes: five * 0.7, age: 27 }).vdot <= half.vdot + 3)
check('an impossible result is ignored', repaceWeeks(rows, { fromWeek: 13, distanceKm: 5, minutes: 5 }) === null)
check('the same shape changes nothing', repaceWeeks(rows, { fromWeek: 13, distanceKm: 5, minutes: five * 1.0, age: 27 }) === null || Math.abs(repaceWeeks(rows, { fromWeek: 13, distanceKm: 5, minutes: five, age: 27 }).vdot - half.vdot) < 3)
const noHr = { ...hard, hr: null }
check('heart rates appear once the age is known', withHeartRates(noHr, { paces: half.paces, age: 30 }).hr && withHeartRates(noHr, { paces: half.paces, age: null }) === noHr)

// -- what the coach knows ---------------------------------------------------------------------
const season = seasonContext(rows, 20, 'Zakaj imam v 27. tednu klance?').join('\n')
check('the coach sees the whole season and where they are', /THE SEASON/.test(season) && /<- NOW/.test(season) && /Test: /.test(season))
check('...and the week they ask about', /WEEK 27, which they ask about/.test(season) && /main part/.test(season))
check('"next week" works too', /WEEK 21/.test(seasonContext(rows, 20, 'Kaj me čaka naslednji teden?').join('\n')))
const context = buildRunnerContext({ profile: { name: 'Ana' }, plans: rows, currentWeek: 20, today: new Date('2027-02-03T10:00:00') })
check('today comes with its structure, how and why', /Why it is there|rest/i.test(context))
check('the context stays affordable', context.length < 9000)

export default summary('plan-words')
