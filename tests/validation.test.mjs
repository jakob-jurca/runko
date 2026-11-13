// Input limits (AUDIT S8, P5, S11): cleaned in the app, enforced in the database.
import fs from 'node:fs'
import { sanitizeText, LIMITS, sanitizeProfile } from '../src/core/validate.js'
import { check, summary } from './harness.mjs'

console.log('\n=== S8 / P5: validate.js wired in, DB limits ===')
const src = fs.readFileSync('src/core/validate.js', 'utf8')
const RAW = new RegExp('[' + [[0, 8], [11, 12], [14, 31], [127, 127], [0x2028, 0x2029]].map(([a, b]) => String.fromCharCode(a) + '-' + String.fromCharCode(b)).join('') + ']')
check('validate.js holds no raw control characters (git/grep see text)', !RAW.test(src))
const zw = String.fromCharCode(0x200b), ls = String.fromCharCode(0x2028), nul = String.fromCharCode(0)
check('control and zero-width characters are stripped', sanitizeText('a' + nul + 'b' + zw + 'c' + ls + 'd') === 'abcd')
check('newlines are kept, runs of blank lines collapsed', sanitizeText('a\n\n\n\nb') === 'a\n\nb')
check('text is cut to its limit', sanitizeText('x'.repeat(5000), LIMITS.notes).length === LIMITS.notes)
check('empty text becomes null', sanitizeText('   ') === null)
check('profile age clamps to 15+', sanitizeProfile({ age: 12 }).age === 15)

const db = fs.readFileSync('src/core/db.js', 'utf8')
check('db.js imports validate.js', /from '\.\/validate\.js'/.test(db))
check('profile writes clean the free-text columns', (db.match(/cleanProfileText\(/g) || []).length >= 3)
check('workout notes are cleaned before insert', /notes: sanitizeText\(workout\.notes, LIMITS\.notes\)/.test(db))
check('chat messages are cleaned before insert', /content: sanitizeText\(content, role === 'user' \? LIMITS\.chatMessage : LIMITS\.chatReply\)/.test(db))
check('memories are cleaned and cut to 200', /sanitizeText\(content, LIMITS\.memory\)/.test(fs.readFileSync('src/core/memory.js', 'utf8')) && LIMITS.memory === 200)

const v11 = fs.readFileSync('supabase/migration_v11.sql', 'utf8')
for (const [table, rule] of [
  ['users', 'char_length(name) <= 80'], ['users', 'char_length(coach_notes) <= 2000'],
  ['workouts', 'char_length(notes) <= 2000'], ['chat_messages', 'char_length(content) <= 8000'],
  ['coach_memory', 'char_length(content) <= 200'], ['training_plans', 'octet_length(plan_json::text) <= 200000'],
]) check(`DB check on ${table}: ${rule}`, v11.includes(rule))
check('DB limits match the app limits', LIMITS.name === 80 && LIMITS.notes === 2000 && LIMITS.chatReply === 8000)

console.log('\n=== P10: usage logs are pruned ===')
const v12 = fs.readFileSync('supabase/migration_v12.sql', 'utf8')
check('ai_usage older than 90 days is deleted', /delete from public\.ai_usage where created_at < now\(\) - interval '90 days'/.test(v12))
check('plan_builds older than 90 days go, the newest per runner stays', /delete from public\.plan_builds b[\s\S]*interval '90 days'[\s\S]*order by b2\.created_at desc[\s\S]*limit 1/.test(v12))
check('scheduled monthly with pg_cron', /cron\.schedule\('prune-usage-logs', '30 3 1 \* \*'/.test(v12))
check('clients cannot call the prune function', /revoke all on function public\.prune_usage_logs\(\) from public, anon, authenticated/.test(v12))

export default summary('validation')
