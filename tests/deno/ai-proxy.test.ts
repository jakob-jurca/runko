/**
 * ai-proxy handler tests (AUDIT P6): the real index.ts against an in-memory
 * Supabase (fake-supabase.ts, via import_map.json) and a stubbed Groq.
 *
 *   deno test --allow-env --import-map=tests/deno/import_map.json tests/deno/
 *   (npm run test:functions)
 */
// deno-lint-ignore-file no-explicit-any
import { reset, state } from './fake-supabase.ts'

Deno.env.set('GROQ_API_KEY', 'test-key')
Deno.env.set('SUPABASE_URL', 'https://example.supabase.co')
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service')
Deno.env.set('SUPABASE_ANON_KEY', 'anon')

let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error('not served'))
;(Deno as any).serve = (h: any) => {
  handler = h
  return { finished: Promise.resolve() }
}
await import('../../supabase/functions/ai-proxy/index.ts')

let upstreamCalls = 0
const claudeCalls: any[] = []
let claude: { status: number; body: any } = { status: 200, body: null }
let upstreamLimit = '' // Groq's text for a 429, when the test wants one
const realFetch = globalThis.fetch
globalThis.fetch = ((url: string | URL | Request, init?: RequestInit) => {
  const to = String(url instanceof Request ? url.url : url)
  if (to.includes('api.anthropic.com')) {
    claudeCalls.push(JSON.parse(String(init!.body)))
    return Promise.resolve(new Response(JSON.stringify(claude.body), { status: claude.status, headers: { 'content-type': 'application/json' } }))
  }
  if (to.includes('api.groq.com')) {
    upstreamCalls++
    if (upstreamLimit) {
      return Promise.resolve(new Response(JSON.stringify({ error: { message: upstreamLimit } }), { status: 429, headers: { 'retry-after': '864' } }))
    }
    const body = { choices: [{ message: { content: '{"summary":"ok"}' } }] }
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
  }
  return realFetch(url as any, init)
}) as typeof fetch

const USER = { id: 'u1', email: 'a@b.si', created_at: '2026-01-01T00:00:00Z' }
const future = new Date(Date.now() + 10 * 86_400_000).toISOString()
const past = new Date(Date.now() - 10 * 86_400_000).toISOString()

function seed({ trialEnd = future, usage = [] as any[], extra = {} as Record<string, any[]> } = {}) {
  reset({ users: [{ id: 'u1', trial_end: trialEnd }], subscriptions: [], ai_usage: usage, plan_builds: [], weekly_reviews: [], ...extra }, { tok: USER })
  upstreamCalls = 0
}

function call(body: Record<string, unknown>, token: string | null = 'tok') {
  return handler(new Request('https://x/functions/v1/ai-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://runko-omega.vercel.app', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }))
}

const chat = (content = 'Kako hitro naj tečem?') => ({
  kind: 'chat', model: 'llama-3.3-70b-versatile', max_tokens: 500,
  messages: [{ role: 'system', content: 'You are Runko.' }, { role: 'user', content }],
})
const recent = (kind: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `old-${kind}-${i}`, user_id: 'u1', kind, billable: true, created_at: new Date(Date.now() - 60_000).toISOString() }))

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg)
}

Deno.test('no token: 401, nothing spent', async () => {
  seed()
  const res = await call(chat(), null)
  assert(res.status === 401, `status ${res.status}`)
  assert(upstreamCalls === 0, 'upstream called')
})

Deno.test('expired no-card trial: 402', async () => {
  seed({ trialEnd: past })
  const res = await call(chat())
  assert(res.status === 402, `status ${res.status}`)
  assert(upstreamCalls === 0, 'upstream called')
})

Deno.test('unknown kind: 400', async () => {
  seed()
  const res = await call({ ...chat(), kind: 'essay' })
  assert(res.status === 400, `status ${res.status}`)
})

