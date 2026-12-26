/**
 * What must be true before a build goes to a store: `npm run check:release`.
 * On EAS it runs before every build (package.json, eas-build-pre-install) and
 * stops only the production profile.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { OPERATOR, missingDetails } from '../../src/core/operator.js'
import { t } from '../../src/core/strings.js'

export function releaseProblems({ operator, legalText, draft, version, env }) {
  const out = []
  const missing = missingDetails(operator)
  if (missing.length) out.push(`src/core/operator.js: still empty: ${missing.join(', ')}.`)
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(operator.supportEmail)) out.push('src/core/operator.js: supportEmail is not an e-mail address.')
  if (/\[[^\]]+\]/.test(legalText)) out.push('src/core/strings.js: the privacy policy or terms still have [placeholders].')
  if (draft) out.push('src/core/strings.js: the legal texts are still marked as a draft (draftBadge, draftNote).')
  if (!/^\d+\.\d+\.\d+$/.test(version) || version.startsWith('0.')) out.push(`app.json: version ${version} is not a release version.`)
  if (!/^https:\/\//.test(env.EXPO_PUBLIC_SUPABASE_URL || '') || /localhost|127\.0\.0\.1/.test(env.EXPO_PUBLIC_SUPABASE_URL || '')) out.push('EXPO_PUBLIC_SUPABASE_URL is not set to the production project.')
  if (!env.EXPO_PUBLIC_SUPABASE_ANON_KEY) out.push('EXPO_PUBLIC_SUPABASE_ANON_KEY is not set.')
  return out
}

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** On a computer the two values come from mobile/.env; on EAS from its environment. */
function readEnv() {
  try {
    const lines = readFileSync(path.join(mobile, '.env'), 'utf8').split(/\r?\n/).map((l) => /^(\w+)=(.*)$/.exec(l)).filter(Boolean)
    return { ...Object.fromEntries(lines.map((m) => [m[1], m[2].trim()])), ...process.env }
  } catch {
    return process.env
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const onEas = process.argv.includes('--eas')
  if (onEas && process.env.EAS_BUILD_PROFILE !== 'production') process.exit(0)
  const { version } = JSON.parse(readFileSync(path.join(mobile, 'app.json'), 'utf8')).expo
  const problems = releaseProblems({ operator: OPERATOR, version, env: readEnv(), legalText: JSON.stringify([t.legal.privacyDoc, t.legal.termsDoc]), draft: Boolean(t.legal.draftBadge || t.legal.draftNote) })
  for (const p of problems) console.error(`NOT READY  ${p}`)
  if (problems.length) process.exit(1)
  console.log('Ready for a store build.')
}
