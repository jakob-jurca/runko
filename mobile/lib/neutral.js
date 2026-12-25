/**
 * No payments in this app: no prices, packages, or hints that access can be
 * bought elsewhere (store rules, and the owner's decision). Some messages come
 * from the server, which also serves the web, so they pass through here.
 */
import { t } from '../../src/core/strings.js'

const PAY = /paket|naročnin|naroči|plač|premium|\bpro\b|\bstart\b|stripe|kartic|brezplač|nadgradi|cena|€|\beur\b|med preizkusom/i

/** True when a sentence is about paying. */
export const mentionsPayment = (text) => PAY.test(String(text ?? ''))

/** The message without its payment sentences; a neutral line when nothing is left. */
export function neutral(message, fallback = t.mobile.notAvailable) {
  const text = String(message ?? '').trim()
  if (!mentionsPayment(text)) return text || fallback
  const kept = text.split(/(?<=[.!?])\s+/).filter((s) => !mentionsPayment(s)).join(' ').trim()
  return kept || fallback
}

const longDate = (iso) => new Date(iso).toLocaleDateString('sl-SI', { day: 'numeric', month: 'long', year: 'numeric' })

/** Why a new plan cannot be built now; null when it can. The web's planBuildNote without the offer. */
export function planNote(access) {
  const pb = access?.planBuild
  if (!pb || pb.allowed) return null
  if (pb.reason === 'fair_use') return t.billing.limits.planFairUse
  if (pb.reason === 'monthly' && pb.nextAt) return t.mobile.planLimitNext(longDate(pb.nextAt))
  return t.mobile.planLimit
}
