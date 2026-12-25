import { check, summary } from '../../tests/harness.mjs'
import { gateFor } from '../lib/gate.js'
import { aiChoice, aiChoiceData, isAiAllowed, setAiAllowed } from '../lib/consent.js'
import { legalAcceptance } from '../../src/core/legal.js'

const user = (meta) => ({ id: 'u', user_metadata: meta })
const full = { ...legalAcceptance(), ...aiChoiceData(true) }
const open = { booting: false, resetLink: false, recovery: false, session: { user: user(full) }, loadingData: false, failed: false, access: { tier: 'pro' }, profile: { id: 'u' } }
const g = (over) => gateFor({ ...open, ...over })

check('a runner with everything is in the app', g({}) === 'app')
check('nothing shows before the start is done', g({ booting: true, session: null }) === 'loading')
check('no session: sign in', g({ session: null }) === 'auth')
check('a reset link comes before the app', g({ recovery: true }) === 'reset' && g({ resetLink: true, session: null }) === 'reset')
check('old terms: accept again', g({ session: { user: user({ ...full, legal_version: '2020-01-01' }) } }) === 'legal')
check('no confirmed age 15+: stop', g({ session: { user: user({ ...full, age_15_plus: false }) } }) === 'legal')
check('terms come before ended access', g({ session: { user: user({}) }, access: { tier: 'none' } }) === 'legal')
check('a failed load is an error, not an ended access', g({ failed: true, access: null, profile: null }) === 'error')
check('still loading', g({ loadingData: true, access: null, profile: null }) === 'loading')

// Who gets in is the server's answer, however the access was obtained.
for (const tier of ['start', 'pro']) check(`tier ${tier} opens the app`, g({ access: { tier } }) === 'app')
for (const source of ['trial', 'comped', 'creator', 'stripe']) check(`access from ${source} opens the app`, g({ access: { tier: 'pro', source } }) === 'app')
for (const paymentsEnabled of [true, false]) {
  check(`ended access stays ended (paymentsEnabled ${paymentsEnabled})`, g({ access: { tier: 'none', paymentsEnabled } }) === 'ended')
  check(`open access stays open (paymentsEnabled ${paymentsEnabled})`, g({ access: { tier: 'pro', paymentsEnabled } }) === 'app')
}
check('no answer about access opens nothing', g({ access: null }) === 'ended' && g({ access: { tier: 'something' } }) === 'ended')

check('AI question comes before the intake', g({ session: { user: user(legalAcceptance()) }, profile: null }) === 'ai')
check('declining the AI does not close the app', g({ session: { user: user({ ...legalAcceptance(), ...aiChoiceData(false) }) } }) === 'app')
check('no profile: the intake', g({ profile: null }) === 'onboarding')

check('AI choice is read back', aiChoice(user(aiChoiceData(true))) === 'allowed' && aiChoice(user(aiChoiceData(false))) === 'declined')
check('not asked is not a yes', aiChoice(user({})) === null && aiChoice(null) === null)
check('a yes to an older text is asked again', aiChoice(user({ ai_consent: true, ai_consent_version: '2020-01-01' })) === null)
check('AI calls are off until allowed', isAiAllowed() === false)
setAiAllowed('yes')
check('only a real yes turns them on', isAiAllowed() === false)
setAiAllowed(true)
check('allowed after a yes', isAiAllowed() === true)

// Without the yes, core/ai.js must stop before the network.
const { readFileSync } = await import('node:fs')
const ai = readFileSync(new URL('../../src/core/ai.js', import.meta.url), 'utf8')
const call = ai.slice(ai.indexOf('function callAi'))
check('every AI call asks first', call.indexOf('aiAllowed()') > 0 && call.indexOf('aiAllowed()') < call.search(/functions\.invoke|fetch\(|callFunction\(/))

export const result = summary('gate')
