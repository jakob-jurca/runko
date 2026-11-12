// Privacy regression tests (AUDIT S1, S3): what may reach the AI provider.
import fs from 'node:fs'
import { deriveConstraints, isPlanSafeMemory } from '../src/core/periodization.js'
import { check, summary } from './harness.mjs'

console.log('\n=== S1: no injury or health memory in the plan call ===')
const memories = [
  { category: 'injury', content: 'Knee flares up on back-to-back running days' },
  { category: 'life_context', content: 'Ima astmo, včasih jo boli koleno' },
  { category: 'preference', content: 'Likes trail routes' },
  { category: 'schedule', content: 'Only runs early mornings before work' },
  { category: 'goal_change', content: 'Wants to lose weight' },
]
const c = deriveConstraints(memories)
check('injury memory still drives the structure (no back-to-back)', c.noBackToBack === true)
check('only health-free memories become plan notes', c.notes.length === 2)
check('no injury category in plan notes', !c.notes.some((n) => n.startsWith('[injury]')))
check('no health wording in plan notes', !c.notes.join(' ').match(/knee|astm|boli|weight/i))
check('isPlanSafeMemory: plain schedule note is safe', isPlanSafeMemory({ category: 'schedule', content: 'Runs 10 kilometres on Sundays' }))
check('isPlanSafeMemory: "will" is not "ill"', isPlanSafeMemory({ category: 'preference', content: 'Will run with a friend' }))

const ai = fs.readFileSync('src/core/ai.js', 'utf8')
const planFn = ai.slice(ai.indexOf('export async function describePlanSkeleton'), ai.indexOf('Respond with JSON only', ai.indexOf('export async function describePlanSkeleton')))
check('plan prompt quotes only constraints.notes, not raw memories', !/memories\.(map|filter|forEach)/.test(planFn))
check('plan prompt never reads profile.weight', !/weight/.test(planFn.replace(/NEVER mention weight[^\n]*/g, '')))

export default summary('privacy')
