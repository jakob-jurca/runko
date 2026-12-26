/**
 * A stand-in for Supabase on this computer, with invented runners only.
 * It is for looking at the app in a browser: `node tests/fake-backend.mjs [port] [web export folder]`.
 * Nothing here talks to the real project or to the AI provider.
 *
 *   POST /__set   { tier, planBuild, chat, offline, slow, fail, legal, ai, … }  change the scene
 *   POST /__seed  { users, training_plans, … }                                  replace tables
 *   GET  /__state                                                               tables and settings
 */
import http from 'node:http'
import { LEGAL_VERSION } from '../../src/core/legal.js'
import path from 'node:path'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'

export const USER_ID = '00000000-0000-4000-8000-000000000001'
const PASSWORD = 'geslo-geslo-1'

const jwt = (payload) => `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.x`

/**
 * @param {string} [dir]  a web export of the app to serve next to the API; the
 *   address it was built with (http://localhost:54399) becomes this server's own
 */
export function createBackend(dir = null) {
  const db = {}
  let scene
  let user
  const reset = () => {
    for (const k of Object.keys(db)) delete db[k]
    scene = {
      provider: 'groq', tier: 'pro', paymentsEnabled: true, planBuild: { allowed: true, reason: null, nextAt: null }, chatLimit: 50, chatUsed: 0,
      offline: false, slow: 0, failTables: [], functionFail: null, deleteBlocked: false, words: 'Dober začetek tedna. Današnji tek naj ostane lahkoten, da bo sobota boljša.',
    }
    user = {
      id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'tekac@example.com', email_confirmed_at: '2026-10-01T08:00:00Z',
      created_at: '2026-10-01T08:00:00Z', app_metadata: { provider: 'email' }, identities: [],
      user_metadata: { legal_version: LEGAL_VERSION, legal_accepted_at: '2026-10-01T08:00:00Z', age_15_plus: true, ai_consent: null },
    }
    scene.signedUp = true
  }
  reset()
  const table = (name) => (db[name] ??= [])
  const session = () => {
    const exp = Math.floor(Date.now() / 1000) + 90 * 86400
    return { access_token: jwt({ sub: user.id, exp, role: 'authenticated', email: user.email }), refresh_token: 'fake-refresh', token_type: 'bearer', expires_in: 90 * 86400, expires_at: exp, user }
  }

  const filtered = (rows, params) => {
    let out = rows
    for (const [key, raw] of params) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(key)) continue
      const [, not, op, value] = /^(not\.)?(\w+)\.(.*)$/s.exec(raw) ?? []
      if (!op) continue
      const test = (row) => {
        const v = row[key] ?? null
        if (op === 'is') return value === 'null' ? v === null : String(v) === value
        if (op === 'in') return value.slice(1, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(v))
        if (v === null) return false
        const num = typeof v === 'number'
        const b = num ? Number(value) : value
        const a = num ? v : String(v)
        return { eq: a === b, neq: a !== b, gt: a > b, gte: a >= b, lt: a < b, lte: a <= b }[op] ?? true
      }
      out = out.filter((r) => (not ? !test(r) : test(r)))
    }
    const order = params.get('order')
    if (order) {
      const keys = order.split(',').map((o) => o.split('.'))
      out = [...out].sort((a, b) => {
        for (const [k, dir] of keys) {
          if (a[k] === b[k]) continue
          return ((a[k] ?? '') > (b[k] ?? '') ? 1 : -1) * (dir === 'desc' ? -1 : 1)
        }
        return 0
      })
    }
    const offset = Number(params.get('offset') ?? 0)
    return params.get('limit') ? out.slice(offset, offset + Number(params.get('limit'))) : out.slice(offset)
  }

  const KEYS = { users: ['id'], health_profiles: ['user_id'], runner_prefs: ['user_id'], daily_checkins: ['user_id', 'date'], usage_events: ['user_id', 'day', 'event'] }
  const rest = (req, name, params, body, prefer) => {
    const rows = table(name)
    if (req.method === 'GET') return filtered(rows, params)
    if (req.method === 'POST') {
      const keys = params.get('on_conflict')?.split(',') ?? KEYS[name] ?? ['id']
      return (Array.isArray(body) ? body : [body]).map((given) => {
        const old = /resolution=/.test(prefer) ? rows.find((r) => keys.every((k) => r[k] !== undefined && r[k] === given[k])) : null
        if (old) return Object.assign(old, given)
        const row = { id: name === 'users' ? given.id : randomUUID(), created_at: new Date().toISOString(), ...given }
        rows.push(row)
        return row
      })
    }
    const hit = filtered(rows, params)
    if (req.method === 'PATCH') return hit.map((r) => Object.assign(r, body))
    db[name] = rows.filter((r) => !hit.includes(r))
    return hit
  }

  const ai = (body) => {
    if (body.kind === 'memory') return '[]'
    if (body.kind === 'review') return JSON.stringify({ summary: 'Trije teki od treh in najdaljši do zdaj. Sobotni dolgi tek je ostal v pogovornem tempu.', highlights: ['Najdaljši tek je dolg 14 km.'], focus: 'V sredo začni prvi interval počasneje kot zadnjič.' })
    if (body.response_format?.type === 'json_object') return '{}'
    if (body.kind === 'chat') return 'Danes imaš v načrtu lahkoten tek. Če so noge težke, ga skrajšaj na 20 minut in teci tako počasi, da lahko govoriš v celih stavkih. Sobotni dolgi tek ostane.'
    return scene.words
  }

  const handle = async (req, res) => {
    const url = new URL(req.url, 'http://x')
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
    const send = (status, data, headers = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...cors, ...headers })
      res.end(data === undefined ? '' : JSON.stringify(data))
    }
    const fail = (status, code, message) => send(status, { error: { code, message } })
    if (req.method === 'OPTIONS') return send(200, {})
    let raw = ''
    for await (const chunk of req) raw += chunk
    const body = raw ? JSON.parse(raw) : {}
    const p = url.pathname
    if (p === '/__set') {
      const { metadata, ...rest_ } = body
      Object.assign(scene, rest_)
      if (metadata) Object.assign(user.user_metadata, metadata)
      return send(200, scene)
    }
    if (p === '/__seed') { Object.assign(db, body); return send(200, {}) }
    if (p === '/__reset') { reset(); return send(200, {}) }
    if (p === '/__state') return send(200, { db, scene, user })
    if (dir && !/^\/(auth|rest|functions)\/v1\//.test(p)) {
      const file = path.join(dir, path.normalize(decodeURIComponent(p)))
      const hit = file.startsWith(path.resolve(dir)) && existsSync(file) && statSync(file).isFile() ? file : path.join(dir, 'index.html')
      const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon' }[path.extname(hit)] ?? 'application/octet-stream'
      res.writeHead(200, { 'content-type': type })
      const data = readFileSync(hit)
      return res.end(type === 'text/javascript' ? data.toString('utf8').replaceAll('http://localhost:54399', `http://${req.headers.host}`) : data)
    }
    if (scene.offline) return req.socket.destroy()
    if (scene.slow) await new Promise((r) => setTimeout(r, scene.slow))

    if (p === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'password' && body.password !== PASSWORD) return send(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
      return send(200, session())
    }
    if (p === '/auth/v1/signup') {
      user.user_metadata = { ...body.data }
      return send(200, body.confirm === false ? { user } : session())
    }
    if (p === '/auth/v1/verify') return body.token_hash === 'good' ? send(200, session()) : send(403, { code: 'otp_expired', error_code: 'otp_expired', msg: 'expired' })
    if (p === '/auth/v1/user') {
      if (req.method === 'PUT' && body.data) Object.assign(user.user_metadata, body.data)
      return send(200, user)
    }
    if (p.startsWith('/auth/v1/')) return send(p.endsWith('logout') ? 204 : 200, p.endsWith('logout') ? undefined : {})

    if (p === '/functions/v1/entitlement') {
      if (body.action === 'start_plan_build') return scene.planBuild.allowed ? send(200, { buildId: randomUUID() }) : fail(403, 'plan_limit', 'S paketom Start lahko nov načrt sestaviš enkrat na mesec.')
      const none = scene.tier === 'none' || !scene.tier
      return send(200, {
        tier: none ? null : scene.tier, chosenTier: null, interval: null, trialEndsAt: scene.tier === 'trial' ? new Date(Date.now() + 5 * 864e5).toISOString() : null,
        paymentsEnabled: scene.paymentsEnabled, comped: false, paymentFailed: false, hasCustomer: scene.tier === 'pro', renewsAt: null, cancelAtPeriodEnd: false,
        review: scene.tier !== 'start' && !none, planBuild: scene.planBuild, chat: { limit: scene.chatLimit, used: scene.chatUsed, left: Math.max(0, scene.chatLimit - scene.chatUsed) },
      })
    }
    if (p === '/functions/v1/delete-account') {
      if (scene.deleteBlocked) return fail(409, 'subscription_active', 'Naročnina je še aktivna. Najprej jo prekliči.')
      if (body.password !== PASSWORD) return fail(403, 'wrong_password', 'Geslo ni pravilno.')
      reset()
      return send(200, { deleted: true })
    }
    if (p === '/functions/v1/ai-proxy') {
      if (req.method === 'GET') return send(200, { provider: scene.provider })
      if (scene.functionFail) return fail(scene.functionFail.status, scene.functionFail.code, scene.functionFail.message)
      if (body.kind === 'chat') scene.chatUsed++
      scene.lastAi = body
      return send(200, { content: ai(body), choices: [{ message: { content: ai(body) } }] })
    }

    if (p.startsWith('/rest/v1/')) {
      const name = p.slice(9)
      if (scene.failTables.includes(name) || scene.failTables.includes('*')) return send(500, { message: 'broken on purpose', code: 'XX000' })
      const rows = rest(req, name, url.searchParams, body, req.headers.prefer ?? '')
      if (/pgrst\.object/.test(req.headers.accept ?? '')) return rows.length ? send(200, rows[0]) : send(406, { code: 'PGRST116', details: 'The result contains 0 rows', message: 'no rows' })
      return send(200, rows, { 'content-range': `0-${Math.max(0, rows.length - 1)}/${rows.length}` })
    }
    send(404, { message: 'not here' })
  }
  return http.createServer((req, res) => handle(req, res).catch((err) => { console.error(err); res.destroy() }))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.argv[2]) || 54399
  createBackend(process.argv[3]).listen(port, () => console.log(`fake backend on http://localhost:${port}`))
}
