/**
 * coach-words.js — what code makes sure of in a Slovenian coach reply, so it
 * does not depend on the model: no gendered form for a runner whose sex we do
 * not know, and no emoji.
 *
 * The sex in the health profile is NOT used: that is health data, and it never
 * goes to the AI provider (AUDIT S3). What counts is how the runner writes
 * about themselves ("zamudila sem"). A name says nothing.
 *
 * Pure: no network, no React.
 */

// [masculine participle, feminine participle, "you" in the present]
const VERBS = [
  ['tekel', 'tekla', 'tečeš'], ['pretekel', 'pretekla', 'pretečeš'], ['odtekel', 'odtekla', 'odtečeš'], ['pritekel', 'pritekla', 'pritečeš'], ['stekel', 'stekla', 'stečeš'],
  ['bil', 'bila', 'si'], ['imel', 'imela', 'imaš'], ['prišel', 'prišla', 'prideš'], ['prešel', 'prešla', 'preideš'], ['šel', 'šla', 'greš'],
  ['dosegel', 'dosegla', 'dosežeš'], ['zmogel', 'zmogla', 'zmoreš'], ['mogel', 'mogla', 'moreš'], ['moral', 'morala', 'moraš'],
  ['počutil', 'počutila', 'počutiš'], ['občutil', 'občutila', 'občutiš'], ['čutil', 'čutila', 'čutiš'], ['opazil', 'opazila', 'opaziš'],
  ['napredoval', 'napredovala', 'napreduješ'], ['nadaljeval', 'nadaljevala', 'nadaljuješ'], ['izboljšal', 'izboljšala', 'izboljšaš'],
  ['podaljšal', 'podaljšala', 'podaljšaš'], ['povečal', 'povečala', 'povečaš'], ['ohranil', 'ohranila', 'ohraniš'], ['ohranjal', 'ohranjala', 'ohranjaš'],
  ['začel', 'začela', 'začneš'], ['končal', 'končala', 'končaš'], ['opravil', 'opravila', 'opraviš'], ['naredil', 'naredila', 'narediš'],
  ['pripravil', 'pripravila', 'pripraviš'], ['potreboval', 'potrebovala', 'potrebuješ'], ['porabil', 'porabila', 'porabiš'],
  ['hodil', 'hodila', 'hodiš'], ['treniral', 'trenirala', 'treniraš'], ['počival', 'počivala', 'počivaš'], ['vadil', 'vadila', 'vadiš'],
  ['dobil', 'dobila', 'dobiš'], ['gradil', 'gradila', 'gradiš'], ['zgradil', 'zgradila', 'zgradiš'], ['razvil', 'razvila', 'razviješ'],
  ['vedel', 'vedela', 'veš'], ['videl', 'videla', 'vidiš'], ['znal', 'znala', 'znaš'], ['govoril', 'govorila', 'govoriš'],
  ['zdržal', 'zdržala', 'zdržiš'], ['vzdržal', 'vzdržala', 'vzdržiš'], ['držal', 'držala', 'držiš'], ['spal', 'spala', 'spiš'],
  ['okreval', 'okrevala', 'okrevaš'], ['spočil', 'spočila', 'spočiješ'], ['prilagodil', 'prilagodila', 'prilagodiš'], ['vrnil', 'vrnila', 'vrneš'],
  ['utrdil', 'utrdila', 'utrdiš'], ['okrepil', 'okrepila', 'okrepiš'], ['naučil', 'naučila', 'naučiš'], ['navadil', 'navadila', 'navadiš'],
  ['vpeljal', 'vpeljala', 'vpelješ'], ['uvedel', 'uvedla', 'uvedeš'], ['dodal', 'dodala', 'dodaš'], ['preizkusil', 'preizkusila', 'preizkusiš'],
  ['obdržal', 'obdržala', 'obdržiš'], ['pospešil', 'pospešila', 'pospešiš'], ['dvignil', 'dvignila', 'dvigneš'], ['uporabil', 'uporabila', 'uporabiš'],
  ['zaključil', 'zaključila', 'zaključiš'], ['spoznal', 'spoznala', 'spoznaš'], ['ostal', 'ostala', 'ostaneš'], ['premagal', 'premagala', 'premagaš'],
]

const L = '[\\p{L}]'
const word = (inner) => new RegExp(`(?<!${L})(?:${inner})(?!${L})`, 'giu')
const present = new Map(VERBS.flatMap(([m, f, p]) => [[m, p], [f, p]]))
const participles = [...present.keys()].sort((a, b) => b.length - a.length).join('|')
/** "boš lahko tekla", "boš najprej podaljšal/a", "boš počutil(a)". */
const FUTURE = new RegExp(`(?<!${L})boš((?:\\s+${L}+){0,4}?)\\s+(${participles})(?:/-?a|\\(-?a\\))?(?!${L})`, 'giu')

/** "si opravil 1 tek", "Izvedel si tek" -> "imaš za sabo 1 tek": both take the same case. */
const DONE = '(?:opravil|izvedel|izvedl|pretekel|pretekl|odtekel|odtekl|naredil|končal|imel)a?(?:/-?a|\\(-?a\\))?'
const PAST = new RegExp(`(?<!${L})(?:si ${DONE}|(${DONE}) si)(?= (?:${L}|\\d))`, 'giu')

