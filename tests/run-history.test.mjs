// Run history and run corrections (AUDIT F1, F2).
import fs from 'node:fs'
import { groupByWeek, paceOf } from '../src/core/run-history.js'
import { validateWorkout } from '../src/core/validate.js'
import { check, summary } from './harness.mjs'

console.log('\n=== F2: runs by week with totals ===')
const runs = [
  { id: 'a', date: '2026-11-12', distance: 5, duration: 30 },   // Thu
  { id: 'b', date: '2026-11-09', distance: 8.2, duration: 50 }, // Mon, same week
  { id: 'c', date: '2026-11-08', distance: 0, duration: 0 },    // Sun, missed, previous week
  { id: 'd', date: '2026-11-03', distance: 10, duration: 61 },  // Tue, previous week
]
const weeks = groupByWeek(runs)
check('two calendar weeks, newest first', weeks.length === 2 && weeks[0].weekStart === '2026-11-09' && weeks[1].weekStart === '2026-11-02')
check('totals count real runs only', weeks[0].km === 13.2 && weeks[0].count === 2 && weeks[1].km === 10 && weeks[1].count === 1)
check('a missed session is listed but not counted', weeks[1].runs.length === 2)
check('pace 6:00/km', paceOf(runs[0]) === 6)
check('no pace for a missed session', paceOf(runs[2]) === null)

console.log('\n=== F1: edit and delete a run ===')
const db = fs.readFileSync('src/core/db.js', 'utf8')
const fn = (name) => db.slice(db.indexOf(`export async function ${name}(`), db.indexOf('\n}\n', db.indexOf(`export async function ${name}(`)))
check('updateWorkout validates like a new run', /validateWorkout\(\{ \.\.\.fields, user_id: userId \}\)/.test(fn('updateWorkout')))
check('update and delete are scoped to the runner', /\.eq\('user_id', userId\)/.test(fn('updateWorkout')) && /\.eq\('user_id', userId\)/.test(fn('deleteWorkout')))
check('both drop cached runs', /invalidateReads\('workouts', userId\)/.test(fn('updateWorkout')) && /invalidateReads\('workouts', userId\)/.test(fn('deleteWorkout')))
check('a future date is refused on edit too', validateWorkout({ user_id: 'u', date: '2999-01-01', distance: 5, duration: 30 }).ok === false)
const page = fs.readFileSync('src/pages/History.jsx', 'utf8')
check('history page edits and deletes (with a confirm)', /updateWorkout\(userId, run\.id/.test(page) && /deleteWorkout\(userId, run\.id\)/.test(page) && /<Dialog/.test(page))
check('reachable from the Dashboard', /to="\/teki"/.test(fs.readFileSync('src/pages/Dashboard.jsx', 'utf8')) && /path="\/teki"/.test(fs.readFileSync('src/App.jsx', 'utf8')))

export default summary('run-history')
