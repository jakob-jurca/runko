/** The last copy a screen can open with. notes.js needs a phone, so a small one stands in. */
import { readFileSync } from 'node:fs'
import { check, summary } from '../../tests/harness.mjs'

const source = readFileSync(new URL('../lib/offline.js', import.meta.url), 'utf8')
const store = new Map()
globalThis.__note = { get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v) }
const fast = source.replace("import { note } from './notes'", 'const note = globalThis.__note').replace('PATIENCE_MS = 1200', 'PATIENCE_MS = 20')
check('the module was adapted for the test', !fast.includes('import ') && fast.includes('PATIENCE_MS = 20'))
const { isOffline, recall, remember, withCopy } = await import(`data:text/javascript;base64,${Buffer.from(fast).toString('base64')}`)

check('no network is offline', isOffline(new TypeError('Network request failed')) && isOffline(new Error('request timed out')) && isOffline({ name: 'AuthRetryableFetchError', status: 0 }))
check('a refusal is not offline', !isOffline(Object.assign(new Error('x'), { status: 403 })) && !isOffline(Object.assign(new Error('x'), { code: 'PGRST116' })) && !isOffline(null))

remember('a', 'plan', [1])
check('a copy is read back', recall('a', 'plan')[0] === 1)
check('another runner never sees it', recall('b', 'plan') === null)
check('after two weeks it is gone', recall('a', 'plan', Date.now() + 15 * 864e5) === null)

const shown = []
const show = (v, stale) => shown.push([v, stale])
await withCopy('a', 'runs', async () => 'new', show)
check('fresh data is shown once and kept', JSON.stringify(shown) === '[["new",false]]' && recall('a', 'runs') === 'new')
shown.length = 0
await withCopy('a', 'runs', async () => { throw new TypeError('Failed to fetch') }, show)
check('offline: the copy, marked as old', JSON.stringify(shown) === '[["new",true]]')
shown.length = 0
await withCopy('a', 'runs', () => new Promise((r) => setTimeout(() => r('newer'), 80)), show)
check('slow: the copy first, then the answer', JSON.stringify(shown) === '[["new",false],["newer",false]]')
shown.length = 0
let failed = null
await withCopy('a', 'runs', async () => { throw Object.assign(new Error('no'), { status: 500 }) }, show).catch((e) => { failed = e })
check('a server error is not hidden behind a copy', failed?.status === 500 && shown.length === 0)

export const result = summary('offline')