const OWN = '(?:sem|nisem|bom|bi|se|si|že|včeraj|danes|zadnjič|v|nedeljo)'
const FEMALE = 'rada|bila|utrujena|zadihana|prehlajena|bolna|poškodovana|noseča|sama|vesela|zamudila|izpustila|začela|naredila|dobila|mislila|spala|jedla|zbolela|morala|želela|hotela|' + VERBS.map((v) => v[1]).join('|')
const MALE = 'rad|bil|utrujen|zadihan|prehlajen|bolan|poškodovan|sam|vesel|zamudil|izpustil|začel|naredil|dobil|mislil|spal|jedel|zbolel|moral|želel|hotel|' + VERBS.map((v) => v[0]).join('|')
const says = (forms) => new RegExp(
  `(?<!${L})(?:sem|nisem|bom|bi)(?:\\s+${L}+){0,4}?\\s+(?:${forms})(?!${L})|(?<!${L})(?:${forms})(?:\\s+${OWN}){0,2}?\\s+(?:sem|bom|bi)(?!${L})`, 'iu')
const SHE = says(FEMALE)
const HE = says(MALE)

/**
 * How the runner writes about themselves, or null when nothing (or both) shows.
 * @param {string[]} texts - the runner's own words only
 * @returns {'female'|'male'|null}
 */
export function runnerGender(texts = []) {
  const own = texts.filter((x) => typeof x === 'string')
  const she = own.some((x) => SHE.test(x))
  const he = own.some((x) => HE.test(x))
  return she === he ? null : she ? 'female' : 'male'
}

const JOINED = new RegExp(`(?<!${L})(${participles})(?!${L})`, 'giu')
/** Endings of a participle; the words below only look like one. */
const LOOKS = /^(?!(?:del|dela|cel|cela|pol|spol|interval|intervala|cilja|hitela|tla|šola|šala|skala|hvala|pravila|števila|navodila|merila|načela|vrela|zrela|topla|kisla|okrogla|mila|bela|mala|lahkotna)$)\p{L}{2,}[aeiou]la?$|^(?:tekla|šla|prišla|rekla|mogla|zmogla|dosegla|\p{L}+tekla)$/iu
/** Somebody else's verb: "vadba ti bo dala", "je začela". */
const OTHERS = new RegExp(`(?<!${L})(?:bo|bodo|bomo|je|so|smo|sem|bi)(?:\\s+${L}+){0,3}?\\s+${L}+[aeiou]la?(?!${L})`, 'giu')

/** "boš na tekmi svež in poln energije" */
const ADJECTIVE = word(`(?:si|boš|ostaneš|postaneš)(?:\\s+${L}+){0,4}?\\s+(?:utrujen|pripravljen|zadihan|spočit|sproščen|prehlajen|bolan|boln|svež|poln|močan|močn|močnejš|hitrejš|samozavest(?:en|n)|vzdržljiv|sam)a?`)

/** Does the text show the runner's sex ("boš utrdil", "si začela")? */
export const showsGender = (text) =>
  String(text ?? '').split(/(?<=[.!?])\s+/).some((s) =>
    s.search(ADJECTIVE) >= 0 || (s.search(word('boš|si')) >= 0 && s.replace(OTHERS, ' ').split(/[^\p{L}]+/u).some((w) => LOOKS.test(w))))

/** One sentence, all or nothing: half of "boš podaljšal in vpeljal" is worse than none. */
function futureToPresent(sentence) {
  const once = sentence.replace(FUTURE, (all, between, verb) => {
    const out = `${between.trim()} ${present.get(verb.toLowerCase())}`.trim()
    return all[0] === 'B' ? out[0].toUpperCase() + out.slice(1) : out
  })
  if (once === sentence) return sentence
  const others = once.match(OTHERS) ?? []
  const out = once.replace(OTHERS, '\uE000').replace(JOINED, (v) => present.get(v.toLowerCase()))
  if (out.split(/[^\p{L}]+/u).some((w) => LOOKS.test(w))) return sentence
  return out.replace(/\uE000/g, () => others.shift())
}

/** "Od 20. tedna boš lahko tekla" -> "Od 20. tedna lahko tečeš". */
export const neutralForms = (text) =>
  String(text ?? '')
    .split(/(?<=[.!?]\s)/)
    .map(futureToPresent)
    .join('')
    .replace(PAST, (all, first) => (first ? (/^\p{Lu}/u.test(all) ? 'Za sabo imaš' : 'za sabo imaš') : /^S/.test(all) ? 'Imaš za sabo' : 'imaš za sabo'))
    .replace(word('si utrujen(?:a|/-?a|\\(-?a\\))?'), 'čutiš utrujenost')
    .replace(word('bi rad(?:a|/-?a|\\(-?a\\))?'), 'želiš')

/** Pictographs, with their joiners and skin tones; digits, © and arrows stay. */
export const withoutEmoji = (text) =>
  String(text ?? '')
    .replace(/\p{Emoji_Presentation}|\p{Emoji_Modifier}|[\u{1F000}-\u{1FAFF}\u2600-\u27BF]|\uFE0F|\u200D|\u20E3/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([.,!?;:])/g, '$1')
    .replace(/[ \t]+$/gm, '')
