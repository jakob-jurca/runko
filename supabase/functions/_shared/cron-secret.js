/**
 * cron-secret.js — is this request from our own scheduler? Plain JS, shared
 * with tests/reminder-rules.test.mjs. Fails closed: no stored secret, or one
 * too short to be strong, refuses everybody.
 */
const MIN_LENGTH = 64 // 32 random bytes as hex (migration_v13)

const digest = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))

export async function fromScheduler(req, secret) {
  if (req.method !== 'POST' || typeof secret !== 'string' || secret.length < MIN_LENGTH) return false
  const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1] ?? ''
  // Digests have one length and every byte is compared: timing tells nothing.
  const [a, b] = await Promise.all([digest(token), digest(secret)])
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}
