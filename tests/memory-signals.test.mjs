// AI calls per chat message (AUDIT U6, F7): memory extraction only on fact-like messages,
// and never counted against the hourly limit.
import fs from 'node:fs'
import { shouldExtractMemories } from '../src/core/memory-signals.js'
import { classifyCoachMessage } from '../src/core/coach-prompt.js'
import { check, summary } from './harness.mjs'

console.log('\n=== U6 / F7: memory extraction only when a fact is likely ===')

// Messages that carry a durable fact: extraction must run.
const facts = [
  'Koleno me boli, če tečem dva dni zapored.',
  'Tečem lahko samo zjutraj pred službo.',
  'Prijavila sem se na Ljubljanski maraton oktobra.',
  'Ob sobotah nikoli ne morem teči, imam otroke.',
  'I usually run on a treadmill in the evening.',
  'Rada tečem v skupini, sama se težko spravim.',
]
// Questions and small talk: no second call.
const plain = [
  'Hvala!',
  'Kaj naj jem pred dolgim tekom?',
  'Kako hitro naj tečem lahek tek?',
  'Super, razumem.',
  'Koliko vode naj spijem med tekom?',
  'Zakaj je ta teden manj kilometrov?',
  'Ali so intervali res potrebni?',
  'Ok, naredim tako.',
]
for (const m of facts) check(`extracts from: "${m}"`, shouldExtractMemories(m))
for (const m of plain) check(`no extraction for: "${m}"`, !shouldExtractMemories(m))

// AI calls per on-topic chat message, before and after, over this sample.
const sample = [...facts, ...plain].filter((m) => classifyCoachMessage(m) !== 'out')
const before = sample.length * 2 / sample.length // chat + memory, every message
const after = sample.reduce((n, m) => n + 1 + (shouldExtractMemories(m) ? 1 : 0), 0) / sample.length
console.log(`  AI calls per chat message on this sample: before ${before.toFixed(2)}, after ${after.toFixed(2)}`)
check('fewer AI calls per chat message than before', after < before)

const ai = fs.readFileSync('src/core/ai.js', 'utf8')
check('extractMemories returns early without a fact-like message', /if \(!shouldExtractMemories\(userMessage\)\) return \[\]/.test(ai))
const proxy = fs.readFileSync('supabase/functions/ai-proxy/index.ts', 'utf8')
check('proxy: memory calls are not counted in the hourly limit', /\.neq\('kind', 'memory'\)/.test(proxy) && /kind !== 'memory' && \(count \?\? 0\) > RATE_LIMIT/.test(proxy))

export default summary('memory-signals')
