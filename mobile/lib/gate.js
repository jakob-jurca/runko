/**
 * Which part of the app is open. The same order of questions as the web
 * guards (src/App.jsx), as one pure function, so it can be tested.
 */
import { hasAcceptedLegal } from '../../src/core/legal.js'
import { hasAccess } from '../../supabase/functions/_shared/entitlements.js'
import { aiChoice } from './consent.js'

/**
 * @returns {'loading'|'reset'|'auth'|'legal'|'error'|'ended'|'ai'|'onboarding'|'app'}
 */
export function gateFor({ booting, resetLink, recovery, session, loadingData, failed, access, profile }) {
  if (booting) return 'loading'
  // An emailed link gives a real session: the new password comes first.
  if (recovery || resetLink) return 'reset'
  if (!session) return 'auth'
  if (!hasAcceptedLegal(session.user)) return 'legal'
  if (failed) return 'error'
  if (loadingData) return 'loading'
  if (!hasAccess(access?.tier)) return 'ended'
  if (aiChoice(session.user) === null) return 'ai'
  return profile ? 'app' : 'onboarding'
}
