// Move a session to another day of the same week (AUDIT F4): pure code, no AI.
import fs from 'node:fs'
import { moveSession, moveTargets } from '../src/core/planning/move.js'
import { check, summary } from './harness.mjs'

console.log('\n=== F4: moving a session within the week ===')
const D = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const week = (types) => types.map((type, i) => ({ day: D[i], type, title: type, distance_km: type === 'rest' ? 0 : 5 }))
const dates = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15']

// easy, rest, tempo, rest, easy, long, rest
const w = week(['easy', 'rest', 'tempo', 'rest', 'easy', 'long', 'rest'])
const ctx = { dates, today: '2026-11-11', logged: new Set() }

const moved = moveSession(w, 2, 3)
check('the session takes the target slot, the weekday names stay', moved[3].type === 'tempo' && moved[3].day === 'Thursday' && moved[2].type === 'rest' && moved[2].day === 'Wednesday')
check('the moved session remembers where it came from', moved[3].moved_from === 'Wednesday')
check('the input week is not changed', w[2].type === 'tempo')

// Monday's missed easy run (past, not logged) may move to a later free day.
const fromMonday = moveTargets(w, 0, ctx)
check('a missed session from earlier in the week can move', fromMonday.length > 0)
check('never onto a past day', !fromMonday.includes(1))
check('never onto a run day', fromMonday.every((i) => w[i].type === 'rest'))
// A spaced week (no two runs in a row): easy Monday, long Saturday.
const spaced = week(['easy', 'rest', 'rest', 'rest', 'rest', 'long', 'rest'])
const sp = moveTargets(spaced, 0, ctx)
check('spaced week: free days apart from other runs are allowed', sp.includes(2) && sp.includes(3))
check('spaced week: no move that creates back-to-back runs', !sp.includes(4) && !sp.includes(6))

// The long run (Saturday) next to another hard session is refused.
const w2 = week(['rest', 'rest', 'rest', 'rest', 'tempo', 'rest', 'long'])
const t2 = moveTargets(w2, 6, { dates, today: '2026-11-09', logged: new Set() })
check('a hard session never lands next to another hard one', !t2.includes(5) && !t2.includes(3))

check('a logged session does not move', moveTargets(w, 4, { ...ctx, logged: new Set(['2026-11-13']) }).length === 0)
check('a race does not move', moveTargets(week(['rest', 'rest', 'race', 'rest', 'rest', 'rest', 'rest']), 2, ctx).length === 0)
check('a rest day is not a session', moveTargets(w, 1, ctx).length === 0)

const plan = fs.readFileSync('src/core/plan.js', 'utf8')
const fn = plan.slice(plan.indexOf('export async function moveSessionInWeek'), plan.indexOf('\n}\n', plan.indexOf('export async function moveSessionInWeek')))
check('moveSessionInWeek re-checks the rules and saves without an AI call', /moveTargets\(days, from, ctx\)\.includes\(to\)/.test(fn) && /savePlan\(/.test(fn) && !/callAi|adaptWeeklyPlan|describePlan/.test(fn))

export default summary('move')
