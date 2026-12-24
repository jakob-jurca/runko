// The road (core/journey.js) and the effort profile (core/session-shape.js):
// what the Today and Plan screens draw must match the plan's own numbers.
import { planFor } from './quality/print.mjs'
import { RUNNERS } from './quality/runners.mjs'
import { journey, planWeeks } from '../src/core/journey.js'
import { sessionShape } from '../src/core/session-shape.js'
import { addDaysISO } from '../src/core/dates.js'
import { check as report, summary } from './harness.mjs'

console.log('\n=== THE ROAD AND THE EFFORT PROFILE ===')
// Thousands of small ones: failures are named, the rest is one line.
let ok = 0
const check = (name, pass, detail = '') => {
  if (pass) ok++
  else report(`${name} ${detail}`, false)
}

const START = '2026-09-21' // a Monday
for (const r of RUNNERS) {
  const plan = planFor(r)
  const plans = plan.weeks.map((w, i) => ({ week_number: i + 1, plan_json: w, created_at: `${START}T08:00:00Z` }))
  const start = planWeeks(plans)[0].start
  const j = journey({ plans, workouts: [], currentWeek: 1, today: start })
  const covered = j.stages.flatMap((s) => s.list.map((w) => w.week_number))
  check(`${r.id}: stages cover every week once, in order`, covered.join() === plans.map((p) => p.week_number).join())
  check(`${r.id}: no two stages in a row share a name`, j.stages.every((s, i, a) => !i || a[i - 1].label !== s.label))
  check(`${r.id}: every stage has a name and says what it builds`, j.stages.every((s) => s.label && s.note), j.stages.map((s) => `${s.label}:${Boolean(s.note)}`).join())
  check(`${r.id}: starts on stage one, nothing done`, j.stage === j.stages[0] && j.doneRuns === 0)
  const lastWeek = plans.length
  const end = journey({ plans, workouts: [], currentWeek: lastWeek, today: addDaysISO(start, lastWeek * 7) })
  check(`${r.id}: over the day after the last week`, end.ended && end.stages.every((s) => s.state === 'done'))
  check(`${r.id}: milestones are in date order`, j.milestones.every((m, i, a) => !i || a[i - 1].date <= m.date))

  for (const w of plan.weeks) for (const d of w.days) {
    const shape = sessionShape(d)
    if (d.type === 'rest') { check(`${r.id}: rest has no profile`, !shape.length); continue }
    const bad = shape.find((b) => !(b.min > 0) || !(b.level > 0 && b.level <= 1))
    check(`${r.id}: ${d.title} draws`, shape.length > 0 && !bad, JSON.stringify(bad))
    const reps = /(\d+) × /.exec((d.segments || []).find((s) => s.kind === 'main')?.text || '')
    if (reps && Number(reps[1]) > 1) {
      check(`${r.id}: ${d.title} has a peak per repeat`, shape.filter((b) => b.hard).length === Number(reps[1]), `${reps[1]} vs ${shape.filter((b) => b.hard).length}: ${d.segments.find((s) => s.kind === 'main').text}`)
    }
  }
}
report(`stages, milestones and profiles match the plans (${ok} matched)`, ok > 5000)

export default summary('journey')
