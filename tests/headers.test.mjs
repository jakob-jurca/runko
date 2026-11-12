// Security headers (AUDIT S9): one XSS must not be able to load or send anywhere.
import fs from 'node:fs'
import { check, summary } from './harness.mjs'

console.log('\n=== S9: security headers ===')
const conf = JSON.parse(fs.readFileSync('vercel.json', 'utf8'))
const all = (conf.headers || []).find((h) => h.source === '/(.*)')?.headers || []
const get = (k) => all.find((h) => h.key.toLowerCase() === k.toLowerCase())?.value || ''
const csp = get('Content-Security-Policy')
check('CSP is set for every path', Boolean(csp))
check("CSP: scripts only from 'self' (no inline, no eval)", /script-src 'self';/.test(csp) && !/unsafe-eval/.test(csp))
check('CSP: connections only to self and Supabase', /connect-src 'self' https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co;/.test(csp))
check("CSP: frame-ancestors 'none'", /frame-ancestors 'none'/.test(csp))
check("CSP: object-src 'none' and base-uri 'self'", /object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp))
check('X-Content-Type-Options nosniff', get('X-Content-Type-Options') === 'nosniff')
check('Referrer-Policy set', get('Referrer-Policy') === 'strict-origin-when-cross-origin')
check('X-Frame-Options DENY', get('X-Frame-Options') === 'DENY')
const html = fs.readFileSync('index.html', 'utf8')
check('index.html has no inline script the CSP would block', !/<script(?![^>]*\bsrc=)[^>]*>/.test(html))

export default summary('headers')
