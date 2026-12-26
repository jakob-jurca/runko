/**
 * ai.js — every call to the AI provider lives here.
 *
 * AI INTEGRATION POINT (central):
 * All of Runko's "coach intelligence" flows through callAi(), which posts to
 * our own Supabase Edge Function (supabase/functions/ai-proxy). The rest of
 * the app never talks to a provider directly — it uses the purpose-built
 * helpers below (askCoach, describePlanSkeleton, adaptWeeklyPlan,
 * coachReaction, motivationalMessage).
 *
 * SECURITY: the browser holds no AI credential. The provider's key is a Supabase
 * secret readable only by the Edge Function, which additionally requires a
 * valid auth JWT and rate-limits per user. The server also chooses the
 * provider (ai-provider.js); this file only follows.
 */
import { IS_DEV, SUPABASE_URL, aiAllowed } from './env'
import { supabase } from './supabase'
import { t } from './strings'
import { isBodyGoal } from './planning/goals.js'
import { planBlocks, mergeDescriptions } from './plan-words.js'
import {
  COACH_PERSONA,
  buildCoachSystemPrompt,
  buildRunnerContext,
  detectLanguage,
  sanitizeChatReply,
  againstAdviceContext,
  classifyCoachMessage,
  offTopicReply,
  modelTurns,
  quoteData,
  DATA_NOT_INSTRUCTIONS,
} from './coach-prompt'
import { runnerGender, neutralForms, showsGender, withoutEmoji } from './coach-words.js'
import { aiProvider, setAiProvider, PROVIDERS, DEFAULT_PROVIDER } from './ai-provider.js'
import { OUTPUT_TOKENS, fitMessagesToCap, inputCharCap } from './ai-limits'
// The knowledge base (137 kB of Markdown, parsed on load) is fetched only
// when a chat or plan prompt is built, not with the app (AUDIT P2).
const loadKnowledge = () => import('./knowledge')
import { buildExtractionPrompt, parseExtractedMemories } from './memory'
import { shouldExtractMemories } from './memory-signals.js'

/**
 * Every AI call goes through our own Edge Function, never to Groq directly.
 *
 * The Groq key used to be VITE_GROQ_API_KEY, which Vite inlines into the
 * browser bundle — readable by anyone with devtools. It now lives as a
 * Supabase secret that only supabase/functions/ai-proxy can read. The proxy
 * also requires a signed-in user and rate-limits per user.
 */
const API_URL = `${SUPABASE_URL}/functions/v1/ai-proxy`
// Groq models, tried in order — a 404 (retired slug) falls through to the next.
// llama-3.3-70b-versatile is gone from Groq: trying it first cost every message a
// failed call, which also counted towards the runner's hourly limit.
const MODELS = PROVIDERS.groq.models
// Every model has its own daily allowance (100 requests on the free tier). Notes
// nobody reads as prose go to the small one first and leave the other to the chat.
const MODELS_BY_KIND = { memory: [...MODELS].reverse() }
// At the provider's limit these stop instead of moving on to the small model: its
// Slovenian and its advice are not good enough to be read (DECISIONS.md P9). The
// chat says so, a plan keeps its built-in texts, the daily line its own.
const NO_SMALL_MODEL_AT_LIMIT = new Set(['chat', 'plan', 'motd', 'reaction', 'review'])

/** The coach's character without the chat's fact sheet: for one-liners, at half the tokens. */
const COACH_VOICE = COACH_PERSONA.split('\nFACTS (')[0]
/** Prose for a runner whose sex we do not know. */
const forAnyone = (text) => neutralForms(withoutEmoji(text))

/**
 * Groq's free tier caps tokens-per-minute PER REQUEST, and the figure it
 * checks is prompt + max_tokens together. Asking for a big completion on top
 * of a big prompt returns 413 "Request too large" before any work happens —
 * which is how a 15-week plan silently fell back to generic text.
 *
 * So the output budget is trimmed to fit the ceiling instead of being sent
 * blind. Raise this if the account moves off the free tier.
 */
const TPM_LIMIT = 8000
const TPM_SAFETY_MARGIN = 400

/** ~4 characters per token, matching core/knowledge.js. */
const estimateTokens = (text) => Math.ceil((text || '').length / 4)

const FRIENDLY_QUOTA = t.errors.aiQuota
const FRIENDLY_GENERIC = t.errors.aiGeneric

/** Proxy refusals no retry can change; their message is shown as-is. */
const FINAL_CODES = new Set([
  'rate_limited', 'not_premium', 'chat_limit', 'daily_limit', 'plan_build_required', 'bad_kind',
  'review_exists', 'review_locked', 'provider_refused',
])

/** Human-readable message for any error thrown from this module. */
export function friendlyAiMessage(err) {
  return err?.friendly || FRIENDLY_GENERIC
}

// COACH_PERSONA now lives in ./coach-prompt.js (imported above) so that the
// personality, the reply rules and the context builder sit together.

/**
 * Every prompt that produces text a RUNNER reads must pin the language.
 * Instructions stay English (models follow them best that way); only the
 * output is Slovenian. Missing this is why the post-run reaction came back
 * as "Nice work, 11km at about 6:45/km".
 *
 * askCoach is the deliberate exception — it mirrors whatever the runner
 * wrote, so it must not be forced.
 */
const IN_SLOVENIAN =
  '\n\nWrite your output in SLOVENIAN — natural, idiomatic Slovenian, not a' +
  ' translation of English phrasing. Say "ti", never "vi". Never reply in English.'

const DEBUG = IS_DEV
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

if (DEBUG) {
  console.log('[ai] proxying AI calls through', API_URL)
}

/**
 * The caller's Supabase access token. The proxy rejects anything without a
 * valid one, so there is no anonymous path to the AI.
 */
async function authToken() {
  const { data } = await supabase.auth.getSession()
  return data?.session?.access_token ?? null
}

