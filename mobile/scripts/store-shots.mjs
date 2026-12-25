/**
 * Draft store pictures from the browser preview, with an invented runner.
 *   node scripts/store-shots.mjs <web export folder>
 * (the export must be built with EXPO_PUBLIC_SUPABASE_URL=http://localhost:54399)
 * They show what to photograph; the final ones are taken on a phone.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openBrowser } from './browser.mjs'
import { legalAcceptance } from '../../src/core/legal.js'
import { aiChoiceData } from '../lib/consent.js'

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DAY = 864e5
const WEEKS = 5
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const noon = (s) => new Date(`${s.slice(0, 10)}T12:00:00`)
const shift = (s, days) => { const d = noon(s); d.setDate(d.getDate() + days); return iso(d) }

/** The fixture's plan, begun WEEKS weeks before the next Tuesday, with its runs logged. */
function runner() {
  const data = JSON.parse(readFileSync(path.join(mobile, 'tests/fixtures/runner.json'), 'utf8'))
  const days = (2 - new Date().getDay() + 7) % 7
  const today = shift(iso(new Date()), days)
  const monday = shift(today, -1 - WEEKS * 7)
  const first = data.training_plans[0].created_at
  const oldMonday = shift(first, -((noon(first).getDay() + 6) % 7))
  const by = Math.round((noon(monday) - noon(oldMonday)) / DAY)
  const user = { ...data.users[0], event_date: shift(data.users[0].event_date, by) }
  const plans = JSON.parse(JSON.stringify(data.training_plans).replace(/\d{4}-\d\d-\d\d(?=")/g, (d) => shift(d, by)))
    .map((r) => ({ ...r, created_at: `${monday}T08:00:00Z` })).sort((a, b) => a.week_number - b.week_number)
  const workouts = []
  for (const row of plans) {
    row.plan_json.days.forEach((d, i) => {
      const date = shift(monday, (row.week_number - 1) * 7 + i)
      if (d.type === 'rest' || date >= today) return
      workouts.push({ id: `w${workouts.length}`, user_id: user.id, date, distance: d.distance_km, duration: Math.round(d.distance_km * 6.1), effort: 3, notes: '', source: 'manual', created_at: `${date}T18:00:00Z` })
    })
  }
  return { days, seed: { users: [user], training_plans: plans, workouts } }
}

const SIZES = { 'app-store': { width: 440, height: 956, scale: 3 }, 'google-play': { width: 360, height: 640, scale: 3 } }
const { days, seed } = runner()
const browser = await openBrowser()
try {
  await Promise.all(Object.entries(SIZES).map(async ([store, size]) => {
    const out = path.join(mobile, 'store', store, 'screenshots-draft')
    mkdirSync(out, { recursive: true })
    const p = await browser.phone({ dir: path.resolve(process.argv[2]), days, ...size })
    const shot = (name) => p.shot(path.join(out, `draft-${name}.png`))
    await p.post('/__seed', seed)
    await p.post('/__set', { metadata: { ...legalAcceptance(), ...aiChoiceData(true) } })
    await p.go('/')
    await p.until('Prijava')
    await p.type('E-pošta', 'tekac@example.com')
    await p.type('Geslo', 'geslo-geslo-1')
    await p.tap('Prijavi se')
    await p.until('Ta teden')
    await p.wait(500)
    await shot('1-danes')
    await p.tap('Načrt')
    await p.wait(600)
    await shot('2-nacrt')
    await p.tap('Trener')
    await p.tap('Noge so težke')
    await p.wait(1200)
    await shot('3-trener')
    await p.tap('Danes')
    await p.tap('Tvoja višina')
    await p.wait(700)
    await shot('4-vzpon')
    await p.go('/')
    await p.until('Ta teden')
    await p.tap('Opravljeno kot')
    await p.wait(1200)
    await shot('5-po-teku')
    if (p.problems.length) console.warn(store, p.problems)
  }))
} finally {
  await browser.close()
}
process.exit(0)
