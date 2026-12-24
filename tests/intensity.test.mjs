/**
 * Intensity and placement: how many quality days a runner gets, how far apart
 * they stand, race week, and the post-race clocks. The placement rules are
 * checked on whole seasons, across levels, ages and run days
 * (docs/PLAN-QUALITY.md, 1, 8, 9, 12).
 */
import { pacesFromVdot, DAYS } from '../src/core/periodization.js'
import { qualityCap, hardGapDays, lastQualityDaysBeforeRace, postRaceClocks, HARD_TYPES } from '../src/core/planning/intensity.js'
import { buildSeason, planBlocks, placeRoles } from '../src/core/planning/season.js'
import { taperFor } from '../src/core/planning/rules.js'
import { pickRunDays } from '../src/core/planning/days.js'
import { check, summary } from './harness.mjs'

console.log('\n=== INTENSITY AND PLACEMENT ===')

// -- quality days -------------------------------------------------------------
const cap = (over) => qualityCap({ level: 'intermediate', phase: 'build', ...over })
check('2 runs a week: one quality day beside the long run, for a novice too', cap({ runDays: 2 }) === 1 && cap({ level: 'novice', runDays: 2 }) === 1)
check('4 runs: one in base, two when speed is built', cap({ phase: 'base', runDays: 4 }) === 1 && cap({ runDays: 4 }) === 2)
check('never more than two, the long run is the third key day', cap({ level: 'elite', runDays: 7 }) === 2)
check('3 runs: two only for a trained marathoner or an advanced runner without a recent injury (FIRST)',
  cap({ runDays: 3 }) === 1 && cap({ runDays: 3, marathon: true, injuryFree: true }) === 2 &&
  cap({ runDays: 3, level: 'advanced', injuryFree: true }) === 2 && cap({ runDays: 3, level: 'advanced' }) === 1)
check('from 60: one', cap({ level: 'advanced', runDays: 6, age: 62 }) === 1)
check('teenagers: one', cap({ level: 'elite', runDays: 6, age: 16 }) === 1)

// -- gaps, race week, clocks ----------------------------------------------------
check('gap: 48 h = 2 days, 60 h = 3, 72 h = 3', hardGapDays(48) === 2 && hardGapDays(60) === 3 && hardGapDays(72) === 3)
check('last quality 4 days out for 5-10 km, 6 for a half and a marathon',
  lastQualityDaysBeforeRace(10) === 4 && lastQualityDaysBeforeRace(21.1) === 6 && lastQualityDaysBeforeRace(42.2) === 6)
const c10 = postRaceClocks(10)
check('post-race: no intensity ceil(10/3) = 4 days, load back ceil(10/1.609) = 7', c10.no_intensity_days === 4 && c10.load_back_days === 7)
const c10old = postRaceClocks(10, 55)
check('post-race from 50: clocks x 1.25, rounded up', c10old.no_intensity_days === 5 && c10old.load_back_days === 9)
const cm = postRaceClocks(42.2)
check('post-marathon: 2 days off, weeks at 30/50/70/85%', cm.no_running_days === 2 && cm.week_fractions.join() === '0.3,0.5,0.7,0.85')

// -- whole seasons ------------------------------------------------------------
const idx = (d) => DAYS.indexOf(d.day)
const bad = { gap: [], race: [], easyLong: [], days: [], kind: [] }
let seasons = 0
for (const level of ['beginner', 'novice', 'intermediate', 'advanced']) {
  for (const age of [16, 30, 54, 66]) {
    for (const raceKm of [5, 10, 21.1, 42.2]) {
      for (const days of [1, 2, 3, 4, 5, 6, 7]) {
        for (const totalWeeks of [6, 13, 30]) {
          const start = { beginner: 12, novice: 18, intermediate: 32, advanced: 60 }[level]
          const hours = age >= 60 ? 72 : age >= 50 ? 60 : 48
          const paces = pacesFromVdot({ beginner: 32, novice: 36, intermediate: 42, advanced: 52 }[level])
          paces.goal = paces.threshold
          const { weeks } = buildSeason({
            mode: 'race', totalWeeks, raceKm, race: { day: 'Sunday', walkBreaks: false }, runDays: pickRunDays({ count: days, available: null, noBackToBack: false }),
            paces, age, hrAge: age, level, injuryFree: true, limits: { hardGapHours: hours, recoveryEvery: age >= 50 ? 3 : 4 },
            startWeekly: start, currentWeekly: start, startLong: Math.round(start * 0.4), longMaxKm: 32, taper: taperFor(raceKm, { level, peakKm: start }),
            qualityFrom: 0, intentFor: () => '',
          })
          seasons++
          const id = `${level} ${age}y ${raceKm} km ${days}d ${totalWeeks}w`
          for (const w of weeks) {
            const runs = w.days.filter((d) => d.type !== 'rest')
            const q = runs.filter((d) => HARD_TYPES.has(d.type) || d.type === 'time_trial')
            if (runs.length > days) bad.days.push(`${id} week ${w.week_number}`)
            if (runs.some((d) => !d.kind || !d.purpose)) bad.kind.push(`${id} week ${w.week_number}`)
            for (let i = 1; i < q.length; i++) if (idx(q[i]) - idx(q[i - 1]) < Math.min(hardGapDays(hours), 3)) bad.gap.push(`${id} week ${w.week_number}`)
            const race = runs.find((d) => d.type === 'race')
            if (race && q.some((d) => idx(race) - idx(d) < 4)) bad.race.push(`${id} week ${w.week_number}`)
            const long = runs.find((d) => d.type === 'long')
            if (long && w.phase !== 'taper' && runs.some((d) => d.type === 'easy' && d.distance_km > long.distance_km)) bad.easyLong.push(`${id} week ${w.week_number}`)
          }
        }
      }
    }
  }
}
const none = (list) => list.length === 0 || console.log(`       ${list.length}: ${list.slice(0, 4).join(' | ')}`) === true
check(`${seasons} seasons built`, seasons > 1000)
check('two quality days keep their gap', none(bad.gap))
check('race week: nothing hard in the last three days', none(bad.race))
check('no easy run is longer than the long run', none(bad.easyLong))
check('never more run days than asked for', none(bad.days))
check('every run has a kind and a purpose', none(bad.kind))

const roles = placeRoles(['Tuesday', 'Wednesday', 'Friday', 'Sunday'], 2, 2)
check('long run on Sunday, quality on Tuesday and Friday', roles.long === 'Sunday' && roles.quality.join() === 'Tuesday,Friday')
check('weekend-only runners are marked: the two days share the work', placeRoles(['Saturday', 'Sunday'], 1, 2).squeezed === true)
const year = planBlocks({ totalWeeks: 52, raceKm: 21.1, taperWeeks: 2, every: 4, tier: 'intermediate' })
check('a year to a half: development cycles first, then the race block', year.length >= 7 && year.reduce((s, b) => s + b.weeks, 0) === 52 && year.at(-1).phase === 'taper')
check('no block longer than 13 weeks', Math.max(...year.map((b) => b.weeks)) <= 13)

export default summary('intensity')
