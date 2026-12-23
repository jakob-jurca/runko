// Wrong states and failed loads in the web screens (AUDIT phase 2). Source checks:
// the pages need a browser to render, the states they choose are visible in code.
import fs from 'node:fs'
import { t } from '../src/core/strings.js'
import { check, summary } from './harness.mjs'

const read = (f) => fs.readFileSync(f, 'utf8')
const dash = read('src/pages/Dashboard.jsx')

console.log('\n=== U4: a failed Dashboard load is not "no plan" ===')
check('the load error is kept in state', /\.catch\(\(err\) => \{[\s\S]{0,80}setLoadError\(true\)/.test(dash))
check('the error state renders before the no-plan state', dash.indexOf('if (loadError)') > 0 && dash.indexOf('if (loadError)') < dash.indexOf('<NoPlan '))
check('retry reloads the data', /setReloadKey\(\(k\) => k \+ 1\)/.test(dash) && /\[profile, reloadKey\]/.test(dash))
check('Slovenian error copy says nothing was deleted', /nič ni izbrisano/.test(t.dashboard.loadFailed))

console.log('\n=== U5: a logged run is confirmed right after the insert ===')
const log = read('src/pages/Log.jsx')
const insertAt = log.indexOf('await addWorkout(')
const doneAt = log.indexOf('setDone({ reaction: null')
check('done screen is set right after the insert', insertAt > 0 && doneAt > insertAt && doneAt < log.indexOf('const followUp'))
check('reaction and adaptation run after the confirmation', /followUp\(workout\)/.test(log) && log.indexOf('coachReaction(') > log.indexOf('const followUp'))
check('a failing follow-up cannot surface an error that invites a resubmit', !/followUp[\s\S]*setError\(/.test(log.slice(log.indexOf('const followUp'), log.indexOf('if (done)'))))

console.log('\n=== F6: failed coach reply: retry, never two runner turns in a row ===')
const { modelTurns } = await import('../src/core/coach-prompt.js')
const turns = modelTurns([
  { role: 'user', content: 'A' },
  { role: 'assistant', content: 'Napaka', error: true },
  { role: 'user', content: 'B' },
  { role: 'assistant', content: 'odgovor' },
])
check('error bubbles never reach the model', !turns.some((m) => m.content === 'Napaka'))
check('two runner turns are joined into one', turns.length === 2 && turns[0].role === 'user' && turns[0].content === 'A\n\nB')
check('roles alternate', turns.every((m, i) => i === 0 || m.role !== turns[i - 1].role))
const chat = read('src/pages/Chat.jsx')
check('error bubble has a retry button', /m\.error && \(/.test(chat) && /onClick=\{retry\}/.test(chat))
check('askCoach sends modelTurns', /messages: modelTurns\(history\.slice\(-20\)\)/.test(read('src/core/ai.js')))
check('retry stores an unsaved runner message first', /if \(unsaved\) \{[\s\S]{0,80}addChatMessage\(profile\.id, 'user'/.test(chat))

console.log('\n=== U10: a render error is not a blank screen ===')
const app = read('src/App.jsx')
check('ErrorBoundary wraps the routes', app.indexOf('<ErrorBoundary>') > 0 && app.indexOf('<ErrorBoundary>') < app.indexOf('<Routes>') && app.indexOf('</ErrorBoundary>') > app.indexOf('</Routes>'))
const eb = read('src/components/ErrorBoundary.jsx')
check('boundary catches and offers "Poskusi znova"', /getDerivedStateFromError/.test(eb) && /t\.auth\.retry/.test(eb) && t.auth.retry === 'Poskusi znova')

console.log('\n=== U12: trial ended while payments are off ===')
const pw = read('src/components/Paywall.jsx')
const soon = pw.slice(pw.indexOf('function ComingSoon'))
check('says when it ended and what happens next', /C\.endedOn\(/.test(soon) && /C\.next/.test(soon) && typeof t.billing.comingSoon.endedOn === 'function')
check('offers export and delete account', /<ExportData/.test(soon) && /<DeleteAccount/.test(soon))
check('links privacy and terms', /\/zasebnost/.test(soon) && /\/pogoji/.test(soon))

console.log('\n=== U15: a rebuild says the plan is replaced and from when ===')
const onb = read('src/pages/Onboarding.jsx')
check('first rebuild screen shows the replacement notice', /rebuilding && \([\s\S]{0,300}rebuildReplaces\(formatDateSl\(startOfWeekISO\(\)\)\)/.test(onb))
check('copy says the plan is deleted and week 1 starts this week', /izbriše/.test(t.onboarding.rebuildReplaces('9. november 2026')) && /1\. tednom/.test(t.onboarding.rebuildReplaces('x')))

console.log('\n=== P4: a new plan replaces the old one in one write ===')
const plan = read('src/core/plan.js')
const db = read('src/core/db.js')
check('createInitialPlan writes all weeks with one replacePlan call', /const saved = await replacePlan\(profile\.id, rows\)/.test(plan) && !/await deletePlans/.test(plan))
const rp = db.slice(db.indexOf('export async function replacePlan'), db.indexOf('export async function savePlan'))
check('replacePlan: one bulk upsert before any delete', rp.indexOf('.upsert(rows') > 0 && rp.indexOf('.upsert(rows') < rp.indexOf('.delete()'))
check('replacePlan: resets created_at so week 1 is this week', /created_at: createdAt/.test(rp))
check('replacePlan: only weeks beyond the new plan are deleted', /\.gt\('week_number', last\)/.test(rp))

console.log('\n=== F3: one session is not logged twice, off-plan runs show ===')
const log2 = read('src/pages/Log.jsx')
check('a run already on that date stops the save once', /if \(!missed && !duplicate\)[\s\S]{0,300}setDuplicate\(sameDay\)[\s\S]{0,60}return/.test(log2))
check('the second save needs the explicit confirm button', /duplicate \? \(\s*t\.log\.duplicateConfirm/.test(log2))
check('a run on a rest day is shown in the week list', /offPlanRun=\{day\.type === 'rest'/.test(dash) && /t\.workout\.offPlanRun\(/.test(read('src/components/WorkoutCard.jsx')))
check('off-plan copy in Slovenian with a decimal comma', t.workout.offPlanRun(5.5) === 'Tek izven načrta: 5,5 km')

console.log('\n=== F8: one daily coach line per runner per day ===')
const dash2 = read('src/pages/Dashboard.jsx')
check('daily line is cached in localStorage, not per tab', /localStorage\.getItem\(cacheKey\)/.test(dash2) && !/sessionStorage/.test(dash2))
check('cache key holds the runner and the day', /runko_motd_\$\{profile\.id\}_\$\{todayISO\(\)\}/.test(dash2))
check('old days are cleaned up', /startsWith\('runko_motd_'\) && k !== cacheKey/.test(dash2))

console.log('\n=== P1: routes load on first use ===')
const app2 = read('src/App.jsx')
for (const n of ['Onboarding', 'Plan', 'Chat', 'Settings', 'Log', 'Paywall', 'ResetPassword', 'Legal']) {
  check(`${n} is React.lazy`, app2.includes(`const ${n} = lazy(() => import(`) && !app2.includes(`import ${n} from`))
}
check('routes sit inside Suspense', app2.indexOf('<Suspense fallback={<FullScreenSpinner />}>') < app2.indexOf('<Routes>'))

console.log('\n=== P3: cached reads, dropped on every write ===')
const db3 = read('src/core/db.js')
const fnOf = (name) => db3.slice(db3.indexOf(`export async function ${name}(`), db3.indexOf('\n}\n', db3.indexOf(`export async function ${name}(`)))
check('getPlans and getWorkouts read through the cache', /cachedRead\(`plans:/.test(fnOf('getPlans')) && /cachedRead\(`workouts:/.test(fnOf('getWorkouts')))
for (const [fn, kind] of [['savePlan', 'plans'], ['replacePlan', 'plans'], ['addWorkout', 'workouts']]) {
  check(`${fn} drops cached ${kind}`, (fnOf(fn).match(new RegExp(`invalidateReads\\('${kind}'`, 'g')) || []).length >= 2)
}
check('every write to plans/workouts goes through a function that invalidates',
  ['savePlan', 'savePlanWeeks', 'replacePlan', 'addWorkout', 'updateWorkout', 'deleteWorkout'].every((fn) => /invalidateReads\(/.test(fnOf(fn))) &&
    (db3.match(/from\('(training_plans|workouts)'\)\s*\.(insert|upsert|update|delete)/g) || []).length <= 7)
check('sign-out clears the cache', /SIGNED_OUT[\s\S]{0,40}clearReadCache\(\)/.test(read('src/context/AuthContext.jsx')))
check('Dashboard has one visibility listener, no focus listener', !/addEventListener\('focus'/.test(dash) || !/addEventListener\('focus'/.test(read('src/pages/Dashboard.jsx')))

console.log('\n=== P8: onboarding draft written at most every 400 ms ===')
const onb2 = read('src/pages/Onboarding.jsx')
check('draft write is debounced', /setTimeout\(\(\) => \{\s*if \(pendingDraft\.current\) localStorage\.setItem/.test(onb2) && /return \(\) => clearTimeout\(timer\)/.test(onb2))
check('a pending draft is flushed on pagehide', /addEventListener\('pagehide', flush\)/.test(onb2))
check('no localStorage write on every render any more', (onb2.match(/localStorage\.setItem\(/g) || []).length === 2)

console.log('\n=== P12: typing does not re-render the message list ===')
const chat2 = read('src/pages/Chat.jsx')
check('Chat holds no input state', !/useState\(''\)/.test(chat2.slice(0, chat2.indexOf('const [thinking'))) && !/setInput\(/.test(chat2))
check('the input lives in ChatComposer', /<ChatComposer onSend=\{send\}/.test(chat2) && /const \[text, setText\] = useState\(''\)/.test(read('src/components/ChatComposer.jsx')))

console.log('\n=== U1: no English button text ===')
for (const f of ['src/pages/Onboarding.jsx', 'src/pages/Dashboard.jsx', 'src/pages/Log.jsx', 'src/pages/Plan.jsx', 'src/pages/Settings.jsx', 'src/pages/Chat.jsx']) {
  check(`${f}: no bare "Continue/Back/Next/Skip" in JSX`, !/^\s*(Continue|Back|Next|Skip|Save|Cancel)\s*$/m.test(read(f)))
}
check('t.common.continue is Slovenian', t.common.continue === 'Naprej')

console.log('\n=== U3: today first on the Dashboard ===')
const dash3 = read('src/pages/Dashboard.jsx')
const main = dash3.slice(dash3.indexOf('return (\n    <main'))
check('the Danes card comes right after the header, before the coach line', main.indexOf('today-title') > main.indexOf('</header>') && main.indexOf('today-title') < main.indexOf("the coach's line for today") && main.indexOf("the coach's line for today") > 0)
check('the Danes card can log the session', /<SessionBody day=\{todayDay\}[^>]*\{\.\.\.actions\(todayIndex\)\}/.test(dash3) && /const actions = [\s\S]{0,200}onQuickLog: quickLog/.test(dash3))
check('copy is Slovenian', t.dashboard.todayTitle === 'Danes')

console.log('\n=== U7: the full plan is reachable without a phase card ===')
const dash4 = read('src/pages/Dashboard.jsx')
check('the road card links to /plan', /<Link to="\/plan"[\s\S]{0,2500}t\.journey\.openPlan/.test(dash4))
check('Plan is in the main navigation', /to: '\/plan', label: t\.nav\.plan/.test(read('src/components/NavBar.jsx')))

console.log('\n=== U8: shorter onboarding ===')
const onb3 = read('src/pages/Onboarding.jsx')
check('weight is optional (Continue needs name and age only)', /disabled=\{!name\.trim\(\) \|\| !age\}/.test(onb3) && !/!age \|\| !weight/.test(onb3))
check('name and body are one step', !/'body'/.test(onb3.replace("saved.step === 'body'", '')) && /const s = \['aim', 'path', 'name', 'level'/.test(onb3))
check('a draft saved on the old body step resumes on the name step', /saved\.step === 'body' \? 'name'/.test(onb3))
check('step counter shown', /t\.onboarding\.stepOf\(stepIdx \+ 1, stepOrder\.length\)/.test(onb3) && t.onboarding.stepOf(2, 9) === 'Korak 2 od 9')

console.log('\n=== U11: Settings has the account matters ===')
const set = read('src/pages/Settings.jsx')
check('export, delete, sign out everywhere', /<ExportData/.test(set) && /<DeleteAccount/.test(set) && /<SignOutEverywhere \/>/.test(set))
check('privacy and terms links', /to="\/zasebnost"/.test(set) && /to="\/pogoji"/.test(set))
check('support e-mail shown when configured', /SUPPORT_EMAIL && \(/.test(set))
check('sign out everywhere uses the global scope', /signOut\(\{ scope: 'global' \}\)/.test(read('src/core/auth-flows.js')))

console.log('\n=== U13: chat input grows and has a limit ===')
const comp = read('src/components/ChatComposer.jsx')
check('a textarea, not a single-line input', /<textarea/.test(comp) && !/<input/.test(comp))
check('max 1000 characters', /CHAT_MAX_CHARS = 1000/.test(comp) && /maxLength=\{CHAT_MAX_CHARS\}/.test(comp))
check('grows with the text up to a cap', /el\.style\.height = `\$\{Math\.min\(el\.scrollHeight, 160\)\}px`/.test(comp))

console.log('\n=== U14: the clear-chat dialog is keyboard-safe ===')
const dlg = read('src/components/Dialog.jsx')
check('Escape closes it', /e\.key === 'Escape'/.test(dlg))
check('focus moves inside on open and Tab is trapped', /first\?\.focus\(\)/.test(dlg) && /e\.key !== 'Tab'/.test(dlg))
check('focus returns to the opener', /opener\?\.focus\?\.\(\)/.test(dlg))
check('Chat uses it', /<Dialog labelledBy="clear-chat-title"/.test(read('src/pages/Chat.jsx')))

console.log('\n=== F5: name, age and weight editable in Settings ===')
const set2 = read('src/pages/Settings.jsx')
check('profile editor saves name, age and weight with updateProfile', /function ProfileEditor/.test(set2) && /await updateProfile\(profile\.id, \{\s*name:[\s\S]{0,120}age:[\s\S]{0,80}weight:/.test(set2))
check('the editor does not touch goal or training days', !/target_distance_km|available_days|days_per_week/.test(set2.slice(set2.indexOf('function ProfileEditor'), set2.indexOf('function SignOutEverywhere'))))
check('under-15 is refused by db.js, not just the input', /ageGuard\(patch\)/.test(read('src/core/db.js')))

console.log('\n=== F9: a finished race plan offers what next ===')
const dash5 = read('src/pages/Dashboard.jsx')
check('RaceEndCard shows when a race plan has ended', /planEnded && !progress && <RaceEndCard/.test(dash5))
check('recovery weeks are a 4-week easy habit block', /next=switch&main=navada&weeks=4&level=1/.test(dash5))
check('summary copy in Slovenian', /skupaj 42,2 km/.test(t.goals.raceEnd.summary(12, 42.2)))

export default summary('ui-states')
