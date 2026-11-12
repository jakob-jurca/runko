/**
 * cors.js — which web origins may call the Edge Functions (AUDIT S12).
 *
 * Plain JS: the functions import it under Deno, the tests under Node.
 * Was `Access-Control-Allow-Origin: *`. Not exploitable with bearer tokens,
 * but wider than needed: now only the app's own origins are echoed back.
 * Native apps send no Origin and are unaffected by CORS.
 *
 * APP_ORIGINS (Supabase secret, comma-separated) replaces the defaults, e.g.
 * to add a Vercel preview URL or the final domain.
 */

export const DEFAULT_ORIGINS = ['https://runko-omega.vercel.app', 'http://localhost:5173', 'http://localhost:4173']

/** The configured list, or the defaults. */
export function originList(envValue = '') {
  const configured = String(envValue || '').split(',').map((s) => s.trim()).filter(Boolean)
  return configured.length ? configured : DEFAULT_ORIGINS
}

/** The origin to echo: the caller's when allowed, otherwise the first allowed one. */
export function allowOrigin(requestOrigin, envValue = '') {
  const list = originList(envValue)
  return list.includes(requestOrigin) ? requestOrigin : list[0]
}

export const CORS_BASE = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  Vary: 'Origin',
}

/**
 * Wrap a Deno.serve handler: answers the preflight and stamps the allowed
 * origin on every response the handler returns.
 * @param {(req: Request) => Promise<Response>} handler
 * @param {() => string} [readEnv] - returns APP_ORIGINS
 */
export function withCors(handler, readEnv = () => '') {
  return async (req) => {
    const origin = allowOrigin(req.headers.get('Origin') ?? '', readEnv())
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: { ...CORS_BASE, 'Access-Control-Allow-Origin': origin } })
    }
    const res = await handler(req)
    res.headers.set('Access-Control-Allow-Origin', origin)
    for (const [k, v] of Object.entries(CORS_BASE)) res.headers.set(k, v)
    return res
  }
}
