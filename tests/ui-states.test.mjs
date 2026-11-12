// Wrong states and failed loads in the web screens (AUDIT phase 2). Source checks:
// the pages need a browser to render, the states they choose are visible in code.
import fs from 'node:fs'
import { t } from '../src/core/strings.js'
import { check, summary } from './harness.mjs'

const read = (f) => fs.readFileSync(f, 'utf8')
const dash = read('src/pages/Dashboard.jsx')

console.log('\n=== U4: a failed Dashboard load is not "no plan" ===')
check('the load error is kept in state', /\.catch\(\(err\) => \{[\s\S]{0,80}setLoadError\(true\)/.test(dash))
check('the error state renders before the no-plan state', dash.indexOf('if (loadError)') > 0 && dash.indexOf('if (loadError)') < dash.indexOf('<main className="mx-auto max-w-2xl'))
check('retry reloads the data', /setReloadKey\(\(k\) => k \+ 1\)/.test(dash) && /\[profile, reloadKey\]/.test(dash))
check('Slovenian error copy says nothing was deleted', /nič ni izbrisano/.test(t.dashboard.loadFailed))

export default summary('ui-states')
