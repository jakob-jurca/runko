// Web Push encryption against the worked example in RFC 8291 (section 5 / appendix A).
import { encrypt, vapidHeader, newVapidKeys, allowedEndpoint, sendPush, b64u, unb64u } from '../supabase/functions/_shared/webpush.js'
import { check, summary } from './harness.mjs'

console.log('\n=== Web push ===')
const subtle = crypto.subtle
const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
const priv = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'
const point = unb64u(pub)
const jwk = { kty: 'EC', crv: 'P-256', x: b64u(point.slice(1, 33)), y: b64u(point.slice(33)), d: priv }
const alg = { name: 'ECDH', namedCurve: 'P-256' }
const keys = {
  privateKey: await subtle.importKey('jwk', jwk, alg, false, ['deriveBits']),
  publicKey: await subtle.importKey('raw', point, alg, true, []),
}
const body = await encrypt({
  payload: 'When I grow up, I want to be a watermelon',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg', salt: unb64u('DGv6ra1nlYgDCS1FRnbzlw'), keys,
})
check('RFC 8291 example encrypts byte for byte', b64u(body) ===
  'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')

const vapid = { ...(await newVapidKeys()), subject: 'https://runko.example' }
const endpoint = 'https://fcm.googleapis.com/fcm/send/abc'
const header = await vapidHeader({ endpoint, ...vapid })
const [, jwt, k] = header.match(/^vapid t=(.+), k=(.+)$/)
const [h, c, s] = jwt.split('.')
const verify = await subtle.importKey('raw', unb64u(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
check('the VAPID token is signed with the published key', await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verify, unb64u(s), new TextEncoder().encode(`${h}.${c}`)))
check('its audience is the push service', JSON.parse(atob(c.replace(/-/g, '+').replace(/_/g, '/'))).aud === 'https://fcm.googleapis.com')

for (const ok of [endpoint, 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) check(`push service allowed: ${new URL(ok).hostname}`, allowedEndpoint(ok))
for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/x', 'https://notfcm.googleapis.com/x', 'https://127.0.0.1/', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', 'nonsense']) check(`refused: ${bad}`, !allowedEndpoint(bad))

const sub = { endpoint, p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }
const answer = (status) => sendPush(sub, { title: 'x' }, vapid, async () => new Response(null, { status }))
check('201 is sent, 410 and 404 are gone, 500 is failed', (await answer(201)) === 'sent' && (await answer(410)) === 'gone' && (await answer(404)) === 'gone' && (await answer(500)) === 'failed')
let called = false
await sendPush({ ...sub, endpoint: 'https://10.0.0.1/x' }, {}, vapid, async () => { called = true })
check('a foreign address is never called', !called)

export default summary('webpush')