/**
 * Low-level call to the proxy.
 *  - Tries each model in MODELS: 404 (retired slug) and 5xx skip to the next.
 *  - 429 waits for the provider's Retry-After (capped) and retries the same
 *    model once before moving on.
 *  - 400 retries once with a smaller output budget (max_tokens too high).
 * Every thrown error carries a `.friendly` message for the UI.
 * @param {object} opts
 * @param {string} opts.system - system prompt text
 * @param {Array<{role: 'user'|'assistant', content: string}>} opts.messages
 * @param {boolean} [opts.json] - the prompt requests a JSON response
 * @param {number} [opts.maxTokens] - output token cap (plans need more room)
 * @returns {Promise<string>} model text output
 */
async function callAi({ system, messages, json = false, maxTokens = OUTPUT_TOKENS.chat, kind = null, extra = null }) {
  // Every AI call passes here, so this is the one place the choice is kept.
  if (!aiAllowed()) {
    const err = new Error('The runner has not allowed AI processing.')
    err.code = 'ai_not_allowed'
    err.friendly = t.mobile.ai.off
    throw err
  }
  const provider = aiProvider()
  const groq = provider === DEFAULT_PROVIDER
  const token = await authToken()
  if (!token) {
    const err = new Error('No Supabase session — the AI proxy requires a signed-in user.')
    err.friendly = t.errors.aiSignedOut
    throw err
  }

  // The proxy refuses a request over its input ceiling for this kind (S6):
  // long chat histories lose their oldest turns instead.
  const fitted = kind ? fitMessagesToCap(system, messages, inputCharCap(kind)) : messages
  const apiMessages = [
    ...(system ? [{ role: 'system', content: system }] : []),
    ...fitted.map((m) => ({ role: m.role, content: m.content })),
  ]

  // Groq only: trim the completion budget so prompt + output stays inside the per-request
  // ceiling. Without this the call is rejected outright rather than truncated.
  const promptTokens = apiMessages.reduce((n, m) => n + estimateTokens(m.content), 0)
  const headroom = TPM_LIMIT - promptTokens - TPM_SAFETY_MARGIN
  if (groq && headroom < maxTokens) {
    if (DEBUG) {
      console.log(
        `[ai] prompt ~${promptTokens} tokens; trimming max_tokens ${maxTokens} → ` +
          `${Math.max(512, headroom)} to stay under the ${TPM_LIMIT} TPM ceiling.`
      )
    }
    maxTokens = Math.max(512, headroom)
  }

  let lastErr = null
  let busy = false // some model is only out of this minute's allowance

  for (const model of groq ? MODELS_BY_KIND[kind] ?? MODELS : PROVIDERS[provider].models) {
    let budget = maxTokens
    let retried429 = false
    let retriedJson = false

    for (let attempt = 0; attempt < 3; attempt++) {
      const body = {
        model,
        messages: apiMessages,
        // Low: at 0.8 the small models invent Slovenian words (DECISIONS.md P9).
        temperature: json ? 0.4 : 0.3,
        max_tokens: budget,
        // Groq's OpenAI-compatible JSON mode — the model can only emit a
        // valid JSON object, which kills the "here's your plan:" preamble
        // small models like to add.
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }
      if (DEBUG) console.log('[ai] request →', model, `(attempt ${attempt + 1}, max_tokens ${budget})`, body)

      let res, raw
      try {
        res = await fetch(API_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ...body, kind, provider, ...(extra || {}) }),
        })
        raw = await res.text()
      } catch (networkErr) {
        if (DEBUG) console.log('[ai] network error ←', model, networkErr)
        networkErr.friendly = FRIENDLY_GENERIC
        throw networkErr
      }
      if (DEBUG) console.log('[ai] response ←', model, `HTTP ${res.status}`, raw)

      let data = null
      try {
        data = JSON.parse(raw)
      } catch {
        /* non-JSON body; handled below */
      }

      // Groq reports failures with the HTTP status; a 200 carrying an `error`
      // object is treated as a server-side failure. (error.code is a string
      // like "model_not_found", so never use it as a status.)
      const status = !res.ok ? res.status : data?.error ? 500 : 200

      if (status === 200) {
        const text = data?.choices?.[0]?.message?.content
        if (text) return text
        lastErr = new Error(`AI (${model}) returned an empty response.`)
        lastErr.friendly = FRIENDLY_GENERIC
        break // next model
      }

      const detail = data?.error?.message || raw?.slice(0, 200) || ''
      const code = data?.error?.code

      // Another company answers now: the screens ask the runner about it first.
      if (code === 'provider_changed') {
        setAiProvider(data.error.provider)
        const stop = new Error('ai-proxy: the AI provider has changed')
        stop.code = code
        stop.friendly = detail || FRIENDLY_GENERIC
        throw stop
      }

      // A refusal aimed at the CALLER is final — another model or a smaller
      // budget cannot help.
      //
      // A 401 arrives in one of two shapes. Our proxy answers
      // { error: { code: 'unauthenticated' } } with a message written for a
      // runner. But Supabase's own gateway rejects an expired or malformed
      // JWT *before* the function runs, and answers in its own shape —
      // { code: 'UNAUTHORIZED_NO_AUTH_HEADER', message: '...' } — with an
      // English message meant for developers. Keying only on our code meant
      // an expired session showed "could not reach the coach", sending the
      // runner to check their connection when the fix is to sign in again.
      // 402 not_premium is equally final: the trial has ended, and no model
      // or budget changes that. Its message is the paywall's, written for a
      // runner, so it is shown as-is.
      // The daily limits (chat_limit, daily_limit) and a plan described
      // without a reserved build are just as final, and their messages are
      // written for the runner too.
      const unauthenticated = status === 401 || code === 'unauthenticated'
      if (unauthenticated || FINAL_CODES.has(code)) {
        const stop = new Error(`ai-proxy ${code || status}: ${detail}`)
        stop.code = code || null
        stop.friendly = unauthenticated
          ? // only our own message is fit to show; the gateway's is not
            (code === 'unauthenticated' && detail) || t.errors.aiSignedOut
          : detail || (code === 'not_premium' ? t.errors.aiNotPremium : FRIENDLY_QUOTA)
        throw stop
      }

      lastErr = new Error(`AI error ${status} (${model}): ${detail}`)
      // Out for the day: waiting ten seconds or a minute does not help.
      const usedUp = status === 429 && (code === 'provider_daily' || /per day/i.test(detail))
      if (status === 429 && !usedUp) busy = true
      lastErr.friendly = status !== 429 ? FRIENDLY_GENERIC : busy ? FRIENDLY_QUOTA : t.errors.aiUsedUp
      if (usedUp && NO_SMALL_MODEL_AT_LIMIT.has(kind)) throw lastErr
      if (usedUp) break // next model

      // 413 = prompt + max_tokens over the per-request ceiling; 400 can also
      // be an output-budget rejection. Halve and retry before giving up.
      // The JSON came out broken, usually cut off by a long think: a smaller
      // budget makes that worse, so once more with the same one.
      if (code === 'json_validate_failed') {
        if (retriedJson) throw lastErr
        retriedJson = true
        continue
      }
      if ((status === 400 || status === 413) && budget > 1024) {
        budget = Math.max(1024, Math.floor(budget / 2))
        if (DEBUG) console.log(`[ai] ${status} — retrying ${model} with max_tokens ${budget}`)
        continue
      }
      if (status === 429 && !retried429) {
        // Rate limits on Groq are short-lived; the Retry-After header (or the
        // "try again in 7.5s" in the message) says how long to wait.
        retried429 = true
        const header = Number(data?.error?.retry_after)
        const fromMessage = Number(/try again in ([\d.]+)s/i.exec(detail)?.[1])
        const retryAfter = header || fromMessage || 3
        await sleep(Math.min(Math.ceil(retryAfter), 10) * 1000)
        continue
      }
      if (status === 429 && NO_SMALL_MODEL_AT_LIMIT.has(kind)) throw lastErr
      if (status === 404 || status === 413 || status === 429 || status >= 500) break // next model
      throw lastErr // other 4xx (bad key, malformed request) won't improve
    }
  }
  throw lastErr
}

