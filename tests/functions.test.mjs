// Runs the Edge Function handler tests (tests/deno/) under Deno when it is
// installed; listed as SKIPPED otherwise, like rls-live. AUDIT P6.
import { spawnSync } from 'node:child_process'

const args = ['test', '--no-check', '--node-modules-dir=none', '--allow-env', '--allow-net', '--no-lock', '--import-map=tests/deno/import_map.json', 'tests/deno/']
const probe = spawnSync('deno', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' })
let result
if (probe.status !== 0) {
  console.log('\nEdge Function handlers (Deno)\n  SKIPPED: deno is not installed')
  result = { name: 'functions', passes: 0, failures: [], skipped: 'deno is not installed' }
} else {
  const run = spawnSync('deno', args, { encoding: 'utf8', shell: process.platform === 'win32' })
  // eslint-disable-next-line no-control-regex -- ANSI colour codes
  const out = `${run.stdout}${run.stderr}`.replace(/\x1b\[[0-9;]*m/g, '')
  console.log('\nEdge Function handlers (Deno)')
  const lines = out.split('\n').filter((l) => / \.\.\. (ok|FAILED)/.test(l))
  for (const l of lines) console.log(`  ${l.includes('... ok') ? 'ok  ' : 'FAIL'} ${l.split(' ... ')[0]}`)
  const failures = lines.filter((l) => l.includes('FAILED')).map((l) => l.split(' ... ')[0])
  if (run.status !== 0 && !failures.length) failures.push(`deno test exited ${run.status}`)
  result = { name: 'functions', passes: lines.length - failures.length, failures }
}
export default result
