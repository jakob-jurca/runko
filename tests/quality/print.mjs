/**
 * print.mjs — read the plans the way a head coach does.
 *   node tests/quality/print.mjs            every runner, one line per week
 *   node tests/quality/print.mjs half-52w   runners whose id contains the text
 *   node tests/quality/print.mjs half-52w-2d --full   with the segments
 */
import { runPlanningPipeline } from '../../src/core/planning/index.js'
import { RUNNERS, TODAY } from './runners.mjs'

const [filter = '', flag] = process.argv.slice(2)
export function planFor(r) {
  const answers = r.want.override ? { safe_goal: 'override', override_confirmed: true } : {}
  const p = runPlanningPipeline({ profile: r.profile, answers, today: TODAY })
  // A slow regular runner looks like a returning one: they answer that they are not.
  return p.questions?.some((q) => q.id === 'returning')
    ? runPlanningPipeline({ profile: r.profile, answers: { ...answers, returning: 'no' }, today: TODAY })
    : p
}
const D = { Monday: 'Po', Tuesday: 'To', Wednesday: 'Sr', Thursday: 'Če', Friday: 'Pe', Saturday: 'So', Sunday: 'Ne' }
const label = (d) => {
  const name = d.kind ?? d.type
  const main = (d.segments || []).find((s) => s.kind === 'main')
  const size = d.time_based ? `${d.duration_min}min${d.walk_run?.repeats ? ` ${d.walk_run.repeats}x${d.walk_run.run_sec}s` : ''}` : `${d.distance_km}`
  const hard = d.hard_km ? ` (${d.hard_km} hitro)` : ''
  return `${D[d.day]} ${name} ${size}${d.trial_km ? `/${d.trial_km}` : hard}${flag === '--full' && main ? ` [${main.text}]` : ''}`
}
if (process.argv[1]?.endsWith('print.mjs')) {
  for (const r of RUNNERS.filter((x) => x.id.includes(filter))) {
    const p = planFor(r)
    console.log(`\n## ${r.id} | ${p.status} ${p.scenario} ${p.verdict} ${p.goal?.distance_km ?? '-'} km | ${p.questions?.map((q) => q.id)}`)
    for (const w of p.weeks ?? []) {
      console.log(`${String(w.week_number).padStart(2)} ${w.phase.padEnd(9)}${w.is_recovery ? 'R' : ' '} ${String(w.unit === 'time' ? `${w.target_minutes}m` : w.target_volume_km).padStart(4)} | ${w.days.filter((d) => d.type !== 'rest').map(label).join(' · ')}`)
    }
  }
}
