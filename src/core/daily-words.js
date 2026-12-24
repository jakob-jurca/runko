/**
 * daily-words.js — one short, useful thing a day, chosen by what the runner
 * is doing around that day. No AI. Content follows knowledge/*.md; nothing
 * about weight or eating less.
 */
import { daysApart } from './climb.js'

export const TIPS = {
  rest: [
    'Po teku se mišica najprej malo poškoduje, potem pa jo telo popravi in naredi trdnejšo. To popravilo poteka danes.',
    'Kite in kosti se prilagajajo počasneje kot srce in pljuča. Zato je v načrtu počitek tudi takrat, ko se počutiš odlično.',
    'Največ popravil telo opravi med spanjem. Pol ure prej v posteljo je danes najboljši trening.',
    'Sprehod na dan počitka je v redu. Če se po njem počutiš bolj sveže kot prej, je bil ravno prav dolg.',
    'Boleče mišice dan ali dva po teku so običajne. Ostra bolečina na eni točki ni, z njo ne teci.',
    'Dan počitka je dober za čevlje: poglej podplat. Če je na eni strani povsem gladek, je čas za nove.',
    'Deset počepov in deset dvigov na prste med umivanjem zob: malo, a za tekaške noge dovolj koristno.',
    'Tudi vrhunski tekači imajo lahke dneve in dneve brez teka. Razlika je le v tem, da jih ne preskočijo.',
    'Če te danes vleče ven, si izberi pot za naslednji trening. Tek z znano potjo je lažje začeti.',
    'En izpuščen trening forme ne pokvari. En trening preveč, ko je telo utrujeno, jo lahko.',
  ],
  easy: [
    'Preizkus za lahkoten tek: med tekom lahko govoriš v celih stavkih. Če ne gre, upočasni.',
    'Lahkoten tek naj bo res lahkoten. Večino vzdržljivosti dobiš prav pri tem naporu.',
    'Prvi kilometer naj bo najpočasnejši. Telo potrebuje nekaj minut, da se ogreje.',
    'Če se utrip na klancu dvigne, skrajšaj korak ali hodi. Tek ostane lahkoten, trening pa enako dober.',
    'Sproščena ramena in mehke dlani: preveri ju vsakih nekaj minut, pa bo tekel tudi preostanek telesa.',
    'Tempo se spreminja z vročino, vetrom in spanjem. Pri lahkotnem teku glej na občutek, ura naj počaka.',
    'Krajši koraki so prijaznejši do kolen kot dolgi. Stopalo naj pristane pod telesom.',
    'Pri lahkotnem teku ni kaj dokazovati. Če te kdo prehiti, ima pač drugačen načrt.',
  ],
  long: [
    'Dolgi tek je vaja za čas na nogah. Hitrost danes ni pomembna.',
    'Pri teku, daljšem od ene ure, vzemi s seboj vodo.',
    'Pot v krogih mimo doma je dober načrt: na polovici lahko odložiš jakno ali popiješ požirek.',
    'Minuta hoje sredi dolgega teka ni goljufanje. Pogosto je razlog, da drugi del steče lepše.',
    'Zadnja dva kilometra naj bosta enako mirna kot prva dva. Tako veš, da je bil začetek dovolj počasen.',
    'Za dolgi tek vzemi preizkušene čevlje in nogavice. Novi naj pridejo na vrsto na kratkem teku.',
  ],
  hard: [
    'Prva ponovitev naj se zdi skoraj prelahka. Zadnja naj bo enako hitra kot prva.',
    'Ogrevanje je del treninga. Brez njega je prva ponovitev samo zelo drago ogrevanje.',
    'Zahteven trening je uspel, ko bi na koncu šla še ena ponovitev.',
    'Med ponovitvami se zares spočij. Prav odmor ti omogoči, da je naslednja dobra.',
    'Če danes ne gre, skrajšaj in končaj lahkotno. Naslednji teden pride nova priložnost.',
    'Pred hitrim delom naredi nekaj krajših pospeškov, da noge ne bodo presenečene.',
  ],
}

/** Which shelf today's tip comes from: hard before long before easy. */
export function tipKind(day) {
  if (!day || day.type === 'rest') return 'rest'
  if (day.type === 'long') return 'long'
  return ['tempo', 'interval', 'repetition', 'time_trial', 'race'].includes(day.type) ? 'hard' : 'easy'
}

/**
 * Walks through one shelf in order, a step per day of that kind, so a runner
 * sees each tip once before any repeats.
 */
export function tipFor(day, date, planned = new Map(), start = '2026-01-01') {
  const kind = tipKind(day)
  const list = TIPS[kind]
  let n = 0
  if (planned.size) {
    for (const [d, p] of planned) if (d < date && tipKind(p) === kind) n++
  } else n = daysApart(start, date)
  return list[n % list.length]
}
