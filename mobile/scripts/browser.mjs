/**
 * The app in headless Chrome against the fake backend, driven over the
 * DevTools protocol (no extra packages). For looking at screens and for draft
 * store pictures. A browser is not a phone: what runs here still needs one.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createBackend } from '../tests/fake-backend.mjs'

const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => p && existsSync(p))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export async function openBrowser() {
  if (!CHROME) throw new Error('Chrome not found; set CHROME_PATH.')
  const profile = mkdtempSync(path.join(os.tmpdir(), 'runko-chrome-'))
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--lang=sl', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const ws = await new Promise((done, fail) => {
    let text = ''
    proc.stderr.on('data', (d) => {
      text += d
      const m = /DevTools listening on (ws:\S+)/.exec(text)
      if (m) done(m[1])
    })
    setTimeout(() => fail(new Error('Chrome did not start')), 15000)
  })
  const socket = new WebSocket(ws)
  await new Promise((r) => { socket.onopen = r })
  let id = 0
  const waiting = new Map()
  const listeners = []
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) {
      const w = waiting.get(m.id)
      waiting.delete(m.id)
      if (m.error) w?.fail(new Error(m.error.message))
      else w?.done(m.result)
    } else listeners.forEach((l) => l(m))
  }
  const call = (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++id, { done, fail })
    socket.send(JSON.stringify({ id, method, params, sessionId }))
  })

  /** One runner's phone: its own storage, its own backend. */
  const phone = async ({ dir, width = 390, height = 844, scale = 2, text = 1, still = true, days = 0 }) => {
    const server = createBackend(dir)
    await new Promise((r) => server.listen(0, r))
    const origin = `http://localhost:${server.address().port}`
    const { browserContextId } = await call('Target.createBrowserContext')
    const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId, width, height })
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
    const send = (method, params) => call(method, params, sessionId)
    const problems = []
    listeners.push((m) => {
      if (m.sessionId !== sessionId) return
      if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description?.slice(0, 600) ?? m.params.exceptionDetails.text)
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 600))
    })
    await Promise.all([send('Page.enable'), send('Runtime.enable')])
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: true })
    await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    if (still) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    // Another day of the week, so a training day can be looked at on any date.
    if (days) await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const R = Date, off = ${days * 864e5}; Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + off) } static now() { return R.now() + off } } }` })
    const js = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    }
    const post = (where, body) => fetch(origin + where, { method: 'POST', body: JSON.stringify(body) })
    const text_ = () => js('document.body.innerText')
    const until = async (what, ms = 8000) => {
      const end = Date.now() + ms
      while (Date.now() < end) {
        if ((await text_().catch(() => '')).includes(what)) return
        await wait(80)
      }
      throw new Error(`"${what}" did not appear. On screen:\n${(await text_()).slice(0, 700)}`)
    }
    // The last visible element whose label or text matches; screens under the top one stay in the DOM.
    const FIND = `(want) => {
      const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[aria-hidden="true"],[inert]') && getComputedStyle(e).visibility !== 'hidden' }
      const all = [...document.querySelectorAll('button,a,input,textarea,[role],[tabindex="0"]')].filter(seen)
      const name = (e) => (e.getAttribute('aria-label') || e.placeholder || e.innerText || '').trim()
      return all.filter((e) => name(e) === want).pop() || all.filter((e) => name(e).includes(want)).pop()
    }`
    const tap = async (want, ms = 6000) => {
      const end = Date.now() + ms
      while (Date.now() < end) {
        const ok = await js(`(() => { const e = (${FIND})(${JSON.stringify(want)}); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.click(); return true })()`)
        if (ok) return wait(120)
        await wait(80)
      }
      throw new Error(`Nothing to tap: "${want}". On screen:\n${(await text_()).slice(0, 700)}`)
    }
    const type = async (want, value) => {
      const ok = await js(`(() => { const e = (${FIND})(${JSON.stringify(want)}); if (!e) return false; e.focus(); e.select?.(); return true })()`)
      if (!ok) throw new Error(`No field "${want}"`)
      await send('Input.insertText', { text: value })
      await wait(40)
    }
    return {
      origin, js, tap, type, until, post, problems, text: text_, wait, send,
      state: async () => (await fetch(`${origin}/__state`)).json(),
      go: async (where) => {
        await send('Page.navigate', { url: origin + where })
        await wait(400)
        if (text !== 1) await js(`document.documentElement.style.fontSize='${16 * text}px'`)
      },
      scroll: (y) => js(`(() => { const all = [...document.querySelectorAll('div')].filter((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.getBoundingClientRect().width > 100); const e = all[all.length - 1]; if (e) e.scrollTop = ${y === 'end' ? 'e.scrollHeight' : y}; return e ? e.scrollHeight : 0 })()`),
      shot: async (file) => {
        await wait(150)
        const { data } = await send('Page.captureScreenshot', { format: 'png' })
        writeFileSync(file, Buffer.from(data, 'base64'))
      },
      close: async () => {
        await call('Target.disposeBrowserContext', { browserContextId }).catch(() => {})
        server.closeAllConnections()
        server.close()
      },
    }
  }
  const close = async () => {
    await call('Browser.close').catch(() => {})
    await wait(300)
    proc.kill()
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }) } catch { /* Chrome lets go of it later */ }
  }
  return { phone, close }
}
