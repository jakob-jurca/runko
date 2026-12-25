/**
 * The links Supabase emails, once they open the app. What a link means is read
 * by the web's own rules (src/core/auth-url.js); here a runko:// address is
 * only taken apart. Both kinds of reset link work:
 *
 *   runko://reset-password#access_token=…&refresh_token=…&type=recovery
 *   runko://reset-password?token_hash=…&type=recovery   (spent on a tap)
 */
import { parseAuthUrl } from '../../src/core/auth-url.js'

/**
 * @returns {{kind: null}
 *   | {kind: 'recovery', accessToken: string, refreshToken: string}
 *   | {kind: 'confirm', tokenHash: string, tokenType: string}
 *   | {kind: 'confirmed'}                    the e-mail address was confirmed
 *   | {kind: 'error', errorCode: string|null}}
 */
export function parseAuthLink(url) {
  if (typeof url !== 'string' || !url) return { kind: null }
  const [beforeHash, ...rest] = url.split('#')
  const hash = rest.length ? `#${rest.join('#')}` : ''
  const q = beforeHash.indexOf('?')
  const search = q >= 0 ? beforeHash.slice(q) : ''
  const link = parseAuthUrl({ hash, search })
  if (link.failed) return { kind: 'error', errorCode: link.errorCode }
  if (link.tokenHash) return { kind: 'confirm', tokenHash: link.tokenHash, tokenType: link.tokenType }
  const h = new URLSearchParams(hash.replace(/^#/, ''))
  if (link.recoveryLink) {
    return h.get('refresh_token')
      ? { kind: 'recovery', accessToken: h.get('access_token'), refreshToken: h.get('refresh_token') }
      : { kind: 'error', errorCode: null }
  }
  // Any other session in a link is NOT taken: a link could carry someone
  // else's. The address is confirmed by now; the runner signs in as usual.
  if (h.has('access_token')) return { kind: 'confirmed' }
  return { kind: null }
}
