/**
 * webpush.js — Web Push without a library or a paid service: VAPID (RFC 8292)
 * and message encryption (RFC 8291, aes128gcm) on WebCrypto. Plain JS, so the
 * Edge Functions (Deno) and the tests (Node) run the same code;
 * tests/webpush.test.mjs checks it against the example in RFC 8291.
 */
const enc = new TextEncoder()
const subtle = globalThis.crypto.subtle

export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** Only the browsers' own push services: the address comes from a client. */
const HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com']
export function allowedEndpoint(endpoint) {
  try {
    const u = new URL(endpoint)
    return u.protocol === 'https:' && !u.port && !u.username && HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))
  } catch {
    return false
  }
}

/** A new VAPID pair: { publicKey (base64url, for the browser), privateJwk }. */
export async function newVapidKeys() {
  const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  return {
    publicKey: b64u(await subtle.exportKey('raw', pair.publicKey)),
    privateJwk: await subtle.exportKey('jwk', pair.privateKey),
  }
}

export async function vapidHeader({ endpoint, publicKey, privateJwk, subject, now = Date.now() }) {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })))
  const { kty, crv, x, y, d } = privateJwk
  const key = await subtle.importKey('jwk', { kty, crv, x, y, d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const sig = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`))
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${publicKey}`
}

async function hkdf(salt, ikm, info, length) {
  const key = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

/**
 * The encrypted body for one subscription. `salt` and `keys` are only passed
 * by the test; every real message gets fresh ones.
 */
export async function encrypt({ payload, p256dh, auth, salt = crypto.getRandomValues(new Uint8Array(16)), keys = null }) {
  const theirs = unb64u(p256dh)
  const secret = unb64u(auth)
  const pair = keys ?? (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']))
  const ours = new Uint8Array(await subtle.exportKey('raw', pair.publicKey))
  const their = await subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: their }, pair.privateKey, 256))
  const ikm = await hkdf(secret, shared, join(enc.encode('WebPush: info\0'), theirs, ours), 32)
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  const key = await subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const body = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(enc.encode(payload), new Uint8Array([2]))))
  return join(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([ours.length]), ours, body)
}

/**
 * Send one message. Returns 'sent', 'gone' (the subscription no longer
 * exists: delete it) or 'failed'.
 */
export async function sendPush(sub, message, vapid, fetchFn = fetch) {
  if (!allowedEndpoint(sub.endpoint)) return 'gone'
  try {
    const res = await fetchFn(sub.endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: await vapidHeader({ endpoint: sub.endpoint, ...vapid }),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '14400', // four hours: a morning reminder must not arrive at night
        Urgency: 'normal',
      },
      body: await encrypt({ payload: JSON.stringify(message), p256dh: sub.p256dh, auth: sub.auth }),
    })
    if (res.ok) return 'sent'
    return res.status === 404 || res.status === 410 ? 'gone' : 'failed'
  } catch {
    return 'failed'
  }
}