/** Builds the context block the coach sees before every conversation. */
export function buildCoachContext(profile, plan, workouts = [], { totalWeeks } = {}) {
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const lines = [
    `Today's date: ${today}`,
    DATA_NOT_INSTRUCTIONS,
    `Runner profile:`,
    `- Name: ${profile?.name || 'Unknown'}`,
    `- Fitness level: ${profile?.fitness_level || 'unknown'}`,
    Number(profile?.target_distance_km) > 0
      ? `- Goal: ${profile.target_distance_km} km` +
        (profile.event_date ? ` on ${profile.event_date}` : ' (no date set)')
      : `- Goal: general fitness`,
  ]
  if (profile?.age) lines.push(`- Age: ${profile.age}`)
  if (profile?.coach_notes) lines.push(`- Notes from the runner: "${quoteData(profile.coach_notes, 600)}"`)
  const goalPlan = plan?.plan_json?.goal_plan
  if (goalPlan) lines.push(...goalContextLines(goalPlan))
  const planning = plan?.plan_json?.planning
  if (planning?.explain) {
    lines.push(
      `- Plan type: ${planning.explain.scenario} (goal verdict: ${planning.explain.verdict}` +
        `${planning.explain.adopted_goal_text ? `, built for ${planning.explain.adopted_goal_text}` : ''})`
    )
    if (planning.against_advice) {
      lines.push(againstAdviceContext(planning))
    } else if (planning.explain.verdict === 'unsafe' && planning.explain.original_goal_text) {
      lines.push(`- Their original goal (${planning.explain.original_goal_text}) was judged unsafe in the time available.`)
    }
  }
  if (plan?.plan_json?.days) {
    const weekLabel = totalWeeks
      ? `week ${plan.week_number} of ${totalWeeks}`
      : `week ${plan.week_number}`
    lines.push(
      '',
      `Current training plan (${weekLabel}, focus: ${plan.plan_json.focus || 'n/a'}):`,
      // Include the prescribed pace/purpose so the coach can answer "how fast
      // should this be?" from the plan instead of guessing.
      ...plan.plan_json.days.map(
        (d) =>
          `- ${d.day}: ${d.title}` +
          (d.time_based
            ? `${d.duration_min ? ` (${d.duration_min} min${d.segments?.[1]?.text ? `: ${d.segments[1].text}` : ''})` : ''}`
            : `${d.distance_km ? ` (${d.distance_km} km)` : ''}${d.pace ? ` at ${d.pace}` : ''}`) +
          `${d.purpose ? ` — ${d.purpose}` : ''}`
      )
    )
  }
  if (workouts.length) {
    lines.push(
      '',
      `Recent logged runs (newest first):`,
      ...workouts
        .slice(0, 8)
        .map(
          (w) =>
            `- ${w.date}: ${w.distance} km in ${w.duration} min, effort ${w.effort}/5${
              w.notes ? `, notes: "${quoteData(w.notes)}"` : ''
            }`
        )
    )
  }
  return lines.join('\n')
}

/**
 * AI INTEGRATION POINT — Coach chat.
 * history: prior chat messages ({role, content}), newest last.
 */
