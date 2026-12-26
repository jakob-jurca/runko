// The AI provider the server chose: what the runner is told, agrees to, and what a call may cost.
import fs from 'node:fs'
import { check, summary } from './harness.mjs'
import { aiProvider, setAiProvider, onAiProviderChange, PROVIDERS } from '../src/core/ai-provider.js'
import { MODELS, chosenProvider, claudeFailure, dailyBudgetMicros, fromClaude, toClaude, usageMicros, worstCaseMicros } from '../supabase/functions/ai-proxy/providers.js'
import { inputCharCap, cappedMaxTokens, providerLimit } from '../supabase/functions/ai-proxy/limits.js'
import { hasAcceptedLegal, legalAcceptance } from '../src/core/legal.js'
import { OPERATOR, missingDetails, operatorLine, supportContact } from '../src/core/operator.js'
import { t } from '../src/core/strings.js'

console.log('\n=== which provider ===')
check('Groq is the default', chosenProvider(undefined) === 'groq' && chosenProvider('') === 'groq')
check('one secret switches', chosenProvider(' Anthropic ') === 'anthropic')
check('an unknown name is not guessed', chosenProvider('openai') === null && chosenProvider('toString') === null)
check('app and server know the same providers and models', Object.keys(PROVIDERS).every((id) => PROVIDERS[id].models.every((m) => MODELS[id].includes(m))) && Object.keys(MODELS).join() === Object.keys(PROVIDERS).join())

console.log('\n=== money ===')
check('the cap is $1 a day unless set', dailyBudgetMicros('') === 1e6 && dailyBudgetMicros('0,5') === 5e5 && dailyBudgetMicros('0') === 0)
check('an unreadable cap is the default, never none', [undefined, 'veliko', '-3', 'Infinity'].every((x) => dailyBudgetMicros(x) === 1e6))
check('price of a call: 1000 in, 200 out', usageMicros({ input_tokens: 1000, output_tokens: 200 }) === 200)
for (const kind of ['chat', 'plan', 'review']) check(`${kind}: no prompt reaches the dearer long-prompt price`, inputCharCap(kind) < 100_000)
check('set aside is more than a real call costs', worstCaseMicros(20_000, 1024) > usageMicros({ input_tokens: 9_000, output_tokens: 1024 }))
check('the length caps still apply', cappedMaxTokens(99_999, 'chat') <= 4096)

console.log('\n=== translation ===')
const m = (role, content) => ({ role, content })
const r = toClaude({ messages: [m('system', 'A'), m('assistant', 'old'), m('user', 'x'), m('assistant', ''), m('system', 'B'), m('user', 'y')], maxTokens: 9, json: true })
check('system texts go on top, the first turn is the runner', r.system.startsWith('A\n\nB\n\n') && r.messages.map((x) => x.content).join() === 'x,y')
check('nothing to answer is refused', toClaude({ messages: [m('user', 'x'), m('assistant', 'y')], maxTokens: 9 }) === null)
const said = (text, stop_reason = 'end_turn') => ({ content: [{ type: 'text', text }], stop_reason })
const content = (a) => a.body.choices[0].message.content
check('JSON is taken out of a code fence', content(fromClaude(said('```json\n{"a":1}\n```'), { json: true, kind: 'plan' })) === '{"a":1}')
check('broken JSON asks the app to try again', fromClaude(said('{"a":'), { json: true, kind: 'plan' }).body.error.code === 'json_validate_failed')
check('a refusal in the chat is a polite Slovenian answer', /zdravnika/.test(content(fromClaude(said('', 'refusal'), { kind: 'chat' }))))
check('a refusal elsewhere is an error', fromClaude(said('', 'refusal'), { json: true, kind: 'plan' }).status === 422)
check('no credit reads as a used-up day', claudeFailure(400, 'Your credit balance is too low', null, providerLimit).body.error.code === 'provider_daily')
check('a wrong key says nothing about keys', !/key|401/i.test(JSON.stringify(claudeFailure(401, 'invalid x-api-key', null, providerLimit).body)))

console.log('\n=== what the runner is told and agreed to ===')
const texts = () => [t.onboarding.safetyConsent, t.settings.health.consent, t.legal.gateBody, t.legal.aiNotice, t.legal.injuryNotice, JSON.stringify(t.legal.privacyDoc), t.mobile.ai.intro, t.mobile.ai.settingsOn]
check('every text names Groq', texts().every((x) => /Groq/.test(x) && !/Anthropic/.test(x)))
const onGroq = { user_metadata: legalAcceptance() }
check('the version already accepted for Groq still counts', onGroq.user_metadata.legal_version === '2026-12-25' && hasAcceptedLegal(onGroq))
let told = 0
const off = onAiProviderChange(() => told++)
setAiProvider('groq')
check('Groq confirmed by the server: nothing to accept again', hasAcceptedLegal(onGroq))
setAiProvider('openai')
check('an unknown answer changes nothing', aiProvider() === 'groq')
setAiProvider('anthropic')
off()
check('screens are told about a change', told === 2)
check('every text names Anthropic, none names Groq', texts().every((x) => /Anthropic/.test(x) && !/Groq/.test(x)))
check('a runner who accepted Groq is asked again', !hasAcceptedLegal(onGroq) && hasAcceptedLegal({ user_metadata: legalAcceptance() }))
setAiProvider('groq')

console.log('\n=== one place for the operator ===')
const full = { supportEmail: 'pomoc@example.com', legalName: 'Tek d.o.o.', address: 'Ulica 1, 1000 Ljubljana', registrationNumber: '123' }
check('filled in, nothing is missing and no bracket is left', missingDetails(full).length === 0 && operatorLine(full) === 'Tek d.o.o., Ulica 1, 1000 Ljubljana, matična številka 123' && supportContact(full) === full.supportEmail)
check('a person without a number', operatorLine({ ...full, registrationNumber: 'nima' }) === 'Tek d.o.o., Ulica 1, 1000 Ljubljana')
check('an empty detail shows as a placeholder in the legal texts', missingDetails().length === 0 || /\[[^\]]+\]/.test(JSON.stringify([t.legal.privacyDoc, t.legal.termsDoc])))
const reads = (f) => /operator/.test(fs.readFileSync(f, 'utf8'))
check('web and phone read the same file', ['src/pages/Settings.jsx', 'src/pages/DeleteInfo.jsx', 'src/core/strings.js', 'mobile/lib/config.js'].every(reads) && 'legalName' in OPERATOR)

export default summary('ai-provider')
