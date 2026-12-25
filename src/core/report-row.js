/** What a report holds (pure, tested). The database checks the same lists and lengths. */
import { LIMITS, sanitizeText } from './validate.js'

export const REPORT_PLACES = ['chat', 'today', 'run', 'review']
export const REPORT_REASONS = ['harmful', 'offensive', 'wrong', 'other']
export const REPORT_COMMENT_MAX = 500

export function reportRow({ userId, place, reason, answer, comment }) {
  return {
    user_id: userId,
    place,
    reason,
    answer: sanitizeText(answer, LIMITS.chatReply),
    comment: sanitizeText(comment, REPORT_COMMENT_MAX),
  }
}