export async function askCoach({
  profile,
  memories = [],
  plans = [],
  currentWeek = null,
  workouts = [],
  history = [],
  healthBreak = null,
}) {
  // The newest thing the runner said drives both the language choice and
  // which knowledge documents get pulled in.
  const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content || ''

  // The coach is a running coach, not a general assistant. A message that is
  // plainly about something else gets the one-line redirect here, with no
  // model call: nothing to pay for, and nothing a clever prompt can bend.
  // Everything less clear-cut goes to the model, whose prompt carries the
  // same scope rules (coach-prompt.js).
  if (classifyCoachMessage(lastUser) === 'out') {
    return offTopicReply({ hasPlan: plans.length > 0 })
  }

  // Only from how the runner writes; the health profile's sex never goes to the AI.
  const gender = runnerGender([profile?.coach_notes, ...history.filter((m) => m.role === 'user').map((m) => m.content)])
  const { buildKnowledgeBlock, KNOWLEDGE_BUDGETS } = await loadKnowledge()
  const system = buildCoachSystemPrompt({
    message: lastUser,
    context: buildRunnerContext({ profile, memories, plans, currentWeek, workouts, healthBreak, message: lastUser }),
    knowledge: buildKnowledgeBlock({
      situations: ['chat'],
      text: lastUser,
      budgetTokens: KNOWLEDGE_BUDGETS.chat,
    }),
    language: detectLanguage(lastUser),
    gender,
  })

  const reply = await callAi({
    system,
    // The AI context stays at the last 20 messages even though the screen
    // shows more — see core/db.js getChatMessages.
    // Error bubbles out, consecutive runner turns joined (F6).
    messages: modelTurns(history.slice(-20)),
    maxTokens: OUTPUT_TOKENS.chat,
    kind: 'chat',
  })
  // The prompt bans markdown, emoji and gendered guesses; this makes sure of it.
  const clean = sanitizeChatReply(withoutEmoji(reply))
  return gender ? clean : neutralForms(clean)
}

/**
 * AI INTEGRATION POINT — coach memory extraction.
 * Runs after a chat exchange and returns only durable facts (usually none).
 * Cheap on purpose: small budget, low temperature, JSON mode.
 * Storage is the caller's job — see core/memory.js.
 *
 * @returns {Promise<Array<{content: string, category: string}>>}
 */
export async function extractMemories({ userMessage, coachReply, existing = [] }) {
  // An off-topic message was answered with the fixed redirect: there is
  // nothing about the runner's training in it to remember, so no call.
  if (classifyCoachMessage(userMessage) === 'out') return []
  // Only a message that likely holds a durable fact is worth a call (U6, F7):
  // most chat messages are questions and used to cost a second call for nothing.
  if (!shouldExtractMemories(userMessage)) return []
  try {
    const text = await callAi({
      system:
        'You extract durable, training-relevant facts about a runner for a coaching' +
        ' assistant. You are conservative: most exchanges yield nothing. You output JSON only.' +
        IN_SLOVENIAN,
      messages: [
        { role: 'user', content: buildExtractionPrompt({ userMessage, coachReply, existing }) },
      ],
      json: true,
      maxTokens: OUTPUT_TOKENS.memory,
      kind: 'memory',
    })
    const facts = parseExtractedMemories(text, { existing })
    if (IS_DEV) {
      console.log(
        facts.length
          ? `[memory] extracted ${facts.length} new fact(s): ` +
              facts.map((f) => `[${f.category}] ${f.content}`).join(' | ')
          : '[memory] nothing durable in this exchange (the usual outcome).'
      )
    }
    return facts
  } catch (err) {
    // Memory is an enhancement; never let it break a chat reply.
    if (IS_DEV) console.warn('[memory] extraction failed (ignored):', err.message)
    return []
  }
}

// ---------------------------------------------------------------------------
// Onboarding intake
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Plan generation & adaptation
// ---------------------------------------------------------------------------

/** Shared description of the 7-day shape the model must return for each week. */
const DAYS_SCHEMA = `{
  "day": "Monday",
  "type": "easy" | "tempo" | "long" | "interval" | "cross" | "rest",
  "title": "<short workout name>",
  "description": "<1-2 sentence instruction>",
  "distance_km": <number, 0 for rest/cross>,
  "duration_min": <number, 0 for rest>,
  "pace": "<target pace as min:ss/km, or an effort cue like 'conversational, RPE 3/5' where a pace makes no sense (rest, cross-training)>",
  "purpose": "<ONE short line on why this session exists, e.g. 'builds aerobic base'>"
}
Each week's "days" array must contain all 7 days, Monday through Sunday.
Every day object must include ALL of the keys above — including "pace" and
"purpose" on rest days ("pace": "rest", "purpose": "lets adaptation happen").`

const WEEK_SCHEMA_PROMPT = `Respond ONLY with valid JSON, no prose before or after, matching exactly this shape:
{
  "focus": "<one-line theme for the week>",
  "days": [ <7 day objects> ]
}
where each day object is:
${DAYS_SCHEMA}`


/**
 * AI INTEGRATION POINT — Plan adaptation (premium).
 * Rewrites one week of the plan based on what the runner actually did.
 * Used both for the weekly rollover (adapt the new week from last week's
 * logs) and for immediate triggers (missed or very hard workout).
 *
 * The week's calculated metadata (phase, volume target, paces) is preserved
 * by the caller — see mergeAdapted() in core/plan.js.
 *
 * @param {object} profile
 * @param {object} opts
 * @param {number} opts.weekNumber - the week being rewritten
 * @param {object} [opts.basePlan] - that week's current plan_json, if any
 * @param {Array} [opts.recentWorkouts] - logged runs to adapt from
 * @param {'missed'|'hard'|'weekly'} [opts.trigger]
 */
export async function adaptWeeklyPlan(profile, { weekNumber, basePlan, recentWorkouts = [], trigger = 'weekly' }) {
  const triggerText = {
    missed: 'The runner just MISSED a planned workout. Ease back into volume, do not punish the missed session.',
    hard: 'The runner just logged a VERY HARD workout (effort 4-5/5). Add recovery and reduce intensity early in the week.',
    weekly:
      'A new training week is starting. Adapt it to how the previous week actually went — reduce volume if workouts were missed or felt very hard, progress normally if they went well.',
  }[trigger]

  // Weeks from the workout library are adjusted, never rewritten.
  const easing = (basePlan?.days || []).some((d) => d.kind)
  const text = await callAi({
    system:
      'You are an expert running coach who adapts training plans based on athlete feedback.' +
      IN_SLOVENIAN,
    messages: [
      {
        role: 'user',
        content: `${buildCoachContext(profile, null, recentWorkouts)}

${triggerText}
${
  basePlan
    ? `The originally planned week ${weekNumber} was:\n${JSON.stringify(compactWeek(basePlan))}\nAdjust it as needed while keeping its overall intent.\n${weekRulesText(basePlan)}${basePlan.planning?.against_advice ? `\n${againstAdviceContext(basePlan.planning)}` : ''}`
    : `Write week ${weekNumber} of the plan.`
}
${easing ? EASING_PROMPT : WEEK_SCHEMA_PROMPT}`,
      },
    ],
    json: true,
    maxTokens: OUTPUT_TOKENS.adapt,
    kind: 'adapt',
  })
  return easing ? JSON.parse(cleanJson(text)) : parseWeekJson(text)
}