Deno.test('a normal chat call: 200, one usage row, one upstream call, CORS for the app only', async () => {
  seed()
  const res = await call(chat())
  assert(res.status === 200, `status ${res.status}`)
  assert(upstreamCalls === 1, 'upstream not called once')
  assert(state.tables.ai_usage.length === 1, 'usage not recorded')
  assert(res.headers.get('Access-Control-Allow-Origin') === 'https://runko-omega.vercel.app', 'cors')
})

Deno.test('S6: chat input over 30,000 characters: 413', async () => {
  seed()
  const res = await call(chat('x'.repeat(30_001)))
  assert(res.status === 413, `status ${res.status}`)
  assert(upstreamCalls === 0, 'upstream called')
})

Deno.test('S7: over the hourly limit: 429 and the refused call leaves no row', async () => {
  seed({ usage: recent('chat', 30) })
  const res = await call(chat())
  assert(res.status === 429, `status ${res.status}`)
  assert(state.tables.ai_usage.length === 30, `rows ${state.tables.ai_usage.length}`)
  assert(upstreamCalls === 0, 'upstream called')
})

Deno.test('S7: a burst cannot pass the limit together', async () => {
  seed({ usage: recent('chat', 29) })
  const results = await Promise.all([call(chat()), call(chat()), call(chat())])
  const ok = results.filter((r) => r.status === 200).length
  assert(ok <= 1, `${ok} calls passed a limit with room for one`)
})

Deno.test('U6: memory calls do not count against the hourly limit', async () => {
  seed({ usage: recent('memory', 40) })
  const res = await call(chat())
  assert(res.status === 200, `chat refused after memory calls: ${res.status}`)
  seed({ usage: recent('chat', 30) })
  const mem = await call({ ...chat('Tečem samo zjutraj.'), kind: 'memory', response_format: { type: 'json_object' } })
  assert(mem.status === 200, `memory refused by the hourly limit: ${mem.status}`)
})

Deno.test('plan without a reserved build: 403, usage row removed', async () => {
  seed()
  const res = await call({ ...chat(), kind: 'plan', response_format: { type: 'json_object' } })
  assert(res.status === 403, `status ${res.status}`)
  assert(state.tables.ai_usage.length === 0, 'refused plan call kept its usage row')
})

Deno.test('weekly review: the second claim for a week is refused (409)', async () => {
  seed()
  const body = { ...chat('pregled'), kind: 'review', response_format: { type: 'json_object' } }
  const first = await call(body)
  assert(first.status === 200, `first ${first.status}`)
  const second = await call(body)
  assert(second.status === 409, `second ${second.status}`)
  assert(upstreamCalls === 1, 'review generated twice')
})

Deno.test("Groq's daily limit: a Slovenian 429 without the organisation, and nothing counted", async () => {
  seed()
  upstreamLimit = 'Rate limit reached for model `m` in organization `org_secret` on requests per day (RPD): Limit 100, Used 100. Please try again in 14m24s.'
  try {
    const res = await call(chat())
    const text = await res.text()
    assert(res.status === 429, `status ${res.status}`)
    const { error } = JSON.parse(text)
    assert(error.code === 'provider_daily' && error.retry_after === 864, text)
    assert(/^Trener je za zdaj/.test(error.message) && !text.includes('org_secret'), text)
    assert(!state.tables.ai_usage.some((r: any) => r.billable !== false), 'the failed call was counted')
  } finally {
    upstreamLimit = ''
  }
})

// --- Claude as the provider (AI_PROVIDER=anthropic) --------------------------

const reply = (text: string, over: Record<string, unknown> = {}) => ({
  status: 200,
  body: { id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 1000, output_tokens: 200 }, ...over },
})
const claudeChat = () => ({ ...chat(), model: 'claude-haiku-5-5', provider: 'anthropic' })

