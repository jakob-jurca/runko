/** A reported coach answer as a prefilled e-mail. Pure, so it is tested. */
import { t } from '../../src/core/strings.js'

export const REASONS = ['harmful', 'offensive', 'wrong', 'other']
const MAX = 1500 // some mail apps cut long links

export function reportUrl({ to, reason, text, version }) {
  const R = t.mobile.report
  const body = [`${R.reason}: ${R.reasons[reason]}`, '', `${R.answer}:`, String(text).slice(0, MAX), '', t.mobile.version(version)].join('\n')
  return `mailto:${to}?subject=${encodeURIComponent(R.subject)}&body=${encodeURIComponent(body)}`
}