/** Library weeks: the coach decides how hard, the app builds the sessions. */
const EASING_PROMPT = `Decide what to do with each run of that week. Respond ONLY with valid JSON:
{"focus": "<one Slovenian sentence for the runner: what changed and why; empty if nothing changed>",
 "days": [{"day": "Monday", "change": "keep|shorter|easier|rest", "distance_km": <whole number, only with shorter>}]}
- "keep": the session stands. This is the right answer for most days, and for the whole week when the last one went as planned.
- "shorter": the same session, up to half shorter. "easier": the same day without the hard part. "rest": the run is dropped.
- After ONE missed run keep the week; never add anything to make up for it.
- After a missed long run, or most of a week missed: the next long run is "shorter" and the first hard session "easier".
- After a run that was meant to be easy but felt very hard: the next hard session is "easier".
- Do not list rest days. Tests and races cannot be changed.`

/** A stored week without the plan-wide records the AI does not need. */
function compactWeek(week) {
  const { planning, paces, goal_assessment, intro, ...rest } = week || {}
  if ((week?.days || []).some((d) => d.kind)) {
    return {
      phase: week.phase, focus: week.focus, recovery_week: week.is_recovery,
      days: week.days.filter((d) => d.type !== 'rest').map((d) => ({ day: d.day, session: d.title, type: d.type, distance_km: d.distance_km, hard_km: d.hard_km })),
    }
  }
  return {
    ...rest,
    days: (rest.days || []).map(({ segments, hr, duration_range, walk_run, ...d }) => d),
  }
}

/**
 * What each goal means for the words the model writes. The structure of a
 * goal block is calculated; these lines only keep the prose true to it.
 */
const GOAL_RULES = {
  kondicija: 'The long run is the key session; talk about running longer without stopping.',
  hitrost: 'The block starts and ends with a 5 km time trial; talk about getting faster over 5 km.',
  zdravje: 'Health and wellbeing: easy running in zones 1-2, consistency over speed.',
  navada: 'Habit: the fewest sessions that still progress. A missed session is never a failure and never changes the plan; never guilt, never "catch up".',
  glava: 'Mental wellbeing and less stress: easy, conversational running; how the runner feels after the run matters most.',
  teza: 'Fitness and volume of easy running. NEVER mention weight, kilograms, calories, dieting, fat burning, body size or a target of any of these, not even positively; talk about energy, stamina and consistency.',
  baza: 'Building an aerobic base for a race later: steady, easy volume, ending ready to start a race plan.',
}

/** Goal lines for the runner-context block of any prompt. */
function goalContextLines(goalPlan) {
  const lines = [`- No race: the goal is "${goalPlan.main}" (${GOAL_RULES[goalPlan.main]})`]
  if (goalPlan.secondary) lines.push(`- Secondary goal (the main goal wins conflicts): "${goalPlan.secondary}".`)
  if (isBodyGoal(goalPlan)) lines.push('- Never mention weight, calories or dieting.')
  return lines
}

/** Goal rules for a week the AI may rewrite. */
function goalRuleLines(goalPlan) {
  return [
    `- The goal is "${goalPlan.main}": ${GOAL_RULES[goalPlan.main]}`,
    ...(isBodyGoal(goalPlan) ? ['- Never mention weight, calories or dieting.'] : []),
    ...(goalPlan.main === 'navada' ? ['- Never make the week harder or easier because of missed sessions.'] : []),
  ]
}

/** The scenario's rules for this week, in words the model will follow. */
function weekRulesText(week) {
  const rules = ['RULES YOU MUST KEEP (the app enforces them and discards anything else):']
  if (week?.scenario) rules.push(`- This is a "${week.scenario}" plan.`)
  if (week?.goal_plan) rules.push(...goalRuleLines(week.goal_plan))
  if (week?.allow_hard === false) rules.push('- NO tempo, interval or repetition sessions this week. Easy running only.')
  rules.push('- Runs only on the days that already have a run; rest days stay rest days.')
  rules.push('- Never more total distance than the original week, never a run longer than its longest run.')
  return rules.join('\n')
}

/**
 * AI INTEGRATION POINT — Post-log reaction.
 * Short, personal one-liner shown right after the user logs a run.
 */
export async function coachReaction(profile, plan, workout) {
  return callAi({
    system: COACH_VOICE + IN_SLOVENIAN,
    messages: [
      {
        role: 'user',
        content: `${buildCoachContext(profile, plan)}

I just logged: ${workout.distance} km in ${workout.duration} min, perceived effort ${workout.effort}/5${
          workout.notes ? `, notes: "${quoteData(workout.notes)}"` : ''
        }${Number(workout.distance) === 0 ? ' (I missed / skipped this workout)' : ''}.
React in 1-2 short sentences as my coach — acknowledge the run and give one forward-looking tip.`,
      },
    ],
    maxTokens: OUTPUT_TOKENS.reaction,
    kind: 'reaction',
  }).then(forAnyone)
}

/**
 * AI INTEGRATION POINT — Dashboard motivational message.
 * Cached per-day in sessionStorage by the caller to avoid burning quota.
 */
