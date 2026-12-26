/** Code-side guarantees for coach replies, and what a runner reads at the provider's limit. */
import fs from 'node:fs'
import { runnerGender, neutralForms, showsGender, withoutEmoji } from '../src/core/coach-words.js'
import { buildCoachSystemPrompt, buildRunnerContext } from '../src/core/coach-prompt.js'
import { providerLimit, reasoningEffort } from '../supabase/functions/ai-proxy/limits.js'
import { isEarlierPlan } from '../src/core/journey.js'
import { normalizeReview } from '../src/core/weekly-review.js'
import { t } from '../src/core/strings.js'
import { check, summary } from './harness.mjs'
import { planFor } from './quality/print.mjs'
import { RUNNERS } from './quality/runners.mjs'

console.log('\n=== COACH WORDS ===')
const she = ['Zamudila sem nedeljski tek.', 'Včeraj sem v parku tekla 5 km', 'Rada bi pretekla 10 km', 'Danes sem čisto utrujena', 'Ali bom lahko tekla?']
const he = ['Zamudil sem nedeljski dolgi tek.', 'Rad bi 10 km pretekel pod 55 minut.', 'Prehlajen sem', 'Kdaj bom lahko tekel brez hoje?', 'Danes sem vzel tri gele in končal']
const open = ['Koliko gelov naj vzamem?', 'Danes sem brez energije.', 'Zadnje dni slabo spim', 'Sem na začetku, kakšna je šola teka?', 'Moj partner je tekel maraton', '']
she.forEach((x) => check(`she: ${x}`, runnerGender([x]) === 'female', runnerGender([x])))
he.forEach((x) => check(`he: ${x}`, runnerGender([x]) === 'male', runnerGender([x])))
open.forEach((x) => check(`unknown: ${x}`, runnerGender([x]) === null, runnerGender([x])))
check('both forms: unknown', runnerGender([she[0], he[0]]) === null)
check('nothing: unknown', runnerGender() === null && runnerGender([null, undefined]) === null)
const pairs = [
  ['Brez hoje boš lahko tekla od 20. tedna naprej.', 'Brez hoje lahko tečeš od 20. tedna naprej.'],
  ['V tem tednu boš najprej podaljšala odseke.', 'V tem tednu najprej podaljšaš odseke.'],
  ['Če se boš počutil/a dobro, nadaljuj.', 'Če se počutiš dobro, nadaljuj.'],
  ['Boš pretekel(a) 10 km.', 'Pretečeš 10 km.'],
  ['Če si utrujen(a), počivaj.', 'Če čutiš utrujenost, počivaj.'],
  ['Ta teden si opravil 1 tek (12 km).', 'Ta teden imaš za sabo 1 tek (12 km).'],
  ['Izvedel si najdaljši tek 12 km.', 'Za sabo imaš najdaljši tek 12 km.'],
  ['Postopoma boš podaljšal dolge teke ter vpeljal hitrejše dele.', 'Postopoma podaljšaš dolge teke ter vpelješ hitrejše dele.'],
  ['Najprej boš podaljšal teke in se razveselil cilja.', 'Najprej boš podaljšal teke in se razveselil cilja.'],
  ['Vadba ti bo dala moč, nato boš tekla dlje.', 'Vadba ti bo dala moč, nato tečeš dlje.'],
  ['Kolesarsko pot si pretekla.', 'Kolesarsko pot si pretekla.'],
  ['Jutri teci 5 km. Tekla je tudi ona.', 'Jutri teci 5 km. Tekla je tudi ona.'],
]
pairs.forEach(([a, b]) => check(`neutral: ${a}`, neutralForms(a) === b, neutralForms(a)))
for (const s of ['V osnovi boš utrdil vzdržljivost.', 'Ko si začela, je bilo težko.', 'Če si utrujena, počivaj.', 'Zato si na dan tekme svež, sproščen in poln energije.', 'Z močjo boš pripravljena na tekmo.']) check(`shows the sex: ${s}`, showsGender(s))
for (const s of ['V osnovi utrjuješ vzdržljivost, zadnji del pa je hitrejši.', 'Vadba ti bo dala moč za cel polmaraton.', 'Privošči si počitek, intervali te čakajo jutri.']) check(`does not: ${s}`, !showsGender(s), s)
check('our own plan texts pass the same test', RUNNERS.every((r) => { const p = planFor(r); return !p.weeks || !showsGender(p.explanation?.intro ?? p.skeleton?.explain?.intro ?? '') }))
check('emoji go, text stays', withoutEmoji('Super 🚀! Teci 6:10 na km 🏃🏽‍♀️. 5 × 3 min, 10 % → konec ❤️') === 'Super! Teci 6:10 na km. 5 × 3 min, 10 % → konec', withoutEmoji('Super 🚀! Teci 6:10 na km 🏃🏽‍♀️. 5 × 3 min, 10 % → konec ❤️'))

check('the weekly review goes through the same filter', normalizeReview({ summary: 'Imela si 2 teka 🎉' }).summary === 'Za sabo imaš 2 teka')
check('a week without a plan is not "1 od 0"', t.review.done(1, 0, 12, 0) === '1 tek, 12 km.')

