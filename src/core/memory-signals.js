/**
 * memory-signals.js — does a chat message likely hold a durable fact? (AUDIT U6, F7)
 *
 * Memory extraction used to be a second AI call after EVERY chat message,
 * and most returned nothing. It now runs only when the runner's message
 * contains words that durable facts are made of: an injury or a health
 * issue, a schedule, a goal or race, a preference, life circumstances, or
 * a statement about themselves ("vedno", "ne morem"). A plain
 * question ("kaj naj jem pred tekom?") does not trigger it.
 *
 * Pure, no I/O. Accent- and case-insensitive (situations.js normalize).
 * To extract after every message again: make shouldExtractMemories return
 * true (DECISIONS.md Q7).
 */
import { normalize } from './situations.js'

/** Word stems, normalised (no diacritics, lower case). Slovenian and English. */
const FACT_STEMS = [
  // injury and health
  'poskod', 'boli', 'bolec', 'bolan', 'bolez', 'koleno', 'kolen', 'gleznj', 'gleženj', 'ahil', 'stopal', 'hrbet', 'kolk',
  'tetiv', 'mecic', 'zdravnik', 'fizio', 'operac', 'astm', 'nosec', 'porod', 'injur', 'pain', 'hurt', 'knee', 'ankle',
  'achilles', 'shin', 'hip', 'doctor', 'physio', 'surgery', 'pregnan',
  // schedule and availability
  'zjutraj', 'zvecer', 'jutr', 'vecer', 'ponedelj', 'torek', 'tork', 'sred', 'cetrt', 'petek', 'petk', 'sobot', 'nedelj',
  'vikend', 'urnik', 'izmen', 'sluzb', 'potujem', 'potovan', 'dopust', 'morning', 'evening',
  'weekend', 'schedule', 'shift', 'travel', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  // goals and races
  'cilj', 'tekm', 'maraton', 'polmaraton', 'prijavil', 'prijavlj', 'race', 'marathon', 'goal', 'signed up', 'registered',
  // preferences
  'rad ', 'rada ', 'raje', 'ne maram', 'sovrazim', 'najraje', 'prefer', 'i like', 'i love', 'i hate', "don't like",
  'trail', 'tekalni trak', 'treadmill', 'sam tecem', 'v skupini', 'klub',
  // life context
  'otrok', 'dojenck', 'sluzba', 'selim', 'studij', 'izpit', 'kids', 'baby', 'job', 'moving', 'exam',
  // statements about themselves
  'vedno', 'nikoli', 'ponavadi', 'obicajno', 'vsak dan', 'vsak teden', 'ne morem', 'ne smem', 'lahko samo', 'samo ob',
  'sem ze', 'always', 'never', 'usually', "i can't", 'i cannot', 'only on',
]

/** True when the message likely holds something worth remembering. */
export function shouldExtractMemories(message) {
  const text = ` ${normalize(message)} `
  // "hvala", "ok", "super": nothing to remember.
  if (text.trim().length < 12) return false
  return FACT_STEMS.some((stem) => text.includes(normalize(stem)))
}
