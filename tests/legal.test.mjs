// Terms, privacy and the 15+ rule (AUDIT S4).
import fs from 'node:fs'
import { LEGAL_VERSION, MIN_AGE, isUnderAge, legalAcceptance, hasAcceptedLegal, assertAgeAllowed } from '../src/core/legal.js'
import { signUp } from '../src/core/auth-flows.js'
import { t } from '../src/core/strings.js'
import { check, summary } from './harness.mjs'

console.log('\n=== S4: 15+ and legal acceptance ===')
check('minimum age is 15', MIN_AGE === 15)
check('14 is under age', isUnderAge(14) && isUnderAge('14'))
check('15 is allowed', !isUnderAge(15))
check('no age given is not "under age"', !isUnderAge(null) && !isUnderAge('') && !isUnderAge(undefined))

let threw = null
try { assertAgeAllowed({ age: 12, name: 'x' }) } catch (e) { threw = e }
check('assertAgeAllowed refuses an under-15 profile', threw?.code === 'under_15')
let ok = true
try { assertAgeAllowed({ age: 30 }); assertAgeAllowed({ name: 'only a name' }) } catch { ok = false }
check('assertAgeAllowed lets 15+ and age-less patches through', ok)

const meta = legalAcceptance(new Date('2026-11-12T10:00:00Z'))
check('acceptance stores the version, a timestamp and 15+', meta.legal_version === LEGAL_VERSION && meta.legal_accepted_at === '2026-11-12T10:00:00.000Z' && meta.age_15_plus === true)
check('hasAcceptedLegal: current version accepted', hasAcceptedLegal({ user_metadata: meta }))
check('hasAcceptedLegal: old version must accept again', !hasAcceptedLegal({ user_metadata: { ...meta, legal_version: '2025-01-01' } }))
check('hasAcceptedLegal: never accepted', !hasAcceptedLegal({ user_metadata: {} }) && !hasAcceptedLegal(null))

// signUp passes the acceptance to Supabase as user metadata.
let sent = null
const fake = { auth: { signUp: async (args) => { sent = args; return { data: { session: {}, user: { identities: [{}] } }, error: null } } } }
const res = await signUp(fake, { email: 'a@b.si', password: 'dolgogeslo1', redirectTo: 'https://x', metadata: meta })
check('signUp ok with metadata', res.ok === true)
check('signUp sends the acceptance as options.data', sent?.options?.data?.legal_version === LEGAL_VERSION && sent.options.emailRedirectTo === 'https://x')

// No write for an under-15 user: every users-row write in db.js is guarded.
const db = fs.readFileSync('src/core/db.js', 'utf8')
const fnBody = (name) => db.slice(db.indexOf(`export async function ${name}(`), db.indexOf('\n}\n', db.indexOf(`export async function ${name}(`)))
for (const fn of ['saveProfile', 'updateProfile']) {
  const body = fnBody(fn)
  check(`db.${fn}: age guard runs before the write`, body.includes('ageGuard(') && body.indexOf('ageGuard(') < body.indexOf("from('users')"))
}
check('only saveProfile/updateProfile write the users row', (db.match(/from\('users'\)\s*\.(upsert|insert|update)/g) || []).length === 2)
check('DB check: users.age 15..100', /users_age_check check \(age is null or age between 15 and 100\)/.test(fs.readFileSync('supabase/migration_v11.sql', 'utf8')))

const onboarding = fs.readFileSync('src/pages/Onboarding.jsx', 'utf8')
check('onboarding stops an under-15 age at the age step', /isUnderAge\(age\)/.test(onboarding) && /setUnderAge\(true\)/.test(onboarding))
check('Slovenian copy exists', Boolean(t.legal.underAgeTitle && t.legal.signupConsentRequired && t.legal.privacyDoc.length && t.legal.termsDoc.length))

export default summary('legal')