/**
 * AI INTEGRATION POINT — the weekly progress review (Pro and trial).
 * One call a week: the proxy claims the week before calling and stores the
 * result itself (weekly_reviews), so the return value is a convenience.
 *
 * @param {string} prompt - core/weekly-review.js reviewPrompt()
 * @returns {Promise<object|null>} the parsed review, or null when not JSON
 */
export async function writeWeeklyReview(prompt) {
  const text = await callAi({
    system: COACH_PERSONA + IN_SLOVENIAN,
    messages: [{ role: 'user', content: prompt }],
    json: true,
    maxTokens: OUTPUT_TOKENS.review,
    kind: 'review',
  })
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export async function motivationalMessage(profile, plan, workouts) {
  return callAi({
    system: COACH_VOICE + IN_SLOVENIAN,
    messages: [
      {
        role: 'user',
        content: `${buildCoachContext(profile, plan, workouts)}

Write ONE short motivational message (max 25 words) for my dashboard today. Personal, warm, no hashtags, no quotes around it.`,
      },
    ],
    maxTokens: OUTPUT_TOKENS.motd,
    kind: 'motd',
  }).then(forAnyone)
}

// ---------------------------------------------------------------------------
// Plan description — the AI writes the words, the skeleton owns the numbers
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// The single AI call
// ---------------------------------------------------------------------------

/** "21.1 km on 2026-11-15" / "30 km, no date — training block". */
function goalLine(skeleton) {
  const d = skeleton.target_distance_km
  if (!d) return skeleton.event_date ? `an event on ${skeleton.event_date}` : 'general fitness'
  return skeleton.event_date
    ? `${d} km on ${skeleton.event_date}`
    : `${d} km, no date set — training toward the distance`
}

/** The goal-time reality check, when there is one to report. */
function goalAssessmentBlock(skeleton) {
  const g = skeleton.goal_assessment
  if (!g) return ''
  const lines = ['GOAL ASSESSMENT']
  lines.push(`- Target distance: ${g.target_distance_km} km`)
  if (g.target_time_min) {
    lines.push(`- Target time: ${formatDurationMin(g.target_time_min)} (${paceLabel(g.target_time_min / g.target_distance_km)}/km)`)
  } else {
    lines.push('- No target time given.')
  }
  lines.push(`- Current fitness predicts about ${formatDurationMin(g.predicted_time_min)}.`)
  lines.push(`- The plan is built toward ${formatDurationMin(g.planning_time_min)} (${paceLabel(g.goal_pace_min_per_km)}/km).`)
  if (g.message) lines.push(`- NOTE FOR YOU: ${g.message}`)
  return lines.join('\n') + '\n'
}

/**
 * What the planning pipeline decided and why — scenario, verdict, priorities,
 * and for an unsafe goal what was built instead. The AI explains this; it
 * never decides it.
 */
function planTypeBlock(skeleton) {
  const e = skeleton.explain
  if (!e) return ''
  const lines = ['PLAN TYPE (decided by the app — explain it, do not second-guess it)']
  if (skeleton.goal_plan) {
    lines.push(`- This runner has NO race. ${GOAL_RULES[skeleton.goal_plan.main]}`)
    if (skeleton.goal_plan.secondary) lines.push(`- Secondary goal (the main goal wins conflicts): ${skeleton.goal_plan.secondary}.`)
    for (const a of e.goal_plan?.adjustments || []) lines.push(`- Say this plainly, kindly: ${a}`)
    if (isBodyGoal(skeleton.goal_plan)) lines.push('- NEVER mention weight, kilograms, calories, dieting or body size anywhere in your output.')
  }
  lines.push(`- Scenario: ${e.scenario} ("${e.scenario_label}")`)
  lines.push(`- Verdict on their goal: ${e.verdict} ("${e.verdict_label}")`)
  if (skeleton.against_advice) {
    const a = skeleton.against_advice
    lines.push(`- Their goal: ${e.original_goal_text} — NOT safe in the time available.`)
    lines.push('- The runner was told so, was shown safer alternatives, and chose to train for it anyway (one explicit confirmation).')
    lines.push('- The plan does NOT squeeze the progression: every safe limit holds, easy running only. It is the best safe preparation in the time there is, not full readiness.')
    if (a.long_run_short) {
      lines.push(`- The longest training run reaches about ${a.longest_run_km} km of the ${a.race_km} km race: not enough to count on running all of it.`)
    }
    if (a.has_race) lines.push('- Race day: run-walk from the first kilometre, conversational pace, no time goal.')
  } else if (e.verdict === 'unsafe' && e.original_goal_text) {
    lines.push(`- Their original goal: ${e.original_goal_text} — NOT safe in the time available.`)
    lines.push(`- The plan is built for the closest safe goal instead: ${e.adopted_goal_text}.`)
    if (e.other_options?.length) lines.push(`- Another safe option they could choose: ${e.other_options[0]}.`)
  } else if (e.verdict === 'stretch' && e.fallback_text) {
    lines.push(`- Fallback target if it gets too hard: ${e.fallback_text}.`)
  }
  lines.push(`- What the plan prioritises: ${e.priorities.join('; ')}`)
  lines.push(`- Why (for you, do not quote): ${e.reasons.join(' ')}`)
  return lines.join('\n') + '\n'
}

/** The verdict-specific instruction for the intro. */
function introVerdictRule(skeleton) {
  const v = skeleton.explain?.verdict
  if (skeleton.against_advice) {
    return ' The runner chose this goal against your advice. Be honest and calm:' +
      ' this plan is the best safe preparation in the time they have, and it' +
      ' does not make them fully ready. Say what it focuses on. Do not repeat' +
      ' the warning at length (the app adds its own sentences after yours), do' +
      ' not cheer the decision, and do not shame it.'
  }
  if (v === 'unsafe') {
    return ' The original goal is unsafe: say so plainly and kindly — the body' +
      ' (tendons, bones) needs more time than the date allows — name the goal' +
      ' the plan is built for instead, and mention the other option. Never' +
      ' shame them for the goal; it is a good goal, just not on this timeline.'
  }
  if (v === 'stretch') {
    return ' The goal is a stretch: be clear it is achievable but tight, and' +
      ' name the fallback target so falling short of the stretch still feels like success.'
  }
  return ''
}

function formatDurationMin(minutes) {
  const total = Math.round(minutes * 60)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = total % 60
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`
}

function paceLabel(minPerKm) {
  const m = Math.floor(minPerKm)
  const sec = Math.round((minPerKm - m) * 60)
  return sec === 60 ? `${m + 1}:00` : `${m}:${String(sec).padStart(2, '0')}`
}

/** One block of the season as a line for the prompt. */
function blockLine(b) {
  const size = b.peak_km ? `up to ${b.peak_km} km a week` : `up to ${b.peak_min} min a week`
  return [
    `${b.index + 1}. weeks ${b.from}-${b.to}, ${b.label}: ${size}`,
    b.longest_km ? `longest run ${b.longest_km} km` : '',
    b.sessions.length ? `sessions: ${b.sessions.slice(0, 6).join(', ')}` : '',
    b.tests.length ? `test: ${b.tests.map((x) => `${x.km} km in week ${x.week}`).join(', ')}` : '',
    b.race_km ? `ends with the race, ${b.race_km} km` : '',
  ].filter(Boolean).join('; ')
}

/**
 * AI INTEGRATION POINT — the personal words of a calculated plan.
 *
 * ONE call per plan, ever. It writes the intro and one note per block of the
 * season. Distances, paces, days and the text of every session come from code
 * (plan-words.js, session-text.js), so nothing the model says can change or
 * contradict the training.
 *
 * Retries once on malformed JSON; if it still fails, the caller gets the plan
 * with the built-in Slovenian texts.
 *
 * @returns {Promise<{weeks: Array, intro: string, described: boolean}>}
 */
export async function describePlanSkeleton(skeleton, { profile = {}, language = 'sl', buildId = null } = {}) {
  const constraints = skeleton.constraints || {}
  const languageName = language === 'sl' ? 'Slovenian' : 'English'
  const blocks = planBlocks(skeleton.weeks)

  // Only the guidance for THIS runner's scenario — one file's section, not
  // the whole library — keeps the single call cheap.
  // Plus the research summary behind that scenario and at most two population
  // notes (age and schedule only). Still text in the same single request.
  const { buildKnowledgeBlock, buildScenarioKnowledgeBlock, buildResearchPlanBlock, KNOWLEDGE_BUDGETS } = await loadKnowledge()
  const knowledge = skeleton.scenario
    ? [
        buildScenarioKnowledgeBlock(skeleton.scenario, { budgetTokens: KNOWLEDGE_BUDGETS.plan_generation }),
        buildResearchPlanBlock({ scenario: skeleton.scenario, populations: skeleton.populations || [] }),
      ].filter(Boolean).join('\n\n')
    : buildKnowledgeBlock({ situations: ['plan_generation'], budgetTokens: KNOWLEDGE_BUDGETS.plan_generation })

  const prompt = `You are writing the words for a training plan that has ALREADY been calculated.

${planTypeBlock(skeleton)}
THE RUNNER
- Name: ${profile.name || 'the runner'}
- Level: ${profile.fitness_level || 'beginner'}
- Goal: ${goalLine(skeleton)}
- Estimated VDOT: ${skeleton.vdot} (${skeleton.vdot_source === 'runs' ? 'from their logged runs' : skeleton.vdot_source === 'target' ? 'only assumed from their target time; no run is logged, so never call it their proven shape' : 'estimated from their self-assessed level'})
- Training paces per km: ${Object.entries(skeleton.paces).map(([k, v]) => `${k} ${v.label}`).join(', ')}
${skeleton.hr_max ? `- Max HR ${skeleton.hr_max} bpm (Tanaka, from age ${profile.age}); zones are already calculated per workout.` : '- No age given, so no heart-rate targets.'}

WHAT YOU KNOW ABOUT THEM
${constraints.notes?.length ? constraints.notes.map((n) => `- ${n}`).join('\n') : '- Nothing yet.'}
${constraints.noBackToBack ? '- The schedule ALREADY avoids back-to-back running days for them.' : ''}
${constraints.timeOfDay ? `- They run in the ${constraints.timeOfDay}.` : ''}

${goalAssessmentBlock(skeleton)}
THE SEASON, BLOCK BY BLOCK
${blocks.map(blockLine).join('\n')}

YOUR JOB: two things, both in ${languageName}.

1. "intro": 3-4 sentences opening the plan. Say, in plain words, the verdict on
   their goal and how this plan gets them there, for THIS runner: where they
   start, what limits them, what will change over the season.${introVerdictRule(skeleton)}${skeleton.goal_assessment?.message ? ' Also address the goal-time note above honestly, in one sentence, without discouraging them.' : ''}

2. "blocks": EXACTLY ${blocks.length} entries, one per block above, in order. "note": one or
   two short sentences (under 200 characters) on what this block builds, why it
   comes now and what the runner will notice. Every note must be different.

RULES
- Coach Runko's voice: warm, direct, concrete, never preachy. Natural
  idiomatic ${languageName}, not a translation. No English terms or
  jargon (not "walk-run", "ladder", "taper", "tempo run" in English) —
  use the ${languageName} words (e.g. hoja-tek, razbremenitev).
- Speak to the runner directly as one person${language === 'sl' ? ' ("ti", never "vi"), in the present tense throughout, also about the future ("nato podaljšaš dolgi tek"). The word "boš" must not appear: it shows whether the runner is a man or a woman, and so do "pripravljen", "svež", "poln energije"' : ''}. Never mention VDOT. No emoji.
- DO NOT recite numbers: the app shows distances, paces and dates itself.
- DO NOT invent sessions, tests or races that are not listed above.${skeleton.unit === 'time' ? `
- This plan is prescribed in MINUTES (walk-run, then continuous running).
  Talk about time and effort ("able to talk in full sentences"), never about
  kilometres or pace per km. Walking is part of the plan, not a failure.` : ''}${skeleton.unit === 'mixed' ? `
- This plan starts in MINUTES (walk-run, then continuous running) and switches
  to KILOMETRES once the runner can run about 30 minutes non-stop. For weeks
  given in minutes, talk about time and effort, never kilometres or pace;
  walking is part of the plan, not a failure. The switch is a milestone.` : ''}
- No markdown, no bullets, no headings inside these strings.
${knowledge ? `\n${knowledge}\n` : ''}
Respond with JSON only:
{"intro":"...","blocks":[{"block":1,"note":"..."}]}`

  const system =
    'You write training-plan copy for a running coach app. You never alter the' +
    ' numbers you are given — you only explain them. You output JSON only.'

  let text
  try {
    text = await callAi({
      system,
      messages: [{ role: 'user', content: prompt }],
      json: true,
      maxTokens: OUTPUT_TOKENS.plan,
      kind: 'plan',
      extra: { build_id: buildId },
    })
  } catch (err) {
    if (DEBUG) console.warn('[plan] description call failed:', err.message)
    return { ...mergeDescriptions(skeleton, {}), described: false }
  }

  let described = parseDescribed(text)
  if (!described) {
    if (DEBUG) console.warn('[plan] description JSON malformed — retrying once, stricter.')
    try {
      const retry = await callAi({
        system: `${system} Output raw JSON and nothing else.`,
        messages: [
          {
            role: 'user',
            content: `${prompt}

YOUR PREVIOUS ATTEMPT WAS NOT VALID JSON IN THE REQUIRED SHAPE.
Output a single JSON object with exactly the keys "intro" and "blocks". Every
"blocks" entry needs "block" (its number) and "note". No other keys, no prose,
no fences.`,
          },
        ],
        json: true,
        maxTokens: OUTPUT_TOKENS.plan_retry,
        kind: 'plan',
        extra: { build_id: buildId },
      })
      described = parseDescribed(retry)
    } catch (err) {
      if (DEBUG) console.warn('[plan] stricter retry also failed:', err.message)
    }
  }

  if (!described) {
    console.warn(
      '[plan] ⚠️ The AI could not describe the plan — falling back to built-in ' +
        'descriptions. The plan STRUCTURE (paces, volume, phases, heart rates) is ' +
        'still fully personalized; only the wording is generic.'
    )
    return { ...mergeDescriptions(skeleton, {}), described: false }
  }

  return { ...mergeDescriptions(skeleton, described), described: true }
}

/** @returns {{blocks, intro}|null} null if the response is unusable. */
function parseDescribed(text) {
  try {
    const parsed = JSON.parse(forAnyone(cleanJson(text)))
    // These words stay for the whole season: where the runner's sex still shows,
    // the built-in text takes the place of that one piece.
    const fit = (s) => (typeof s === 'string' && !showsGender(s) ? s : '')
    const intro = fit(parsed?.intro)
    const blocks = (Array.isArray(parsed?.blocks) ? parsed.blocks : []).map((b) => ({ ...b, note: fit(b?.note) }))
    return intro || blocks.some((b) => b?.note) ? { intro, blocks } : null
  } catch {
    return null
  }
}

/**
 * Tolerant JSON extraction — small open models often wrap JSON in markdown
 * fences or a line of prose; take everything between the first '{' and the
 * last '}'.
 */
function cleanJson(text) {
  const stripped = text.replace(/^```(?:json)?/m, '').replace(/```\s*$/m, '').trim()
  const start = stripped.indexOf('{')
  const end = stripped.lastIndexOf('}')
  if (start === -1 || end <= start) throw new Error('AI response contained no JSON object.')
  return stripped.slice(start, end + 1)
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/**
 * Normalize one day object, filling in what the model left out rather than
 * rejecting the whole plan over a missing label. Throws only when the day is
 * unusable (not an object, or no title to show).
 *
 * `pace` and `purpose` are required of the model by the prompt; when it still
 * omits them we derive something honest instead of rendering a blank field.
 */
function normalizeDay(day, index, weekNumber) {
  if (!day || typeof day !== 'object') {
    throw new Error(`Plan JSON malformed: week ${weekNumber} day ${index + 1} is not an object.`)
  }
  const type = String(day.type || '').toLowerCase()
  if (!type) {
    throw new Error(`Plan JSON malformed: week ${weekNumber} day ${index + 1} has no "type".`)
  }
  const title = String(day.title || '').trim()
  if (!title) {
    throw new Error(`Plan JSON malformed: week ${weekNumber} day ${index + 1} has no "title".`)
  }
  const isRest = type === 'rest'
  const num = (v) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? n : 0
  }
  return {
    ...day,
    day: WEEKDAYS.includes(day.day) ? day.day : WEEKDAYS[index],
    type,
    title,
    description: String(day.description || '').trim(),
    distance_km: num(day.distance_km),
    duration_min: num(day.duration_min),
    pace: String(day.pace || (isRest ? 'rest' : 'easy, conversational effort')).trim(),
    purpose: String(
      day.purpose || (isRest ? 'lets the training adaptation happen' : 'builds aerobic base')
    ).trim(),
  }
}

function normalizeWeek(week, fallbackNumber) {
  const weekNumber = Number(week.week_number) || fallbackNumber
  if (!Array.isArray(week.days) || week.days.length !== 7) {
    throw new Error(
      `Plan JSON malformed: week ${weekNumber} has ${
        Array.isArray(week.days) ? week.days.length : 0
      } days, expected 7.`
    )
  }
  return {
    ...week,
    week_number: weekNumber,
    focus: String(week.focus || '').trim(),
    days: week.days.map((d, i) => normalizeDay(d, i, weekNumber)),
  }
}

function parseWeekJson(text) {
  return normalizeWeek(JSON.parse(cleanJson(text)), 1)
}

