/** Version 1 sells nothing: no prices, no buying, no hint that it can be done elsewhere. */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { check, summary } from '../../tests/harness.mjs'
import { mentionsPayment, neutral, planNote } from '../lib/neutral.js'
import { t } from '../../src/core/strings.js'

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const files = []
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walk(full)
    else if (/\.jsx?$/.test(e.name)) files.push(full)
  }
}
for (const d of ['app', 'components', 'context', 'lib', 'platform']) walk(path.join(mobile, d))
const code = (f) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const sources = files.filter((f) => !/knowledge-files\.js$/.test(f)).map((f) => [path.relative(mobile, f), code(f)])
const holds = (re, except = []) => sources.filter(([f, s]) => !except.includes(f.replace(/\\/g, '/')) && re.test(s)).map(([f]) => f)
const none = (label, found) => check(`${label}${found.length ? `: ${found}` : ''}`, found.length === 0)

check('the scan sees the app', sources.length > 60)
none('no checkout, portal or purchase code', holds(/startCheckout|openPortal|openBillingPortal|checkout|purchases|revenuecat|expo-iap|react-native-iap/i))
none('no price or package from the shared code', holds(/pricing|PRICES|PLANS_FOR_SALE|paymentsEnabled/))
none('no web payment address', holds(/\/paket|stripe\.com|runko-omega/i, ['lib/neutral.js']))
none('no payment words typed into a screen', holds(/naročnin|plačil|cenik|€/i, ['lib/neutral.js']))

// Of the billing texts only the daily limit and fair use are used, and those pass through neutral().
const billing = sources.flatMap(([, s]) => [...s.matchAll(/t\.(?:billing|paywall|pricing|subscription)\.[\w.]+/g)].map((m) => m[0]))
check('only neutral limit texts are read', billing.every((k) => ['t.billing.limits.chatDone', 't.billing.limits.chatLeft', 't.billing.limits.planFairUse'].includes(k)))
check('fair use text is neutral', !mentionsPayment(t.billing.limits.planFairUse))

// The app's own texts. The one exception tells a runner why the server refused to delete the account.
const texts = []
const collect = (v, key) => {
  if (typeof v === 'string') texts.push([key, v])
  else if (typeof v === 'function') texts.push([key, String(v('x', 1))])
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) collect(x, `${key}.${k}`)
}
collect(t.mobile, 'mobile')
const bad = texts.filter(([k, v]) => mentionsPayment(v) && k !== 'mobile.deleteBlocked').map(([k]) => k)
none('mobile texts do not mention payment', bad)

// What the server may say.
check('a package message becomes neutral', neutral('Za trenerja potrebuješ paket Pro.') === t.mobile.notAvailable)
check('only the payment sentence goes', neutral('Danes si porabil vsa sporočila. V paketu Pro jih je več.') === 'Danes si porabil vsa sporočila.')
check('an ordinary message stays', neutral('Poskusi znova čez minuto.') === 'Poskusi znova čez minuto.')
check('nothing gives the fallback', neutral('', 'x') === 'x' && neutral(null, 'x') === 'x')
for (const text of ['Naroči se', 'Med preizkusom imaš en načrt.', 'Cena je 5 €', 'Nadgradi paket', 'Plačaj s kartico']) check(`recognised: ${text}`, mentionsPayment(text))

for (const paymentsEnabled of [true, false]) {
  const notes = ['monthly', 'trial', 'fair_use', 'none'].map((reason) => planNote({ paymentsEnabled, planBuild: { allowed: false, reason, nextAt: '2027-01-20T10:00:00Z' } }))
  check(`plan limits are neutral (paymentsEnabled ${paymentsEnabled})`, notes.every((n) => n && !mentionsPayment(n)))
}
check('no note when a plan can be built', planNote({ planBuild: { allowed: true } }) === null && planNote(null) === null)

const deps = Object.keys(JSON.parse(readFileSync(path.join(mobile, 'package.json'), 'utf8')).dependencies)
check('no purchase package installed', !deps.some((d) => /purchase|iap|stripe|revenuecat|billing/i.test(d)))

export const result = summary('no-payments')
