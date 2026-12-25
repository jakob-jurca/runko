import { readFileSync } from 'node:fs'
import { check, summary } from '../../tests/harness.mjs'
import { deleteAccountHere } from '../lib/leave.js'

const run = async (answer) => {
  const steps = []
  const out = await deleteAccountHere({
    password: 'geslo',
    deleteOnServer: async (p) => { steps.push(`server:${p}`); if (answer) throw answer },
    clearPhone: async () => { steps.push('phone') },
  })
  return { out, steps }
}
const good = await run(null)
check('the server deletes first, then the phone is cleared', good.out.ok && good.steps.join() === 'server:geslo,phone')
const wrong = await run(Object.assign(new Error('Geslo ni pravilno.'), { code: 'wrong_password' }))
check('a wrong password clears nothing', !wrong.out.ok && wrong.steps.join() === 'server:geslo' && wrong.out.message === 'Geslo ni pravilno.')
const paid = await run(Object.assign(new Error('x'), { code: 'subscription_active' }))
check('the reason for a refusal is passed on', paid.out.code === 'subscription_active' && !paid.steps.includes('phone'))
const offline = await run(new TypeError('Network request failed'))
check('no connection: the account is not called deleted', !offline.out.ok && !offline.steps.includes('phone'))

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
check('deletion can be reached from Settings', /<DeleteAccount/.test(read('app/(tabs)/settings.jsx')))
check('deletion, export and sign-out are there when access has ended', /<DeleteAccount/.test(read('app/gate.jsx')) && /<ExportData/.test(read('app/gate.jsx')) && /signOut/.test(read('app/gate.jsx')))
const signOut = read('context/AuthContext.jsx').split('const signOut = ')[1].split('}, [])')[0]
check('signing out clears reminders, notes and the session', /cancelReminders/.test(signOut) && /forgetNotes/.test(signOut) && /dropStoredSession/.test(signOut))

export const result = summary('delete-account')
