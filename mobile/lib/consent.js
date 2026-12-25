/**
 * The runner's choice about the AI provider. Kept with the account (auth user
 * metadata), so it is on record and follows them to a new phone.
 *
 * Bump the version when what is sent, or to whom, changes: everyone is asked again.
 */
export const AI_CONSENT_VERSION = '2026-12-25'

/** 'allowed' | 'declined' | null (not asked yet, or asked about an older text) */
export function aiChoice(user) {
  const meta = user?.user_metadata || {}
  if (meta.ai_consent_version !== AI_CONSENT_VERSION) return null
  return meta.ai_consent === true ? 'allowed' : 'declined'
}

/** What to store with the auth user for a choice. */
export const aiChoiceData = (allow, now = new Date()) => ({
  ai_consent: Boolean(allow),
  ai_consent_version: AI_CONSENT_VERSION,
  ai_consent_at: now.toISOString(),
})

// Read by platform/env.js before every AI call. No until told otherwise.
let allowed = false
export const setAiAllowed = (value) => { allowed = value === true }
export const isAiAllowed = () => allowed