const prompt = (gender) => buildCoachSystemPrompt({ message: 'Koliko naj tečem?', language: 'sl', gender })
check('the model is told when the sex is unknown', /GENDER: unknown, use neutral forms only/.test(prompt(null)))
check('and when the runner writes in a form', /in the feminine form/.test(prompt('female')) && /in the masculine form/.test(prompt('male')))
check('no emoji, no invented symptoms', /- No emoji\./.test(prompt(null)) && /Never state a symptom/.test(prompt(null)))
check('the stored sex never reaches the prompt', !/female|\bsex\b/i.test(buildRunnerContext({ profile: { name: 'A', age: 30, sex: 'female' } })))

console.log('\nThe provider\'s limit:')
const day = providerLimit('{"error":{"message":"Rate limit reached for model `x` in organization `org_1` on requests per day (RPD): Limit 100, Used 100. Please try again in 14m24s."}}', '864')
const minute = providerLimit('{"error":{"message":"Rate limit reached for model `x` in organization `org_1` on tokens per minute (TPM): Limit 8000"}}', '7.2')
check('the day is told from the minute', day.code === 'provider_daily' && minute.code === 'provider_busy' && minute.retry_after === 8)
check('Slovenian, without the organisation', [day, minute].every((x) => /^Trener /.test(x.message) && !/org_|limit/i.test(x.message)))
check('the app says the same', t.errors.aiUsedUp === day.message && t.errors.aiQuota === minute.message)
const proxy = fs.readFileSync('supabase/functions/ai-proxy/index.ts', 'utf8')
check('the proxy answers a 429 with it, after giving the message back', /answer\.status !== 200[\s\S]*await notBillable\(\)/.test(proxy) && /upstream\.status === 429\) return asAnswer\(\{ status: 429, body: \{ error: providerLimit\(/.test(proxy))

const ai = fs.readFileSync('src/core/ai.js', 'utf8')
check('chat and plan texts stop at the limit instead of using the small model', /NO_SMALL_MODEL_AT_LIMIT = new Set\(\['chat', 'plan'/.test(ai) && (ai.match(/NO_SMALL_MODEL_AT_LIMIT\.has\(kind\)\) throw lastErr/g) || []).length === 2)
check('a plan without the AI keeps its own words', /description call failed[\s\S]{0,120}mergeDescriptions\(skeleton, \{\}\), described: false/.test(ai))

check('short calls think briefly, chat and plans freely', reasoningEffort('review', 'openai/gpt-oss-120b') === 'low' && reasoningEffort('memory', 'openai/gpt-oss-20b') === 'low' && ['chat', 'plan', 'adapt'].every((k) => reasoningEffort(k, 'openai/gpt-oss-120b') === null) && reasoningEffort('motd', 'other') === null)
check('broken JSON is retried with the same budget, before the halving', /json_validate_failed'\) \{[\s\S]{0,120}continue[\s\S]{0,120}budget > 1024/.test(ai))

console.log('\nPlans from before the new engine:')
check('recognised', isEarlierPlan([{ plan_json: { days: [{ type: 'easy' }, { type: 'rest' }] } }]))
check('a new plan and no plan are not', !isEarlierPlan([]) && !isEarlierPlan([{ plan_json: { days: [{ type: 'easy', kind: 'easy' }] } }]))
const offer = fs.readFileSync('src/components/NewPlanOffer.jsx', 'utf8')
check('the offer only links to the flow that asks', /to="\/onboarding\?rebuild=1"/.test(offer) && !/createInitialPlan|replacePlan|savePlan/.test(offer))

console.log('\nFaults from the fourth plan review:')
const weeksOf = (id) => planFor(RUNNERS.find((r) => r.id === id)).weeks
const runsOf = (w) => w.days.filter((d) => d.type !== 'rest' && d.type !== 'race')
const mar = weeksOf('mar-20w-3d')
check('three-day marathon: race pace in the long run means no hard run beside it',
  mar.every((w) => !w.days.some((d) => d.kind === 'long_race') || runsOf(w).filter((d) => d.hard_km > 0).length === 1))
check('three-day marathon: a real test before the first threshold work', mar.findIndex((w) => w.days.some((d) => d.kind === 'test')) < mar.findIndex((w) => w.days.some((d) => d.kind === 'cruise')))
check('a beginner who will walk in the race practises it', ['bmi33-5k-26w', '5k-zero-12w'].every((id) => weeksOf(id).some((w) => w.days.some((d) => d.kind === 'time_rehearsal'))))
const back = weeksOf('return-16w-10k')
const friday = (w) => w.days.find((d) => d.day === 'Friday').distance_km
check('no longer shakeout two days before the race than usual', friday(back.at(-1)) <= friday(back.at(-2)))
check('fast 200s on day one have room for a warm-up', weeksOf('5k-4w-sharpen')[0].days.find((d) => d.kind === 'vo2')?.distance_km >= 6)

export default summary('coach words')
