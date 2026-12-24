/**
 * limits.js — how long a reply the proxy will pay for.
 *
 * Plain JavaScript on purpose: index.ts imports it under Deno, and the app's
 * test suite imports the same file under Node (tests/ai-limits.test.mjs).
 *
 * The ceiling depends on what is being asked for, not on what the request
 * says it wants:
 *
 *   text      Anything that is not JSON mode is prose a runner reads: a chat
 *             reply, a one-line reaction, the daily message. It gets the chat
 *             ceiling whatever `kind` and `max_tokens` claim, so a prompt that
 *             was talked into writing an essay is cut off at a chat's length.
 *   JSON      The app's structured calls. Each kind has its own ceiling; a
 *             JSON call with no known kind gets the smallest useful one.
 *
 * `kind` is sent by the client, so it only ever selects among ceilings that
 * are all acceptable, and the large ones are reachable only in JSON mode,
 * where the provider returns a JSON object and nothing else.
 */

/** Non-JSON replies. Matches the app's chat budget (src/core/ai-limits.js). */
export const TEXT_MAX_OUTPUT_TOKENS = 1024

/** JSON-mode replies, by kind. */
export const JSON_MAX_OUTPUT_TOKENS = {
  memory: 400,
  adapt: 2048,
  plan: 6000,
  review: 700,
}

/** A JSON call that does not say what it is. */
export const JSON_DEFAULT_OUTPUT_TOKENS = 1024

/** Tokens requested when the client sends no usable max_tokens. */
export const DEFAULT_OUTPUT_TOKENS = 1024

/** The ceiling for one request. */
export function outputTokenCap({ kind = '', json = false } = {}) {
  if (!json) return TEXT_MAX_OUTPUT_TOKENS
  // Own keys only: `kind` is the caller's text, and "constructor" is not a kind.
  return Object.hasOwn(JSON_MAX_OUTPUT_TOKENS, String(kind)) ? JSON_MAX_OUTPUT_TOKENS[String(kind)] : JSON_DEFAULT_OUTPUT_TOKENS
}

/** What is actually sent upstream: the request's max_tokens, never above the ceiling. */
export function cappedMaxTokens(requested, opts) {
  const cap = outputTokenCap(opts)
  const n = Math.floor(Number(requested))
  return Math.min(Number.isFinite(n) && n > 0 ? n : DEFAULT_OUTPUT_TOKENS, cap)
}

/**
 * Input ceilings in characters (system prompt + every message), by kind
 * (AUDIT S6). Without them every kind accepted 60,000 characters, so the
 * proxy worked as a general LLM for anyone with access. Each ceiling sits
 * well above what the app sends for that kind (persona ~3,300 characters
 * plus the runner's context), so a real request never meets it.
 */
export const INPUT_CHAR_CAPS = {
  chat: 30_000,
  memory: 16_000,
  reaction: 16_000,
  motd: 16_000,
  review: 16_000,
  adapt: 30_000,
  plan: 60_000,
}

/**
 * Short answers that need no long think. The model's hidden reasoning comes out
 * of the same output budget, and too much of it cuts a small JSON reply in half
 * (Groq then answers 400 json_validate_failed). The chat and plans think freely.
 */
const QUICK_KINDS = new Set(['memory', 'review', 'motd', 'reaction'])
export const reasoningEffort = (kind, model) =>
  QUICK_KINDS.has(kind) && String(model).startsWith('openai/gpt-oss') ? 'low' : null

/**
 * The provider's own limit, in words a runner can use (Groq answers 429 with an
 * English message that names the organisation). Two cases: the minute's
 * allowance, where waiting helps, and the day's, where it does not.
 *
 * @param {string} body - the upstream body
 * @param {string|null} [retryAfter] - the upstream Retry-After header, seconds
 */
export function providerLimit(body, retryAfter = null) {
  const daily = /per day|\((?:RPD|TPD)\)/i.test(String(body ?? ''))
  const wait = Number(retryAfter)
  return {
    code: daily ? 'provider_daily' : 'provider_busy',
    message: daily
      ? 'Trener je za zdaj porabil vse odgovore. Poskusi znova čez nekaj ur. Načrt in vpis tekov ta čas delujeta kot vedno.'
      : 'Trener ima zdaj preveč vprašanj hkrati. Počakaj minuto in poskusi znova.',
    retry_after: Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : null,
  }
}

/** The input ceiling for one request; an unknown kind gets the smallest. */
export function inputCharCap(kind) {
  return Object.hasOwn(INPUT_CHAR_CAPS, String(kind)) ? INPUT_CHAR_CAPS[String(kind)] : 16_000
}
