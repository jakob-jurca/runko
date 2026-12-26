/**
 * ai-provider.js: which company answers as the coach, as the consent and
 * privacy texts must name it. Pure, shared by web, phone app and tests.
 *
 * The server decides (AI_PROVIDER secret, supabase/functions/ai-proxy) and
 * says so in ai-provider-live.js. Every AI request names the company the
 * runner was told about; the server refuses it when that is not the one in use.
 */
export const DEFAULT_PROVIDER = 'groq'

// by: "obdela … ", processor: the line in the list of processors.
export const PROVIDERS = {
  groq: {
    name: 'Groq',
    by: 'Groq, Inc. iz ZDA',
    processor: 'Groq (jezikovni model, ZDA, na podlagi standardnih pogodbenih klavzul)',
    models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
  },
  anthropic: {
    name: 'Anthropic',
    by: 'Anthropic Ireland, Limited z Irske, ki podatke obdeluje tudi v ZDA',
    processor: 'Anthropic Ireland, Limited (jezikovni model Claude, Irska in ZDA, na podlagi standardnih pogodbenih klavzul)',
    models: ['claude-haiku-5-5'],
  },
}

let known = null // null until the server has said
const listeners = new Set()

export const aiProvider = () => known ?? DEFAULT_PROVIDER
export const providerInfo = () => PROVIDERS[aiProvider()]

export function setAiProvider(id) {
  if (!Object.hasOwn(PROVIDERS, id ?? '') || id === known) return
  known = id
  for (const tell of [...listeners]) tell()
}

/** For useSyncExternalStore. */
export function onAiProviderChange(tell) {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

/** A text's version once it names this provider. Groq's is the plain date, as already accepted. */
export const versionFor = (base, provider = aiProvider()) => (provider === DEFAULT_PROVIDER ? base : `${base}+${provider}`)

/**
 * Was this version of a text agreed to for the provider in use? Until the
 * server has answered, any provider's will do: the server refuses a wrong one.
 */
export const agreedVersion = (given, base) =>
  known ? given === versionFor(base) : Object.keys(PROVIDERS).some((id) => given === versionFor(base, id))
