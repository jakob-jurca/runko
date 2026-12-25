/**
 * verify-production.mjs — the real flows on the live site, with a throwaway
 * account that is deleted at the end (CLAUDE.md, safeguard 3).
 *
 *   node scripts/verify-production.mjs
 *
 * Signs up, builds a plan, signs out and in, checks in, logs a run, asks the
 * coach one question, then deletes the account in Settings and checks that
 * nothing is left. About two minutes. Uses three or four AI calls of the
 * shared Groq quota. The password is random, lives only in memory and is
 * never printed. Needs Chrome and .env (the public Supabase address and key).
 */
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const PRODUCTION = 'https://runko-omega.vercel.app'
const base = process.argv[2] ?? PRODUCTION
const local = /^http:\/\/localhost:\d+$/.test(base)
if (base !== PRODUCTION && !local) throw new Error('only production or localhost')
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const api = local ? process.env.SIM_URL : env.VITE_SUPABASE_URL
const anon = local ? 'sim' : env.VITE_SUPABASE_ANON_KEY
const CHROME = process.env.CHROME_PATH ?? { win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe', darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' }[process.platform] ?? 'google-chrome'
const TABLES = ['training_plans', 'workouts', 'chat_messages', 'coach_memory', 'health_profiles', 'training_breaks', 'weekly_reviews', 'plan_weeks', 'daily_checkins', 'runner_prefs', 'push_subscriptions', 'usage_events', 'answer_reports']

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const creds = { email: `verify-${Date.now()}@example.test`, password: crypto.randomBytes(24).toString('base64url') }
let failed = 0
const check = (label, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}${!ok && detail ? ` (${detail})` : ''}`)
  return ok
}

// --- a phone-sized headless Chrome ------------------------------------------
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'runko-verify-'))
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' })
let port
for (let i = 0; i < 60 && !port; i++) {
  await sleep(150)
  try { port = fs.readFileSync(path.join(profileDir, 'DevToolsActivePort'), 'utf8').split('\n')[0] } catch { /* starting */ }
}
const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => { ws.onopen = r })
let id = 0
const waiting = new Map()
const errors = []
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data)
  if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id) }
  if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 200))
}
const cmd = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => {
  const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'page error')
  return r.result?.result?.value
}
const text = () => ev('document.body.innerText').catch(() => '')
const until = async (test, seconds = 20) => {
  for (let i = 0; i < seconds * 4; i++) { if (await Promise.resolve().then(test).catch(() => false)) return true; await sleep(250) }
  return false
}
const at = () => ev('location.pathname')
const go = async (to) => { await cmd('Page.navigate', { url: base + to }); await sleep(600); await until(() => ev(`document.querySelector('h1,form') && !document.querySelector('.skeleton,[aria-busy=true]')`)) ; await sleep(600) }
const click = async (label, sel = 'button,a') => {
  const find = `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>!e.disabled&&e.getClientRects().length&&e.innerText.trim().startsWith(${JSON.stringify(label)}))`
  if (!(await until(() => ev(`Boolean(${find})`), 15))) throw new Error(`no "${label}" on ${await at()}: ${(await text()).slice(0, 300)}`)
  await ev(`${find}.click()`)
}
const fill = (sel, value) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});Object.getOwnPropertyDescriptor((e.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement).prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`)
const signInForm = async () => { await fill('#auth-email', creds.email); await fill('#auth-password', creds.password); await ev(`document.querySelector('form').requestSubmit()`) }

