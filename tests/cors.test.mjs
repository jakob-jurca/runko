// CORS (AUDIT S12): only the app's own origins are echoed back.
import fs from 'node:fs'
import { withCors, allowOrigin, DEFAULT_ORIGINS } from '../supabase/functions/_shared/cors.js'
import { check, summary } from './harness.mjs'

console.log('\n=== S12: CORS allow-list ===')
check('the production app is allowed', allowOrigin('https://runko-omega.vercel.app') === 'https://runko-omega.vercel.app')
check('a foreign origin is not echoed', allowOrigin('https://evil.example') === DEFAULT_ORIGINS[0])
check('APP_ORIGINS replaces the defaults', allowOrigin('https://runko.si', 'https://runko.si, https://www.runko.si') === 'https://runko.si')

const handler = withCors(async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } }))
const res = await handler(new Request('https://x/functions/v1/entitlement', { method: 'POST', headers: { Origin: 'https://evil.example' } }))
check('response never carries a wildcard origin', res.headers.get('Access-Control-Allow-Origin') !== '*')
check('foreign origin gets the app origin, not its own', res.headers.get('Access-Control-Allow-Origin') === DEFAULT_ORIGINS[0])
const pre = await handler(new Request('https://x/f', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173' } }))
check('preflight from the dev app is answered with its origin', pre.headers.get('Access-Control-Allow-Origin') === 'http://localhost:5173')

const fns = ['ai-proxy', 'entitlement', 'billing', 'delete-account']
for (const f of fns) {
  const src = fs.readFileSync(`supabase/functions/${f}/index.ts`, 'utf8')
  check(`${f}: served with the origin allow-list`, /serveWithCors\(async/.test(src) && !/'Access-Control-Allow-Origin': '\*'/.test(src))
}
check('shared http.ts has no wildcard', !/'\*'/.test(fs.readFileSync('supabase/functions/_shared/http.ts', 'utf8')))

console.log('\n=== P11: Edge Functions pin supabase-js ===')
for (const f of fs.readdirSync('supabase/functions').filter((d) => fs.existsSync(`supabase/functions/${d}/index.ts`))) {
  const src = fs.readFileSync(`supabase/functions/${f}/index.ts`, 'utf8')
  const m = src.match(/esm\.sh\/@supabase\/supabase-js@([\w.]+)/)
  if (m) check(`${f}: supabase-js pinned to an exact version (${m[1]})`, /^\d+\.\d+\.\d+$/.test(m[1]))
}

export default summary('cors')
