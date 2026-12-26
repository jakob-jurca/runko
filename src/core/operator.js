/**
 * operator.js: who runs Runko. The ONLY place these details are filled in.
 *
 * The privacy policy, the terms, Settings on the web and in the phone app, the
 * account deletion page and the store files (mobile/scripts/store-text.mjs) all
 * read them from here. While one is empty, the legal texts show a [placeholder],
 * the contact lines stay hidden, and a store build is refused
 * (mobile/scripts/check-release.mjs).
 *
 * They are published in the app, so nothing here is a secret.
 */
export const OPERATOR = {
  supportEmail: '', // where runners write, e.g. pomoc@…
  legalName: '', // the person or company, as registered
  address: '', // street, post code and town, country
  registrationNumber: '', // matična številka; for a person without one write 'nima'
}

const NAMES = { supportEmail: 'kontaktni e-naslov', legalName: 'ime upravljavca', address: 'naslov', registrationNumber: 'matična številka' }

/** What is still empty, by its Slovenian name. */
export const missingDetails = (o = OPERATOR) => Object.keys(NAMES).filter((k) => !o[k].trim()).map((k) => NAMES[k])

const detail = (o, k) => o[k].trim() || `[${NAMES[k]}, dopolni pred objavo]`

/** "Ime, naslov, matična številka 123" */
export function operatorLine(o = OPERATOR) {
  const number = detail(o, 'registrationNumber')
  return [detail(o, 'legalName'), detail(o, 'address'), number.toLowerCase() === 'nima' ? '' : number.startsWith('[') ? number : `matična številka ${number}`].filter(Boolean).join(', ')
}

export const supportContact = (o = OPERATOR) => detail(o, 'supportEmail')