/** Runs with Claude chosen, and puts Groq back afterwards. */
const withClaude = (name: string, run: () => Promise<void>) =>
  Deno.test(`claude: ${name}`, async () => {
    Deno.env.set('AI_PROVIDER', 'anthropic')
    Deno.env.set('ANTHROPIC_API_KEY', 'test-key')
    claudeCalls.length = 0
    claude = reply('Danes teci počasi.')
    seed()
    try {
      await run()
    } finally {
      for (const k of ['AI_PROVIDER', 'ANTHROPIC_API_KEY', 'AI_DAILY_BUDGET_USD']) Deno.env.delete(k)
    }
  })

const ask = () => handler(new Request('https://x/functions/v1/ai-proxy', { headers: { Origin: 'https://runko-omega.vercel.app' } }))

Deno.test('GET names Groq unless the secret says otherwise', async () => {
  assert((await (await ask()).json()).provider === 'groq', 'not groq')
})

Deno.test('a request naming another provider is refused before anything is counted', async () => {
  seed()
  const res = await call({ ...chat(), provider: 'anthropic' })
  const body = await res.json()
  assert(res.status === 409 && body.error.code === 'provider_changed' && body.error.provider === 'groq', JSON.stringify(body))
  assert(upstreamCalls === 0 && state.tables.ai_usage.length === 0, 'something was spent')
})

withClaude('answers in the same format, and the day is charged what it cost', async () => {
  assert((await (await ask()).json()).provider === 'anthropic', 'GET')
  const res = await call(claudeChat())
  const body = await res.json()
  assert(res.status === 200 && body.choices[0].message.content === 'Danes teci počasi.', JSON.stringify(body))
  const sent = claudeCalls[0]
  assert(sent.model === 'claude-haiku-5-5' && sent.thinking.type === 'disabled' && !('temperature' in sent), JSON.stringify(sent))
  assert(sent.system === 'You are Runko.' && sent.messages.length === 1, 'system text not separated')
  assert(upstreamCalls === 0, 'Groq was called')
  assert(state.tables.ai_spend[0].micros === 200, `spent ${state.tables.ai_spend[0].micros}`)
})

withClaude('an app that was told about Groq gets nothing', async () => {
  const res = await call(chat())
  assert(res.status === 409, `status ${res.status}`)
  assert(claudeCalls.length === 0 && upstreamCalls === 0, 'a provider was called')
})

withClaude('the daily cap stops the call before it is made', async () => {
  Deno.env.set('AI_DAILY_BUDGET_USD', '0.0001')
  const res = await call(claudeChat())
  assert(res.status === 429 && (await res.json()).error.code === 'provider_daily', `status ${res.status}`)
  assert(claudeCalls.length === 0, 'Claude was called')
})

withClaude('the runner limits stay the same', async () => {
  seed({ usage: recent('chat', 30) })
  assert((await call(claudeChat())).status === 429, 'hourly limit')
  assert(claudeCalls.length === 0, 'Claude was called')
})

withClaude('a refusal by the API costs nothing and shows nothing of the account', async () => {
  claude = { status: 429, body: { type: 'error', error: { type: 'rate_limit_error', message: 'organization org-123 has exceeded' } } }
  const res = await call(claudeChat())
  const text = await res.text()
  assert(res.status === 429 && /provider_busy/.test(text) && !/org-123/.test(text), text)
  assert(state.tables.ai_spend[0].micros === 0 && state.tables.ai_usage[0].billable === false, 'charged')
})

withClaude('its own monthly limit reads as a used-up day', async () => {
  claude = { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'You have reached your specified API usage limits.' } } }
  const res = await call(claudeChat())
  assert(res.status === 429 && (await res.json()).error.code === 'provider_daily', `status ${res.status}`)
})

withClaude('no key: refused, never Groq instead', async () => {
  Deno.env.delete('ANTHROPIC_API_KEY')
  assert((await call(claudeChat())).status === 500, 'status')
  assert(upstreamCalls === 0, 'Groq was called')
})

Deno.test('an unknown provider name stops the coach', async () => {
  Deno.env.set('AI_PROVIDER', 'openai')
  seed()
  const res = await call(chat())
  Deno.env.delete('AI_PROVIDER')
  assert(res.status === 500 && upstreamCalls === 0, `status ${res.status}`)
})