// --- the account's own rows, read with its own session ----------------------
let session
const readSession = () => ev(`(()=>{const k=Object.keys(localStorage).find(k=>/^sb-.*-auth-token$/.test(k));return k?JSON.parse(localStorage.getItem(k)):null})()`)
const rest = (query, { method = 'GET', body, prefer } = {}) => fetch(`${api}/rest/v1/${query}`, {
  method, body: body && JSON.stringify(body),
  headers: { apikey: anon, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json', Prefer: prefer ?? 'return=representation' },
})
const rows = async (table) => (await rest(`${table}?select=*&user_id=eq.${session.user.id}`)).json()

const day = (n) => new Date(Date.now() - n * 86_400_000)
const DRAFT = {
  step: 'notes', path: 'quick', aim: 'race', name: 'Preizkus', age: '30', weight: '70', level: 'beginner', targetDistance: '5', hasDate: false,
  experienceMonths: '6', weeklyVolume: '10', longestRun: '4', daysPerWeek: '3', pregnancyStatus: 'none', painAtRest: false, injury12m: false, breakBand: '0',
}

let deleted = false
try {
  await cmd('Page.enable'); await cmd('Runtime.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  console.log(`\n${base}`)

  await go('/auth?mode=signup')
  if (!(await until(() => ev(`Boolean(document.querySelector('input[type=checkbox]'))`)))) throw new Error('no sign-up form')
  await ev(`document.querySelector('input[type=checkbox]').click()`)
  await signInForm()
  check('sign-up opens onboarding', await until(async () => (await at()) === '/onboarding'), (await text()).slice(0, 200))
  session = await readSession()
  console.log(`       test account ${session.user.id}`)

  // The answers, as the draft the app itself keeps; the plan is built by the app.
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `if(!sessionStorage.vp){sessionStorage.vp=1;localStorage.setItem('runko_onboarding_v1',${JSON.stringify(JSON.stringify(DRAFT))})}` })
  await go('/onboarding')
  await click('Sestavi mi načrt')
  check('creating a plan', await until(async () => (await at()) === '/zacetek', 90), (await text()).slice(0, 300))
  const plans = await rows('training_plans')
  check('the plan is stored', plans.length > 0 && plans.every((p) => p.plan_json?.days?.length === 7))
  await go('/plan')
  check('the plan page shows it', /Teden|teden/.test(await text()))

  await ev(`(()=>{const k=Object.keys(localStorage).find(k=>/^sb-.*-auth-token$/.test(k));localStorage.removeItem(k)})()`)
  await go('/auth')
  if (!(await until(() => ev(`Boolean(document.querySelector('#auth-password'))`)))) throw new Error('no sign-in form')
  await signInForm()
  check('sign-in opens the app', await until(async () => (await at()) === '/' && /Kako so danes noge/.test(await text())), (await text()).slice(0, 200))
  session = await readSession()

  await click('Sveže')
  check('the daily check-in is saved', await until(async () => (await rows('daily_checkins')).length === 1))

  await go('/log?distance=3&duration=20&effort=2')
  await click('Shrani tek')
  check('logging a run', await until(async () => (await rows('workouts')).some((w) => Number(w.distance) === 3)), (await text()).slice(0, 200))
  await sleep(2500)
  check('the moment after the run', /\+\d+ m/.test(await text()), (await text()).slice(0, 200))

  // The shared AI quota counts per minute: give it one before the coach.
  if (!local) { console.log('       waiting a minute for the AI quota'); await sleep(60_000) }
  await go('/chat')
  await click('Noge so težke')
  const answered = async () => (await rows('chat_messages')).some((m) => m.role === 'assistant' && m.content.length > 20)
  let coach = await until(answered, 45)
  if (!coach && !local) {
    await sleep(45_000)
    await click('Poskusi znova').catch(() => {})
    coach = await until(answered, 45)
  }
  check('the coach answers', coach, (await text()).slice(-300))

  // Fill the remaining new tables, so that deletion has something to delete.
  // The device address is made up and reminders stay off: nothing is sent.
  const uid = session.user.id
  await rest('runner_prefs?on_conflict=user_id', { method: 'POST', body: { user_id: uid, enabled: false }, prefer: 'resolution=merge-duplicates' })
  await rest('push_subscriptions', { method: 'POST', body: { user_id: uid, endpoint: `https://fcm.googleapis.com/fcm/send/verify-${uid}`, p256dh: 'A'.repeat(87), auth: 'A'.repeat(22) } })
  const week = `training_plans?user_id=eq.${uid}&week_number=eq.1`
  await rest(week, { method: 'PATCH', body: { created_at: day(3).toISOString() } })
  await rest(week, { method: 'PATCH', body: { created_at: day(0).toISOString() } })
  const filled = {}
  for (const x of TABLES) filled[x] = (await rows(x)).length
  console.log('       rows before deletion:', JSON.stringify(filled))
  if (!local) check('every new table holds a row', ['plan_weeks', 'daily_checkins', 'runner_prefs', 'push_subscriptions', 'usage_events'].every((x) => filled[x] > 0))
} catch (err) {
  check('the walk-through finished', false, err.message)
} finally {
  // Always delete the account, also after a failure.
  try {
    if (session) {
      await go('/settings')
      await click('Izbriši račun')
      await sleep(300)
      await fill('#delete-password', creds.password)
      await click('Izbriši za vedno')
      deleted = await until(async () => !(await readSession()), 40)
      check('deleting the account in Settings', deleted, (await text()).slice(-300))
      if (deleted && !local) {
        // The old session can still ask; the function itself counts all tables as the server.
        const left = {}
        for (const x of TABLES) { const r = await rows(x); if (!Array.isArray(r) || r.length) left[x] = r.length ?? r.message }
        check('no rows are left', Object.keys(left).length === 0, JSON.stringify(left))
        const again = await fetch(`${api}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify(creds) })
        check('the deleted account cannot sign in', again.status === 400, String(again.status))
      }
    }
  } catch (err) {
    check('deleting the account', false, err.message)
  }
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
  if (session && !deleted) console.log(`       NOT DELETED: test account ${session.user.id}`)
  await Promise.race([cmd('Browser.close'), sleep(2000)]); chrome.kill()
  try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* Chrome still closing */ }
}
console.log(failed ? `\nPRODUCTION CHECK FAILED: ${failed}` : '\nPRODUCTION CHECK PASSED')
process.exit(failed ? 1 : 0)
