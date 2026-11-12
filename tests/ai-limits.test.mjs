// Reply-length caps: what the app asks for, and what the ai-proxy will pay
// for whatever it is asked. Both files are plain JS, so Node can import the
// proxy's own limits (no Deno, no network).
import fs from 'node:fs'
import { OUTPUT_TOKENS, fitMessagesToCap } from '../src/core/ai-limits.js'
import {
  outputTokenCap, cappedMaxTokens, TEXT_MAX_OUTPUT_TOKENS, JSON_MAX_OUTPUT_TOKENS, JSON_DEFAULT_OUTPUT_TOKENS,
  INPUT_CHAR_CAPS, inputCharCap,
} from '../supabase/functions/ai-proxy/limits.js'
import { check, summary } from './harness.mjs'

console.log('\nai-proxy reply caps:')
check('prose is capped at a chat reply', TEXT_MAX_OUTPUT_TOKENS <= 1024)
check('a chat request for 8000 tokens gets the chat cap', cappedMaxTokens(8000, { kind: 'chat', json: false }) === TEXT_MAX_OUTPUT_TOKENS)
check('claiming kind "plan" does not lift the cap on prose', cappedMaxTokens(8000, { kind: 'plan', json: false }) === TEXT_MAX_OUTPUT_TOKENS)
check('no kind at all: prose cap', cappedMaxTokens(8000, {}) === TEXT_MAX_OUTPUT_TOKENS)
check('a plan in JSON mode keeps its room', cappedMaxTokens(6000, { kind: 'plan', json: true }) === 6000)
check('but never more than the plan cap', cappedMaxTokens(50_000, { kind: 'plan', json: true }) === JSON_MAX_OUTPUT_TOKENS.plan)
check('an unknown JSON kind gets the small default', outputTokenCap({ kind: 'whatever', json: true }) === JSON_DEFAULT_OUTPUT_TOKENS)
check('an object-prototype name is not a kind', outputTokenCap({ kind: 'constructor', json: true }) === JSON_DEFAULT_OUTPUT_TOKENS)
check('a smaller request is left alone', cappedMaxTokens(300, { kind: 'chat', json: false }) === 300)
for (const bad of [undefined, null, 'abc', 0, -5, NaN]) {
  const got = cappedMaxTokens(bad, { json: false })
  check(`max_tokens ${String(bad)} → a sane default within the cap`, got > 0 && got <= TEXT_MAX_OUTPUT_TOKENS)
}

console.log('\nThe app never asks for more than the proxy allows:')
const JSON_KINDS = { memory: 'memory', adapt: 'adapt', plan: 'plan', plan_retry: 'plan', review: 'review' }
for (const [name, tokens] of Object.entries(OUTPUT_TOKENS)) {
  const json = name in JSON_KINDS
  const cap = outputTokenCap({ kind: JSON_KINDS[name] ?? name, json })
  check(`${name}: ${tokens} ≤ ${cap}`, tokens <= cap)
}

console.log('\nThe proxy and the client use them:')
const proxy = fs.readFileSync('supabase/functions/ai-proxy/index.ts', 'utf8')
check('index.ts caps max_tokens through limits.js', /cappedMaxTokens\(body\.max_tokens,/.test(proxy) && proxy.includes("from './limits.js'"))
check('no other ceiling is left in index.ts', !/MAX_OUTPUT_TOKENS/.test(proxy))
const ai = fs.readFileSync('src/core/ai.js', 'utf8')
const calls = ai.match(/(?<!function )callAi\(\{/g) || []
const kinds = ai.match(/\n\s+kind: '\w+',\n(\s+extra: [^\n]+\n)?\s+\}\)/g) || []
check(`every AI call names its kind (${kinds.length} of ${calls.length})`, calls.length >= 7 && kinds.length === calls.length)
check('chat short-circuits off-topic messages before callAi', /classifyCoachMessage\(lastUser\) === 'out'[\s\S]{0,120}return offTopicReply/.test(ai))
check('memory extraction skips off-topic messages', /classifyCoachMessage\(userMessage\) === 'out'\) return \[\]/.test(ai))

console.log('\nai-proxy input caps (S6):')
check('small kinds are capped well under the old 60,000', ['memory', 'reaction', 'motd', 'review'].every((k) => inputCharCap(k) <= 16000))
check('chat is capped at 30,000', inputCharCap('chat') === 30000)
check('unknown kind gets the smallest cap', inputCharCap('constructor') === 16000 && inputCharCap('nope') === 16000)
check('every AI kind has a cap', ['chat', 'memory', 'reaction', 'motd', 'adapt', 'plan', 'review'].every((k) => Object.hasOwn(INPUT_CHAR_CAPS, k)))
check('proxy refuses input over the per-kind cap', /totalChars > inputCharCap\(kind\)/.test(proxy))
const long = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(3000) }))
const fitted = fitMessagesToCap('s'.repeat(9000), long, 30000)
const size = 9000 + fitted.reduce((n, m) => n + m.content.length, 0)
check('client trims old chat turns to fit the cap', size <= 30000 && fitted.length < long.length)
check('the newest message survives trimming', fitted[fitted.length - 1] === long[long.length - 1])
check('trimmed history starts with the runner', fitted[0].role === 'user')
check('callAi fits every request to its kind', /fitMessagesToCap\(system, messages, inputCharCap\(kind\)\)/.test(ai))

console.log('\nai-proxy rate limits are race-safe (S7):')
const insertAt = proxy.indexOf(".from('ai_usage')\n    .insert(")
const hourAt = proxy.indexOf(".gte('created_at', since)")
const dayAt = proxy.indexOf(".eq('billable', true)")
check('usage row is inserted before the hourly count', insertAt > 0 && hourAt > insertAt)
check('usage row is inserted before the daily count', dayAt > insertAt)
check('hourly count includes its own row (refuse when > limit)', /\(count \?\? 0\) > RATE_LIMIT/.test(proxy))
check('daily count subtracts its own row', /usedToday: Math\.max\(0, \(today \?\? 0\) - 1\)/.test(proxy))
check('a refused request removes its usage row', /const refuse = async[\s\S]{0,200}from\('ai_usage'\)\.delete\(\)\.eq\('id', usage\.id\)/.test(proxy))
check('every limit refusal goes through refuse()', !/return fail\(429/.test(proxy) && /return refuse\(fail\(\s*429/.test(proxy))

export default summary('ai-limits')
