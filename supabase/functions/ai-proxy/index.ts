/**
 * ai-proxy — the only thing that ever sees an AI provider's API key.
 *
 * The key used to live in VITE_GROQ_API_KEY, which Vite inlines into the
 * browser bundle: anyone who opened devtools could read it and spend against
 * the account. It now lives as a Supabase secret, readable only here.
 *
 * What this function does, in order:
 *   1. Requires a valid Supabase auth JWT — signed-out callers get 401.
 *   2. Checks the caller's entitlement (_shared/entitlements.js: trial, Start,
 *      Pro or comped), so the paywall is enforced where the money is spent
 *      rather than only in the UI — callers without access get 402.
 *   3. Counts the caller's AI calls in the last hour and today (midnight
 *      Europe/Ljubljana), and refuses past the limits, with a message the UI
 *      can show verbatim. Coach chat: Start 10 a day, Pro and trial 50.
 *   4. Validates the request (allow-listed model, capped payload, and a reply
 *      length capped per kind of call — see limits.js) so an authenticated
 *      user cannot turn the proxy into a free general-purpose LLM endpoint.
 *   5. Forwards to the chosen provider and returns the response in one format.
 *      Groq is the default; AI_PROVIDER=anthropic switches to Claude Haiku
 *      (providers.js), and then a daily spending cap applies as well.
 *
 *   GET names the provider in use, for the consent and privacy texts. A
 *   request that names another one is refused, so no message ever goes to a
 *   company the runner was not told about.
 *
 * Deploy and configure: see README.md next to this file.
 */

// @ts-ignore — resolved by Deno at deploy time, not by the app's toolchain.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.110.0'
// @ts-ignore — plain JS, shared with the app's test suite.
import { cappedMaxTokens, inputCharCap, providerLimit, reasoningEffort } from './limits.js'
// @ts-ignore — plain JS, shared with the app's test suite.
import { MODELS, chosenProvider, claudeFailure, dailyBudgetMicros, DEFAULT_PROVIDER, fromClaude, toClaude, usageMicros, worstCaseMicros } from './providers.js'
// @ts-ignore — plain JS, shared with the app and its tests.
import {
  AI_KINDS, dailyLimit, dailyLimitRefusal, localDateKey, planBuildUsable, reviewAllowed, startOfLocalDay, previousLocalWeekKey, unlimited,
} from '../_shared/entitlements.js'
import { loadAccess } from '../_shared/access.ts'
import { serveWithCors } from '../_shared/http.ts'
// @ts-ignore — plain JS, shared with the tests.
import { CORS_BASE } from '../_shared/cors.js'

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'

/** Calls per user per rolling hour. */
const RATE_LIMIT = 30
const RATE_WINDOW_MS = 60 * 60 * 1000

/**
 * Hard ceilings, independent of whatever the client asks for. The reply
 * length ceiling lives in limits.js: it depends on the kind of call.
 */
const MAX_MESSAGES = 40
// Input size: a ceiling per kind of call (limits.js inputCharCap, AUDIT S6).

// The app's origins only (AUDIT S12): serveWithCors adds Allow-Origin per request.
const cors: Record<string, string> = { ...CORS_BASE }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

/** Errors the client may show a user. Never leaks internals. */
const fail = (status: number, message: string, code: string, extra: Record<string, unknown> = {}) =>
  json({ error: { message, code, ...extra } }, status)

