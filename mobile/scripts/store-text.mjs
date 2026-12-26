/**
 * The store files, ready to paste: `npm run store:text`.
 *
 * Copies store/ texts to store-ready/ with every {{detail}} filled in: the
 * operator from src/core/operator.js, the AI company as the server names it
 * right now. Says what is still missing. The files in store/ stay the source.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { OPERATOR, missingDetails } from '../../src/core/operator.js'
import { PROVIDERS } from '../../src/core/ai-provider.js'

const ENGLISH = {
  groq: { ai: 'Groq', aiCompany: 'Groq, Inc. (USA)' },
  anthropic: { ai: 'Anthropic', aiCompany: 'Anthropic Ireland, Limited (Ireland, processing also in the USA)' },
}

/** @returns {string} the text with every {{token}} filled in, or [missing: …] */
export function fillStoreText(text, { operator = OPERATOR, provider = 'groq' } = {}) {
  const values = { ...operator, ...ENGLISH[provider] }
  return text.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`unknown {{${key}}}`)
    return values[key] || `[missing: ${key}]`
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const env = Object.fromEntries(readFileSync(path.join(mobile, '.env'), 'utf8').split(/\r?\n/).map((l) => /^(\w+)=(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].trim()]))
  const key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY
  const res = await fetch(`${env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/ai-proxy`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
  const { provider } = await res.json()
  if (!Object.hasOwn(PROVIDERS, provider ?? '')) throw new Error('The server did not say which AI company is in use.')
  const from = path.join(mobile, 'store')
  const to = path.join(mobile, 'store-ready')
  rmSync(to, { recursive: true, force: true })
  for (const file of readdirSync(from, { recursive: true }).map(String).filter((f) => /\.(md|txt)$/.test(f))) {
    mkdirSync(path.dirname(path.join(to, file)), { recursive: true })
    writeFileSync(path.join(to, file), fillStoreText(readFileSync(path.join(from, file), 'utf8'), { provider }))
  }
  console.log(`${to}\nAI company: ${PROVIDERS[provider].name}`)
  const missing = missingDetails()
  console.log(missing.length ? `Missing in src/core/operator.js: ${missing.join(', ')}` : 'All details are filled in.')
}
