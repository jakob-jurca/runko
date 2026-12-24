/**
 * coach-review.mjs — writes the plans into docs/COACH-REVIEW.md, for a human coach.
 *   node tests/quality/coach-review.mjs
 * The text around them is written by hand; only what stands between the
 * PLANS markers is replaced, always from the engine as it is now.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { RUNNERS } from './runners.mjs'
import { planFor } from './print.mjs'
import { t } from '../../src/core/strings.js'

const FILE = new URL('../../docs/COACH-REVIEW.md', import.meta.url)
const DAY = { Monday: 'pon', Tuesday: 'tor', Wednesday: 'sre', Thursday: 'čet', Friday: 'pet', Saturday: 'sob', Sunday: 'ned' }
const comma = (n) => String(n).replace('.', ',')
const PLANS = [
  ['half-52w-2d', '1. Polmaraton čez eno leto, dva teka na teden', 'Tekač, 27 let, teče 18 mesecev, zdaj okrog 16 km na teden, najdaljši tek 8 km. Tekma: 21,1 km, brez ciljnega časa.'],
  ['10k-12w-novice', '2. Začetnik, 10 km čez 12 tednov, trije teki na teden', 'Tekač, 36 let, teče 8 mesecev, zdaj okrog 14 km na teden, najdaljši tek 6 km. Tekma: 10 km, brez ciljnega časa.'],
  ['mar-24w-slow', '3. Počasnejši maratonec, 24 tednov, pet tekov na teden', null],
]

const session = (d) => {
  if (d.type === 'race') return `${DAY[d.day]}: **tekma ${comma(d.distance_km)} km**`
  const main = (d.segments || []).filter((s) => ['main', 'finish'].includes(s.kind)).map((s) => s.text).join('; ')
  const more = d.long_option ? ' (†)' : ''
  return `${DAY[d.day]}: ${d.title}, ${comma(d.distance_km)} km${more}${main ? ` (${main})` : ''}`
}

const one = ([id, title, who]) => {
  const r = RUNNERS.find((x) => x.id === id)
  const p = planFor(r)
  const f = r.profile
  const person = who ?? `Tekač, ${f.age} let, teče ${f.experience_months} mesecev, zdaj okrog ${f.weekly_volume_km} km na teden, najdaljši tek ${f.longest_run_km} km. Tekma: maraton${f.target_time_min ? `, ciljni čas ${Math.floor(f.target_time_min / 60)}:${String(f.target_time_min % 60).padStart(2, '0')}` : ', brez ciljnega časa'}.`
  const pace = p.skeleton.paces
  const names = { easy: 'lahkoten tek', marathon: 'zmeren (maratonski)', threshold: 'prag', interval: 'intervali', repetition: 'ponovitve', goal: 'ciljni tempo' }
  return [
    `### ${title}`, '', person, '',
    `Tempi (na km): ${Object.entries(names).filter(([k]) => pace[k]).map(([k, n]) => `${n} ${pace[k].label}`).join(', ')}.`, '',
    `Kaj aplikacija pove tekaču: »${p.planning.explain.intro}«`, '',
    '| Teden | Blok | km | Treningi |', '|---|---|---|---|',
    ...p.weeks.map((w) => `| ${w.week_number}${w.is_recovery ? ' (lažji)' : ''} | ${t.plan.phases[w.phase]} | ${Math.round(w.days.reduce((s, d) => s + (d.type === 'race' ? 0 : d.distance_km || 0), 0))}${w.days.some((d) => d.type === 'race') ? ' + tekma' : ''} | ${w.days.filter((d) => d.type !== 'rest').map(session).join('<br>')} |`),
    '',
  ].join('\n')
}

const doc = readFileSync(FILE, 'utf8')
const [before, rest] = doc.split('<!-- PLANS -->')
const after = rest.split('<!-- /PLANS -->')[1]
writeFileSync(FILE, `${before}<!-- PLANS -->\n${PLANS.map(one).join('\n')}<!-- /PLANS -->${after}`)