serveWithCors(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const provider = chosenProvider(Deno.env.get('AI_PROVIDER'))
  if (req.method === 'GET' && provider) return json({ provider })
  if (req.method !== 'POST') return fail(405, 'Method not allowed.', 'method_not_allowed')

  const providerKey = Deno.env.get(provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'GROQ_API_KEY')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!provider || !providerKey || !supabaseUrl || !serviceKey) {
    // Misconfiguration is our problem, not the runner's — say nothing useful
    // to an attacker, but log it for us.
    console.error(`ai-proxy misconfigured: ${provider ? `missing the ${provider} key or Supabase env` : 'AI_PROVIDER must be groq or anthropic'}`)
    return fail(500, 'Storitev trenutno ni na voljo.', 'server_misconfigured')
  }

  // --- 1. authentication --------------------------------------------------
  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!token) return fail(401, 'Za uporabo trenerja se je treba prijaviti.', 'unauthenticated')

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  const { data: userData, error: userErr } = await admin.auth.getUser(token)
  const user = userData?.user
  if (userErr || !user) {
    return fail(401, 'Seja je potekla. Prijavi se znova.', 'unauthenticated')
  }

  // --- 2. entitlement -----------------------------------------------------
  // The paywall in the UI decides what a runner is SHOWN. This decides what
  // they can SPEND. Without it, any signed-in user without access could skip
  // the app entirely and post here directly — which is the one thing the
  // paywall exists to prevent, since every AI call costs real money.
  //
  // The rule is _shared/entitlements.js, the same file the app reads, and
  // the rows it reads are ones the caller cannot write (users.trial_end is
  // read-only since migration_v6, subscriptions has no client write access).
  let ent
  try {
    ;({ ent } = await loadAccess(admin, user))
  } catch (err) {
    console.error('ai-proxy: entitlement lookup failed', (err as Error).message)
    // Fail CLOSED, as with the rate limit: if we cannot establish that the
    // caller has paid, we do not spend on their behalf.
    return fail(503, 'Storitev je trenutno preobremenjena. Poskusi čez nekaj minut.', 'entitlement_check_failed')
  }

  if (ent.tier === 'none') {
    return fail(
      402,
      ent.paymentsEnabled
        ? 'Tvoj dostop se je iztekel. Za trenerja izberi paket Start ali Pro.'
        : 'Tvoj brezplačni preizkus se je iztekel. Plačljiva paketa prihajata kmalu.',
      'not_premium'
    )
  }

  // The request body is read here, before the limits, because the limit
  // that applies depends on what kind of call it is.
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return fail(400, 'Neveljavna zahteva.', 'bad_request')
  }
  const kind = String(body.kind ?? '')
  // `kind` is written by the client, so it may only pick among kinds that
  // each have their own ceiling; an unknown one is refused.
  if (!AI_KINDS.includes(kind)) return fail(400, 'Neveljavna zahteva.', 'bad_kind')

  // The company this runner was told about must be the one that answers. An app
  // from before the choice existed names none, and its texts say Groq.
  if (String(body.provider ?? DEFAULT_PROVIDER) !== provider) {
    return fail(409, 'Ponudnik umetne inteligence se je zamenjal. Osveži aplikacijo in preberi posodobljeno besedilo.', 'provider_changed', { provider })
  }

  // --- 3. validate the request --------------------------------------------
  const model = String(body.model ?? '')
  if (!MODELS[provider].includes(model)) {
    return fail(400, 'Neveljavna zahteva.', 'model_not_allowed')
  }

  const messages = Array.isArray(body.messages) ? body.messages : null
  if (!messages || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return fail(400, 'Neveljavna zahteva.', 'bad_messages')
  }
  for (const m of messages) {
    const role = (m as Record<string, unknown>)?.role
    const content = (m as Record<string, unknown>)?.content
    if (!['system', 'user', 'assistant'].includes(String(role)) || typeof content !== 'string') {
      return fail(400, 'Neveljavna zahteva.', 'bad_messages')
    }
  }

  const totalChars = messages.reduce(
    (n: number, m: Record<string, unknown>) => n + String(m.content ?? '').length,
    0
  )
  if (totalChars > inputCharCap(kind)) {
    return fail(413, 'Zahteva je prevelika.', 'payload_too_large')
  }

  // Only the one response_format we use; nothing else is passed through.
  const jsonMode = (body.response_format as Record<string, unknown>)?.type === 'json_object'
  // Prose is capped at a chat reply's length whatever the request asks for,
  // so a coach prompt that was talked off topic cannot produce pages of it.
  const maxTokens = cappedMaxTokens(body.max_tokens, { kind, json: jsonMode })
  const claude = provider === 'anthropic' ? toClaude({ messages, maxTokens, json: jsonMode }) : null
  if (provider === 'anthropic' && !claude) return fail(400, 'Neveljavna zahteva.', 'bad_messages')
  const temperature = Math.min(Math.max(Number(body.temperature) || 0, 0), 2)

  const upstreamBody: Record<string, unknown> = {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
  }
  if (jsonMode) upstreamBody.response_format = { type: 'json_object' }
  const effort = reasoningEffort(kind, model)
  if (effort) upstreamBody.reasoning_effort = effort

  // --- 4. record the call, THEN check the limits including it (AUDIT S7) --
  // "Count, then insert" let parallel requests all pass the same count. Now
  // every request inserts its row first and counts afterwards: a burst sees
  // its own rows and is refused past the limit. A refused request removes
  // its row, so it costs the runner nothing. Recorded before the provider
  // call, so a failure upstream still counts against the hourly limit.
  const { data: usage, error: usageErr } = await admin
    .from('ai_usage')
    .insert({ user_id: user.id, kind })
    .select('id')
    .single()
  if (usageErr) {
    console.error('ai-proxy: could not record usage', usageErr.message)
    return fail(503, 'Storitev je trenutno preobremenjena. Poskusi čez nekaj minut.', 'usage_write_failed')
  }
  /** Refuse this request and take its usage row back. */
  const refuse = async (response: Response) => {
    const { error: dropErr } = await admin.from('ai_usage').delete().eq('id', usage.id)
    if (dropErr) console.error('ai-proxy: could not drop a refused call', dropErr.message)
    return response
  }

  // The creator has no limits at all, these included.
  if (!unlimited(ent.tier)) {
    const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString()
    const { count, error: countErr } = await admin
      .from('ai_usage')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      // Memory extraction is a side effect of a chat message, not a request the
      // runner made: it never counts against the hourly limit (AUDIT U6).
      .neq('kind', 'memory')
      .gte('created_at', since)
    if (countErr) {
      console.error('ai-proxy: rate-limit lookup failed', countErr.message)
      // Fail CLOSED: if we cannot count, we do not spend.
      return refuse(fail(503, 'Storitev je trenutno preobremenjena. Poskusi čez nekaj minut.', 'rate_check_failed'))
    }
    // `count` includes this request's own row (none for a memory call).
    if (kind !== 'memory' && (count ?? 0) > RATE_LIMIT) {
      return refuse(fail(
        429,
        `Dosegel si omejitev ${RATE_LIMIT} zahtev na uro. Poskusi znova čez kakšno uro.`,
        'rate_limited'
      ))
    }
  }

  // Today's calls of this kind, since midnight in Ljubljana. Only billable
  // ones: a call the provider refused (and the app retried on another
  // model) is not a message the runner sent twice.
  const perDay = dailyLimit(kind, ent.tier)
  if (Number.isFinite(perDay)) {
    const { count: today, error: todayErr } = await admin
      .from('ai_usage')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('kind', kind)
      .eq('billable', true)
      .gte('created_at', startOfLocalDay().toISOString())
    if (todayErr) {
      console.error('ai-proxy: daily-limit lookup failed', todayErr.message)
      return refuse(fail(503, 'Storitev je trenutno preobremenjena. Poskusi čez nekaj minut.', 'rate_check_failed'))
    }
    // Calls before this one: the count includes its own row.
    const refusal = dailyLimitRefusal({ kind, tier: ent.tier, usedToday: Math.max(0, (today ?? 0) - 1) })
    if (refusal) return refuse(fail(refusal.status, refusal.message, refusal.code, { limit: refusal.limit }))
  }

  // --- 4b. a plan is described only under a build the server reserved ----
  // The plan-build limits (Start once a month, Pro 5 a day, trial one plan)
  // are decided when the `entitlement` function reserves the build; here a
  // plan call must name that build, recent and with calls left (the app's
  // model fallbacks and one stricter retry).
  if (kind === 'plan') {
    const buildId = String(body.build_id ?? '')
    const refused = () =>
      refuse(fail(403, 'Za nov načrt ga je treba sestaviti znova. Poskusi še enkrat.', 'plan_build_required'))
    if (!/^[0-9a-f-]{36}$/i.test(buildId)) return refused()
    const { data: build, error: buildErr } = await admin
      .from('plan_builds')
      .select('id, created_at, ai_calls')
      .eq('id', buildId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (buildErr) {
      console.error('ai-proxy: plan build lookup failed', buildErr.message)
      return refuse(fail(503, 'Storitev je trenutno preobremenjena. Poskusi čez nekaj minut.', 'rate_check_failed'))
    }
    if (!planBuildUsable(build)) return refused()
    // Counted only if nobody else counted it in between (two tabs).
    const { data: bumped } = await admin
      .from('plan_builds')
      .update({ ai_calls: build.ai_calls + 1 })
      .eq('id', build.id)
      .eq('ai_calls', build.ai_calls)
      .select('id')
    if (!bumped?.length) return refused()
  }

  // --- 4c. the weekly review: one per runner per week ---------------------
  // Claimed BEFORE the call: the row's primary key (runner, week) means a
  // second request for the same week, from any tab or device, is refused
  // instead of paid for. The week is the server's (Ljubljana), not the app's.
  let reviewWeek: string | null = null
  if (kind === 'review') {
    if (!reviewAllowed(ent.tier)) {
      return refuse(fail(403, 'Tedenski pregled napredka je del paketa Pro.', 'review_locked'))
    }
    if (!jsonMode) return refuse(fail(400, 'Neveljavna zahteva.', 'bad_request'))
    reviewWeek = previousLocalWeekKey()
    const { error: claimErr } = await admin
      .from('weekly_reviews')
      .insert({ user_id: user.id, week_start: reviewWeek, status: 'pending' })
    if (claimErr) {
      if (claimErr.code === '23505') return refuse(fail(409, 'Pregled tega tedna je že pripravljen.', 'review_exists'))
      console.error('ai-proxy: could not claim the weekly review', claimErr.message)
      return refuse(fail(503, 'Storitev je trenutno preobremenjena. Poskusi čez nekaj minut.', 'review_claim_failed'))
    }
  }
  // Nothing was generated (the call failed before or at the provider): let
  // the app try again later. A review that WAS generated is never redone.
  const releaseReview = async () => {
    if (!reviewWeek) return
    await admin.from('weekly_reviews').delete().eq('user_id', user.id).eq('week_start', reviewWeek).eq('status', 'pending')
  }

  // --- 5. forward ---------------------------------------------------------
  const notBillable = async () => {
    const { error: markErr } = await admin.from('ai_usage').update({ billable: false }).eq('id', usage.id)
    if (markErr) console.error('ai-proxy: could not mark a failed call', markErr.message)
  }

  let answer: Answer
  if (claude) {
    // The day's money, for all runners together. Set aside before the call.
    const day = localDateKey()
    const reserved = worstCaseMicros(totalChars, maxTokens)
    const { data: within, error: spendErr } = await admin.rpc('reserve_ai_spend', {
      p_day: day, p_micros: reserved, p_cap: dailyBudgetMicros(Deno.env.get('AI_DAILY_BUDGET_USD')),
    })
    if (spendErr || within !== true) {
      await releaseReview()
      if (spendErr) {
        console.error('ai-proxy: spending cap lookup failed', spendErr.message)
        return refuse(fail(503, 'Storitev je trenutno preobremenjena. Poskusi čez nekaj minut.', 'spend_check_failed'))
      }
      console.warn('ai-proxy: the daily spending cap is reached')
      return refuse(fail(429, providerLimit('per day').message, 'provider_daily'))
    }
    const { spent, ...result } = await askClaude(claude, providerKey, { json: jsonMode, kind })
    answer = result
    // No answer at all may still have been charged: then the reserve stays.
    if (spent !== null) {
      const { error: settleErr } = await admin.rpc('settle_ai_spend', { p_day: day, p_reserved: reserved, p_actual: spent })
      if (settleErr) console.error('ai-proxy: could not settle the spending', settleErr.message)
    }
  } else {
    answer = await askGroq(upstreamBody, providerKey)
  }

  // Refused upstream: the hourly limit still counts it, the daily one does not.
  if (answer.status !== 200) {
    await notBillable()
    await releaseReview()
  } else if (reviewWeek) {
    // Stored here, by the server, so the app never needs to ask twice.
    let content: unknown = null
    try {
      content = JSON.parse(JSON.parse(answer.text)?.choices?.[0]?.message?.content ?? 'null')
    } catch {
      content = null
    }
    const { error: saveErr } = await admin
      .from('weekly_reviews')
      .update({ status: 'ready', content: content ?? {} })
      .eq('user_id', user.id)
      .eq('week_start', reviewWeek)
    if (saveErr) console.error('ai-proxy: could not store the weekly review', saveErr.message)
  }

  // Pass the provider's status through so the client's existing handling
  // (404 → next model, 429 → wait, 413 → smaller budget) keeps working, but
  // never forward upstream headers.
  return new Response(answer.text, {
    status: answer.status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
})

/** A provider's answer: a status the app understands and a chat-completions body. */
type Answer = { status: number; text: string }

const asAnswer = ({ status, body }: { status: number; body: unknown }): Answer => ({ status, text: JSON.stringify(body) })

async function askGroq(body: Record<string, unknown>, key: string): Promise<Answer> {
  let upstream: Response
  try {
    upstream = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch (err) {
    console.error('ai-proxy: upstream fetch failed', err)
    return asAnswer({ status: 502, body: { error: { message: 'Trenerja trenutno ni bilo mogoče doseči.', code: 'upstream_unreachable' } } })
  }
  const text = await upstream.text()

  // What the account has left, for the function's log: the limits belong to the
  // Groq account, so this is the only place that sees the real ones.
  const left = (name: string) =>
    `${upstream.headers.get(`x-ratelimit-remaining-${name}`)}/${upstream.headers.get(`x-ratelimit-limit-${name}`)}`
  console.log(`groq ${body.model} ${upstream.status} requests/day ${left('requests')} tokens/min ${left('tokens')}`)

  // The provider's limit in Slovenian; its own text names our organisation.
  if (upstream.status === 429) return asAnswer({ status: 429, body: { error: providerLimit(text, upstream.headers.get('retry-after')) } })
  return { status: upstream.ok ? 200 : upstream.status, text }
}

/** @returns the answer, and what it cost in millionths of a dollar (null: unknown) */
async function askClaude(
  request: Record<string, unknown>,
  key: string,
  opts: { json: boolean; kind: string },
): Promise<Answer & { spent: number | null }> {
  // Loaded only when Claude is the provider, so Groq calls do not wait for it.
  // @ts-ignore — resolved by Deno at deploy time.
  const { default: Anthropic } = await import('npm:@anthropic-ai/sdk@1.25.0')
  const client = new Anthropic({ apiKey: key, maxRetries: 0, timeout: 60_000 })
  try {
    const message = await client.messages.create(request)
    const { input_tokens, output_tokens } = message.usage
    console.log(`claude ${opts.kind} ${message.stop_reason} tokens in ${input_tokens} out ${output_tokens}`)
    return { ...asAnswer(fromClaude(message, opts)), spent: usageMicros(message.usage) }
  } catch (err) {
    const { status, message, headers } = err as { status?: number; message: string; headers?: Headers }
    console.error('ai-proxy: claude call failed', status, message)
    const failure = claudeFailure(status, message ?? '', headers?.get?.('retry-after') ?? null, providerLimit)
    // An error status is not charged; a broken connection may have been.
    return { ...asAnswer(failure), spent: status ? 0 : null }
  }
}
