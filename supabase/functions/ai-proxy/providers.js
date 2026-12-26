/**
 * providers.js: which AI company answers, and what differs between the two.
 *
 * Plain JavaScript: index.ts imports it under Deno, the tests under Node.
 *
 * The secret AI_PROVIDER chooses: "groq" (also when it is not set) or
 * "anthropic". Anything else stops the coach instead of guessing, because the
 * runner has agreed to one named company (src/core/ai-provider.js).
 */
export const DEFAULT_PROVIDER = 'groq'

/** Only models the app uses: the proxy is not a general-purpose LLM endpoint. */
export const MODELS = {
  groq: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
  anthropic: ['claude-haiku-5-5'],
}

/** @returns {'groq'|'anthropic'|null} null: the secret holds something unknown */
export function chosenProvider(secret) {
  const id = String(secret ?? '').trim().toLowerCase() || DEFAULT_PROVIDER
  return Object.hasOwn(MODELS, id) ? id : null
}

// --- money (Anthropic only: the Groq account is on its free plan) -----------

/**
 * Claude Haiku 5.5, US dollars per million tokens, which is also millionths of
 * a dollar per token. For prompts up to 100,000 tokens, and limits.js lets
 * none through that long. Read on 2026-12-25:
 * https://platform.claude.com/docs/en/models/haiku-5-5/overview
 */
export const PRICE = { input: 0.1, output: 0.5 }

/** Dollars a day for all runners together, unless AI_DAILY_BUDGET_USD says otherwise. */
export const DEFAULT_DAILY_BUDGET_USD = 1

/** The day's cap in millionths of a dollar. An unreadable setting means the default, never "no cap". */
export function dailyBudgetMicros(secret) {
  const given = String(secret ?? '').trim().replace(',', '.')
  const usd = given === '' ? NaN : Number(given)
  return Math.round((Number.isFinite(usd) && usd >= 0 ? usd : DEFAULT_DAILY_BUDGET_USD) * 1e6)
}

/** The most one call can cost: set aside before it is made. One token per character is well above real text. */
export const worstCaseMicros = (chars, maxTokens) => Math.ceil((chars + 200) * PRICE.input + maxTokens * PRICE.output)

/** What it did cost, from the provider's own count. */
export const usageMicros = (usage) => Math.ceil(
  ((usage?.input_tokens ?? 0) + (usage?.cache_creation_input_tokens ?? 0) * 1.25 + (usage?.cache_read_input_tokens ?? 0) * 0.1) * PRICE.input +
  (usage?.output_tokens ?? 0) * PRICE.output
)

// --- the app speaks one format, Claude another ------------------------------

const JSON_ONLY = 'Reply with one valid JSON object and nothing else: no code fence, no text before or after it.'

/**
 * The app's chat-completions request as a Claude request. Thinking is off, so
 * the length caps of limits.js mean the same as before: every token is reply.
 * No temperature: this model refuses one.
 *
 * @returns {object|null} null when there is nothing for the model to answer
 */
export function toClaude({ messages, maxTokens, json }) {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content)
  if (json) system.push(JSON_ONLY)
  const turns = messages.filter((m) => m.role !== 'system' && m.content.trim() !== '').map((m) => ({ role: m.role, content: m.content }))
  while (turns[0]?.role === 'assistant') turns.shift()
  if (turns.at(-1)?.role !== 'user') return null
  return {
    model: MODELS.anthropic[0],
    max_tokens: maxTokens,
    thinking: { type: 'disabled' },
    ...(system.length ? { system: system.join('\n\n') } : {}),
    messages: turns,
  }
}

const refusal = 'Na to ti ne morem odgovoriti. Če te skrbi zdravje, se obrni na zdravnika. Z vprašanji o svojem teku pa kar pridi.'

const problem = (status, code, message, extra = {}) => ({ status, body: { error: { code, message, ...extra } } })

/** Claude's answer in the format the app reads. JSON is checked here, as Groq checks its own. */
export function fromClaude(message, { json, kind }) {
  let text = (message?.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim()
  if (message?.stop_reason === 'refusal') {
    if (kind !== 'chat') return problem(422, 'provider_refused', 'Trener na to ne more odgovoriti.')
    text = refusal
  }
  if (json) {
    text = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
    try {
      JSON.parse(text)
    } catch {
      return problem(400, 'json_validate_failed', 'Odgovor ni bil popoln.')
    }
  }
  return { status: 200, body: { choices: [{ message: { role: 'assistant', content: text } }] } }
}

/**
 * A refused Claude call, in words for a runner. Anthropic's own text can name
 * the organisation, so it goes to the log and never to the app. Out of money
 * (its own monthly limit or no credit) is the same to a runner as a used-up day.
 *
 * @param {number|undefined} status - none when the request never got an answer
 */
export function claudeFailure(status, text, retryAfter, limit) {
  if (/usage limits|spend_limit|credit balance/i.test(text)) return problem(429, 'provider_daily', limit('per day').message, { retry_after: null })
  if (status === 429) {
    const busy = limit('', retryAfter)
    return problem(429, busy.code, busy.message, { retry_after: busy.retry_after })
  }
  return problem(502, 'upstream_unreachable', 'Trenerja trenutno ni bilo mogoče doseči.')
}
