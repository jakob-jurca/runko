/** What the stores and the phone read from the configuration. */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { check, summary } from '../../tests/harness.mjs'
import { mentionsPayment } from '../lib/neutral.js'
import { fillStoreText } from '../scripts/store-text.mjs'
import { releaseProblems } from '../scripts/check-release.mjs'

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { expo } = JSON.parse(readFileSync(path.join(mobile, 'app.json'), 'utf8'))
const plugin = (name) => expo.plugins.find((p) => p[0] === name)?.[1]
const png = (file) => {
  const b = readFileSync(path.join(mobile, file))
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 6 || b[25] === 4 }
}

check('version is 1.0.0', expo.version === '1.0.0' && JSON.parse(readFileSync(path.join(mobile, 'package.json'), 'utf8')).version === '1.0.0')
check('one app name on both platforms', expo.ios.bundleIdentifier === 'si.runko.app' && expo.android.package === 'si.runko.app')
const icon = png(expo.icon)
check('the App Store icon is 1024 px without transparency', icon.w === 1024 && icon.h === 1024 && !icon.alpha)
check('Android and splash pictures exist', [expo.android.adaptiveIcon.foregroundImage, expo.android.adaptiveIcon.monochromeImage, plugin('expo-splash-screen').image, plugin('expo-notifications').icon].every((f) => existsSync(path.join(mobile, f))))
check('reminders are local: no push entitlement', plugin('expo-notifications').enableRemoteNotifications === false)
check('no Face ID question', plugin('expo-secure-store').faceIDPermission === false)
check('Android asks for no extra permission', expo.android.permissions.length === 0 && expo.android.blockedPermissions.includes('android.permission.CAMERA'))
check('the session is not copied into a phone backup', expo.android.allowBackup === false)
check('no purpose string for data the app does not touch', !Object.keys(expo.ios.infoPlist).some((k) => /UsageDescription$/.test(k)))

const pm = expo.ios.privacyManifests
const types = pm.NSPrivacyCollectedDataTypes.map((d) => d.NSPrivacyCollectedDataType.replace('NSPrivacyCollectedDataType', ''))
check('privacy manifest names what is collected', ['Name', 'EmailAddress', 'UserID', 'Health', 'Fitness', 'OtherUserContent', 'ProductInteraction'].every((x) => types.includes(x)) && types.length === 7)
check('nothing is used for tracking', pm.NSPrivacyTracking === false && pm.NSPrivacyCollectedDataTypes.every((d) => !d.NSPrivacyCollectedDataTypeTracking))

const good = { operator: { supportEmail: 'pomoc@example.com', legalName: 'Tek', address: 'Ulica 1', registrationNumber: 'nima' }, legalText: 'Upravljavec je podjetje.', version: '1.0.0', env: { EXPO_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k' } }
check('a complete setup may be built', releaseProblems(good).length === 0)
check('no support address: no store build', releaseProblems({ ...good, operator: { ...good.operator, supportEmail: '' } }).length === 1)
check('a support address that is no address: no store build', releaseProblems({ ...good, operator: { ...good.operator, supportEmail: 'pomoc' } }).length === 1)
for (const [f, was] of [['app-store/review-notes.md', /Groq/], ['app-store/privacy-labels.md', /Groq/], ['google-play/data-safety.md', /Groq/], ['google-play/declarations.md', /missing\]/]]) {
  const raw = readFileSync(path.join(mobile, 'store', f), 'utf8')
  const done = fillStoreText(raw, { operator: good.operator, provider: 'anthropic' })
  check(`${f}: details come from one place, the AI company from the server`, !was.test(raw) && !/\{\{|\[missing|Groq/.test(done))
}
check('unfinished legal texts: no store build', releaseProblems({ ...good, legalText: 'Upravljavec je [ime].' }).length === 1)
check('legal texts marked as a draft: no store build', releaseProblems({ ...good, draft: true }).length === 1)
check('a local backend: no store build', releaseProblems({ ...good, env: { ...good.env, EXPO_PUBLIC_SUPABASE_URL: 'http://localhost:54399' } }).length === 1)
const eas = JSON.parse(readFileSync(path.join(mobile, 'eas.json'), 'utf8'))
check('the store build is a bundle with a rising build number', eas.build.production.android.buildType === 'app-bundle' && eas.build.production.autoIncrement === true)

// Listing texts: the stores' limits, and nothing the app does not sell or do.
const text = (f) => readFileSync(path.join(mobile, 'store', f), 'utf8').trim()
const LIMITS = {
  'app-store/sl/name.txt': 30, 'app-store/sl/subtitle.txt': 30, 'app-store/sl/promotional-text.txt': 170, 'app-store/sl/description.txt': 4000,
  'google-play/sl/title.txt': 30, 'google-play/sl/short-description.txt': 80, 'google-play/sl/full-description.txt': 4000,
}
for (const [file, max] of Object.entries(LIMITS)) {
  check(`${file} fits (${[...text(file)].length}/${max})`, text(file).length > 0 && [...text(file)].length <= max)
  check(`${file} names no price or package`, !mentionsPayment(text(file)))
}
check('App Store keywords fit in 100 bytes', Buffer.byteLength(text('app-store/sl/keywords.txt')) <= 100)
const feature = png('store/google-play/feature-graphic.png')
check('feature graphic is 1024 x 500 without transparency', feature.w === 1024 && feature.h === 500 && !feature.alpha)
const playIcon = png('store/google-play/icon-512.png')
check('Play icon is 512 x 512', playIcon.w === 512 && playIcon.h === 512)

export const result = summary('release')
