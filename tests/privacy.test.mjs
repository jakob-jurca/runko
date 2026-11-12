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


console.log('\n=== S3: no weight to the AI, consent text that is true ===')
const { buildRunnerContext } = await import('../src/core/coach-prompt.js')
const ctx = buildRunnerContext({ profile: { name: 'Ana', age: 34, weight: 72, fitness_level: 'beginner' }, memories: [] })
check('chat context keeps age (the coach needs it)', /Age: 34/.test(ctx))
check('chat context has no weight', !/weight|72 kg|\bkg\b/i.test(ctx))
check('ai.js sends no profile weight anywhere', !/profile\??\.weight/.test(ai))
check('coach-prompt.js sends no profile weight', !/p\.weight|profile\??\.weight/.test(fs.readFileSync('src/core/coach-prompt.js', 'utf8')))
const { t } = await import('../src/core/strings.js')
for (const [label, text] of [['onboarding safety consent', t.onboarding.safetyConsent], ['health profile consent', t.settings.health.consent]]) {
  check(`${label}: no false "shared with nobody" claim`, !/ne delimo z nikomer/.test(text))
  check(`${label}: names the AI provider processing`, /ponudnik umetne inteligence/.test(text) && /ogla/.test(text))
}
const { healthConsentCurrent } = await import('../src/core/legal.js')
check('a consent given to the old text must be given again', !healthConsentCurrent('2026-10-01T10:00:00+00:00'))
check('a consent given to the new text stands', healthConsentCurrent('2026-11-12T10:00:00.123+00:00'))
check('no consent is not current', !healthConsentCurrent(null))
check('App gates every protected screen on the current legal version', (fs.readFileSync('src/App.jsx', 'utf8').match(/hasAcceptedLegal\(session\.user\)/g) || []).length >= 2)

export default summary('privacy')
