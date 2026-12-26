import { agreedVersion, aiProvider, versionFor } from '../../src/core/ai-provider.js'

/**
 * The runner's choice about the AI provider. Kept with the account (auth user
 * metadata), so it is on record and follows them to a new phone.
 *
 * Bump the version when what is sent changes: everyone is asked again. The same
 * happens by itself when another company answers (core/ai-provider.js).
 */
export const AI_CONSENT_VERSION = '2026-12-25'

/** 'allowed' | 'declined' | null (not asked yet, or asked about an older text) */
export function aiChoice(user) {
  const meta = user?.user_metadata || {}
  if (!agreedVersion(meta.ai_consent_version, AI_CONSENT_VERSION)) return null
  return meta.ai_consent === true ? 'allowed' : 'declined'
}

/** What to store with the auth user for a choice. */
export const aiChoiceData = (allow, now = new Date()) => ({
  ai_consent: Boolean(allow),
  ai_consent_version: versionFor(AI_CONSENT_VERSION),
  ai_consent_at: now.toISOString(),
})

// Read by platform/env.js before every AI call. No until told otherwise, and
// only for the company that was named when it was told.
let allowedFor = null
export const setAiAllowed = (value) => { allowedFor = value === true ? aiProvider() : null }
export const isAiAllowed = () => allowedFor === aiProvider()
