/**
 * legal.js — terms, privacy and age rules shared by web and mobile (pure, no I/O).
 *
 * Acceptance is recorded in the auth user's metadata at signup
 * (`legal_version`, `legal_accepted_at`, `age_15_plus`), so it exists even
 * before the first profile row. A runner whose stored version is not the
 * current one sees the texts again and accepts them (App.jsx LegalGate).
 */

import { agreedVersion, versionFor } from './ai-provider.js'

/** Bump when the terms, the privacy policy or the AI-processing notice change. The provider adds itself (ai-provider.js). */
export const LEGAL_VERSION = '2026-12-25'

/**
 * Health-profile consents given before this date were given to the old text
 * ("not sent to the AI, not shared with anyone"): the runner sees the new
 * text and accepts again before the profile can be edited (AUDIT S3).
 */
export const HEALTH_CONSENT_SINCE = '2026-11-12T00:00:00Z'

/** Was this health-profile consent given to the current text? */
export const healthConsentCurrent = (consentAt) =>
  Boolean(consentAt) && Date.parse(consentAt) >= Date.parse(HEALTH_CONSENT_SINCE)

/** Slovenian digital-consent age (ZVOP-2). Nothing is stored for younger users. */
export const MIN_AGE = 15

/** True for an age that was given and is under the minimum. */
export function isUnderAge(age) {
  if (age === null || age === undefined || age === '') return false
  const n = Number(age)
  return Number.isFinite(n) && n < MIN_AGE
}

/** The metadata stored with the auth user when the texts are accepted. */
export function legalAcceptance(now = new Date()) {
  return { legal_version: versionFor(LEGAL_VERSION), legal_accepted_at: now.toISOString(), age_15_plus: true }
}

/** Has this auth user accepted the CURRENT texts, with the AI provider in use? */
export function hasAcceptedLegal(user) {
  const meta = user?.user_metadata || {}
  return agreedVersion(meta.legal_version, LEGAL_VERSION) && meta.age_15_plus === true
}

/**
 * Throws before a profile write that would store an under-15 runner's data.
 * db.js calls it on every users-row write, so no screen can skip it.
 */
export function assertAgeAllowed(profile) {
  if (profile && isUnderAge(profile.age)) {
    const err = new Error('under_15')
    err.code = 'under_15'
    throw err
  }
}
