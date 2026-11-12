/**
 * http.ts — the response helpers every Runko Edge Function shares.
 *
 * Errors are `{ error: { message, code } }`: `message` is Slovenian and
 * written for a runner, so the app can show it as-is; `code` is for the app
 * to branch on. Internals are logged, never returned.
 *
 * CORS: functions the browser calls are served with `serveWithCors`, which
 * echoes only the app's own origins (cors.js, AUDIT S12). Server-to-server
 * functions (stripe-webhook, trial-reminder) need no CORS at all.
 */
// @ts-ignore — plain JS, shared with the tests.
import { CORS_BASE, withCors } from './cors.js'

/** Allow-Headers and Allow-Methods; the origin is added per request by serveWithCors. */
export const cors: Record<string, string> = { ...CORS_BASE }

/** Deno.serve with the origin allow-list (APP_ORIGINS secret, or the defaults). */
export const serveWithCors = (handler: (req: Request) => Promise<Response>) =>
  Deno.serve(withCors(handler, () => Deno.env.get('APP_ORIGINS') ?? ''))

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

export const fail = (status: number, message: string, code: string, extra: Record<string, unknown> = {}) =>
  json({ error: { message, code, ...extra } }, status)

export const BUSY = 'Storitev je trenutno preobremenjena. Poskusi čez nekaj minut.'
export const UNAVAILABLE = 'Storitev trenutno ni na voljo.'
