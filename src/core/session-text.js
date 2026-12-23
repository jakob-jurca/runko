/**
 * session-text.js — the Slovenian words of every session in the library
 * (sessions.js): title, what it is for, how to run it, why it is in the plan.
 *
 * Kept beside strings.js because it is as long as everything else there; the
 * same rules hold (natural Slovenian, no em-dashes, no English terms).
 */
const reps = (n, one) => `${n} × ${one}`

/** "45 s", "3 min", "1:30 min" */
export function clockSl(sec) {
  if (sec < 60) return `${sec} s`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return s ? `${m}:${String(s).padStart(2, '0')} min` : `${m} min`
}

export const kmText = (km) => `${String(Math.round(km * 10) / 10).replace('.', ',')} km`

export const LABELS = {
  warmup: 'OGREVANJE', main: 'GLAVNI DEL', cooldown: 'OHLAJANJE', easy: 'LAHKOTNO', finish: 'ZAKLJUČEK', test: 'PREIZKUS',
}

export const LINES = {
  easyKm: (km, pace) => `${kmText(km)} lahkotno (${pace})`,
  cool: (km) => `${kmText(km)} čisto počasi`,
  time: (n, sec, pace, restSec) => `${reps(n, clockSl(sec))} pri ${pace}, vmes ${clockSl(restSec)} počasnega teka`,
  metres: (n, m, pace, restM) => `${reps(n, `${m} m`)} pri ${pace}, vmes ${restM} m počasnega teka`,
  km: (n, km, pace, restSec) => `${reps(n, kmText(km))} pri ${pace}, vmes ${clockSl(restSec)} počasnega teka`,
  steady: (km, pace) => `${kmText(km)} pri ${pace}`,
  minutes: (min, pace) => `${min} min pri ${pace}`,
  uphill: (n, sec) => `${reps(n, clockSl(sec))} v klanec, močno, a nadzorovano; dol počasi`,
  sprintsUp: (n, sec) => `${reps(n, clockSl(sec))} hitro v strm klanec, dol hodiš`,
  strides: (n, sec) => `${reps(n, clockSl(sec))} sproščeno hitro, vmes minuta hoje ali počasnega teka`,
  play: (n, sec, restSec) => `${reps(n, clockSl(sec))} živahneje, vmes ${clockSl(restSec)} lahkotno`,
  lively: (min) => `zadnjih ${min} min malo živahneje, še vedno brez sope`,
  pyramid: '1, 2, 3, 2 in 1 min hitreje, vmes enako dolgo počasi',
}

/** kind -> { title, purpose, how, why } */
export const SESSION_TEXT = {
  easy: {
    title: 'Lahkoten tek',
    purpose: 'aerobna osnova brez utrujenosti',
    how: 'Teci tako počasi, da bi lahko ves čas klepetal(a). Če loviš sapo, upočasni ali za minuto hodi.',
    why: 'Lahkotni kilometri krepijo srce, kite in sklepe, noge pa ostanejo sveže za ključna treninga v tednu.',
  },
  recovery: {
    title: 'Regeneracijski tek',
    purpose: 'sprosti noge po težjem dnevu',
    how: 'Najpočasnejši tek v tednu. Naj bo občutek, da bi lahko tekel(la) še dvakrat toliko.',
    why: 'Kratek in počasen tek pospeši prekrvavitev in ohranja navado, novega napora pa ne dodaja.',
  },
  medium: {
    title: 'Srednje dolgi tek',
    purpose: 'vzdržljivost sredi tedna',
    how: 'Enakomeren, pogovorni tempo od začetka do konca. Vzemi si čas in ne pospešuj v zadnjem kilometru.',
    why: 'Drugi daljši tek v tednu gradi vzdržljivost, ne da bi moral biti dolgi tek še daljši.',
  },
  rolling: {
    title: 'Tek po razgibanem terenu',
    purpose: 'moč nog in raznolik korak',
    how: 'Izberi pot z nekaj blagimi vzponi. Navzgor skrajšaj korak in ohrani enak napor, navzdol teci sproščeno.',
    why: 'Blagi vzponi krepijo meča in stegna brez hitrega teka, zato je to najvarnejša prva vaja za moč.',
  },
  strides: {
    title: 'Lahkoten tek s pospeški',
    purpose: 'lahkoten korak in tehnika',
    how: 'Večino odteci lahkotno. Na koncu dodaj pospeške: v nekaj korakih do hitrega, sproščenega teka, nato popusti. To ni šprint.',
    why: 'Kratki pospeški navadijo noge na hitrejši korak, utrudijo pa te skoraj nič.',
  },
  hill_strides: {
    title: 'Lahkoten tek s kratkimi klanci',
    purpose: 'moč in odriv',
    how: 'Po lahkotnem teku poišči strmejši klanec. Vsak kratek vzpon odteci odločno, nazaj počasi odhodi in se povsem spočij.',
    why: 'Kratki klanci gradijo moč za hitrejši tek in so do kit prijaznejši od šprintov po ravnem.',
  },
  play: {
    title: 'Igra hitrosti po občutku',
    purpose: 'nežen uvod v menjavo ritma',
    how: 'Med lahkotnim tekom večkrat malo pospeši, a le toliko, da bi še lahko rekel(la) kratek stavek. Potem se vrni v miren ritem.',
    why: 'Telo spozna različne ritme, tek je bolj zabaven, obremenitev pa ostane nizka.',
  },
  lively: {
    title: 'Lahkoten tek z živahnim zaključkom',
    purpose: 'občutek za tempo',
    how: 'Začni res počasi. Zadnji del teci malo hitreje, a tako, da na koncu ne loviš sape.',
    why: 'Učiš se razporediti moči: počasen začetek in močan konec sta najboljša navada za vsako tekmo.',
  },
  progression: {
    title: 'Stopnjevani tek',
    purpose: 'nadzor tempa na utrujenih nogah',
    how: 'Prvi del lahkotno, nato vsak kilometer nekoliko hitreje do zmernega tempa. Hitreje kot v predpisanem tempu ne teci.',
    why: 'Zmeren tempo na že ogretih nogah gradi vzdržljivost in te uči potrpežljivega začetka.',
  },
  fartlek: {
    title: 'Fartlek',
    purpose: 'hitrost brez pritiska ure',
    how: 'Po ogrevanju menjaj hitre in počasne odseke. Hitro pomeni približno napor tekme na 10 km, počasno je res počasno.',
    why: 'Menjava ritma dviguje aerobno moč in te pripravi na bolj natančne intervale.',
  },
  hills: {
    title: 'Klanci',
    purpose: 'moč in aerobna zmogljivost',
    how: 'Poišči enakomeren klanec. Navzgor teci močno in pokončno, zadnja ponovitev naj bo enako hitra kot prva. Dol počasi.',
    why: 'Klanci so vaje za moč v tekaški obliki: močnejši odriv in visok utrip ob manjšem udarcu na sklepe.',
  },
  cruise: {
    title: 'Pragovni intervali',
    purpose: 'dvigne laktatni prag',
    how: 'Odseke teci v tempu, ki bi ga zdržal(a) približno eno uro. Naporno, a pod nadzorom: iz tebe pridejo le še posamezne besede.',
    why: 'Kratki premori omogočijo več časa ob pragu, zato hitrejši tempo postopoma postane vzdržen.',
  },
  tempo: {
    title: 'Tempo tek',
    purpose: 'dalj časa ob laktatnem pragu',
    how: 'Po ogrevanju teci glavni del enakomerno, brez premora. Če moraš upočasniti, je bil začetek prehiter.',
    why: 'Neprekinjen tek ob pragu uči telo in glavo, da zdržita neprijeten, a obvladljiv napor.',
  },
  vo2: {
    title: 'Intervali',
    purpose: 'poveča največjo porabo kisika',
    how: 'Hitri odseki so v približno tekmovalnem tempu na 5 km. Med premori teci zelo počasi, da bo tudi zadnji enako hiter.',
    why: 'Nekajminutni hitri odseki najbolj dvignejo aerobno moč, od nje pa imajo korist vse razdalje.',
  },
  reps: {
    title: 'Hitre ponovitve',
    purpose: 'hitrost in ekonomičen korak',
    how: 'Kratko, hitro in sproščeno: visoki boki, hiter korak, mirna ramena. Premor je dovolj dolg, da je vsaka ponovitev lepa.',
    why: 'Ko so noge vajene hitrega teka, te ciljni tempo stane manj energije.',
  },
  race_pace: {
    title: 'Ciljni tempo',
    purpose: 'vaja za tempo tekme',
    how: 'Odseke odteci točno v ciljnem tempu, tudi če se prvi zdijo prelahki. Zapomni si občutek in dihanje.',
    why: 'Na tekmi boš ta tempo prepoznal(a) brez ure in ne boš začel(a) prehitro.',
  },
  sharpen: {
    title: 'Kratko in živahno',
    purpose: 'svežina pred tekmo',
    how: 'Malo hitrega teka, veliko počitka. Končaj z občutkom, da bi z veseljem dodal(a) še nekaj ponovitev.',
    why: 'V razbremenitvi pade količina teka, nekaj hitrosti pa ostane, da noge ne postanejo težke.',
  },
  long: {
    title: 'Dolgi tek',
    purpose: 'vzdržljivost',
    how: 'Počasneje, kot se ti zdi potrebno, in enakomerno do konca. Pri teku, daljšem od ene ure, imej s sabo vodo.',
    why: 'Dolgi tek širi mrežo žilic v mišicah, uči telo varčevati z gorivom in ti da zaupanje v razdaljo.',
  },
  long_rolling: {
    title: 'Dolgi tek po razgibani poti',
    purpose: 'vzdržljivost in moč',
    how: 'Izberi pot z vzponi. Pazi na napor, ne na tempo: navzgor počasneje, navzdol sproščeno.',
    why: 'Ista vzdržljivost kot pri dolgem teku, zraven pa še moč, ki pride prav v zadnji tretjini tekme.',
  },
  long_lively: {
    title: 'Dolgi tek z živahnim koncem',
    purpose: 'vzdržljivost in občutek za tempo',
    how: 'Večji del zelo lahkotno, zadnje minute malo hitreje. Na koncu bi moral(a) imeti še nekaj moči.',
    why: 'Navadiš se, da na koncu pospešiš namesto da popustiš.',
  },
  long_steady: {
    title: 'Dolgi tek z zmernim zaključkom',
    purpose: 'tempo na utrujenih nogah',
    how: 'Prvi del čisto lahkotno. Zadnje kilometre teci v zmernem tempu, tik pod tem, kar bi bilo naporno.',
    why: 'Utrujene noge se učijo teči hitreje, kar je najbližje občutku druge polovice tekme.',
  },
  long_race: {
    title: 'Dolgi tek s ciljnim tempom',
    purpose: 'ciljni tempo v dolgem teku',
    how: 'Po lahkotnem uvodu odteci predpisane kilometre v ciljnem tempu, nato se umiri. Preizkusi tudi pijačo in hrano za tekmo.',
    why: 'To je najbolj podoben trening tekmi: vadiš tempo, prehrano in zbranost, ko si že utrujen(a).',
  },
  milestone: {
    title: 'Mejnik',
    purpose: 'razdalja, ki je še ni bilo v načrtu',
    how: 'Razdalja je nova, tempo pa ne: teci mirno in si po potrebi privošči minuto hoje. Štejejo kilometri.',
    why: 'Ko enkrat pretečeš novo razdaljo, ta izgubi težo. Od tu naprej gradiš na njej.',
  },
  test: {
    title: 'Preizkus',
    purpose: 'pokaže, kje si',
    how: 'Dobro se ogrej, nato teci enakomerno in odločno. Prvi kilometer naj bo zadržan. Lahko je tudi lokalna tekma.',
    why: 'Čas pove, kaj je prinesel zadnji blok, in poskrbi, da so tempi v naslednjem pravi.',
  },
  goal_day: {
    title: 'Tvoj dan',
    purpose: 'cilj tega načrta',
    how: 'Izberi pot, ki jo imaš rad(a), začni mirno in uživaj. Čas je le spomin na dan.',
    why: 'Načrt brez datuma tekme si vseeno zasluži pravi konec.',
  },
  walk: {
    title: 'Hitra hoja',
    purpose: 'pripravi kite in sklepe na tek',
    how: 'Hodi odločno, z aktivnimi rokami. Še vedno lahko govoriš, čutiš pa, da delaš.',
    why: 'Redna hitra hoja je najvarnejša osnova: ko pride na vrsto tek, te obremenitev ne preseneti.',
  },
  walk_run_learn: {
    title: 'Hoja-tek: nov korak',
    purpose: 'prvič preizkusiš daljše odseke teka',
    how: 'Teci počasneje, kot se ti zdi prav, skoraj v ritmu hitre hoje. Hoja med odseki je del treninga, ne napaka.',
    why: 'Odseki so malo daljši kot prejšnji teden. Toliko telo zmore, kite pa imajo čas, da se prilagodijo.',
  },
  walk_run_repeat: {
    title: 'Hoja-tek: utrjevanje',
    purpose: 'ponoviš, kar že znaš',
    how: 'Ta je namenoma lažji. Pazi na sproščena ramena in miren vdih, čas pusti pri miru.',
    why: 'Lažji trening sredi tedna utrdi prejšnji korak in te spočije za naslednjega.',
  },
  walk_run_confirm: {
    title: 'Hoja-tek: še enkrat, z več zaupanja',
    purpose: 'potrdiš nov korak',
    how: 'Isto kot na začetku tedna. Opazuj, ali gre drugič lažje, in ostani v pogovornem tempu.',
    why: 'Ko ti drugič uspe brez lovljenja sape, je telo pripravljeno na naslednji teden.',
  },
  time_easy: {
    title: 'Lahkoten tek',
    purpose: 'neprekinjen tek brez naglice',
    how: 'Pet minut hodi, nato teci v pogovornem tempu. Če potrebuješ minuto hoje, si jo vzemi.',
    why: 'Zdaj tečeš brez premora. Umirjen tempo poskrbi, da bo to ostalo prijetno.',
  },
  time_short: {
    title: 'Kratek lahkoten tek',
    purpose: 'ohrani ritem, ne utrudi',
    how: 'Najkrajši tek v tednu. Končaj, ko bi še z veseljem nadaljeval(a).',
    why: 'Krajši tek med daljšima pomeni, da greš v dolgega spočit(a).',
  },
  time_long: {
    title: 'Daljši tek',
    purpose: 'vsak teden malo dlje',
    how: 'Začni zelo počasi in ostani pri tem. Šteje čas na nogah, ne razdalja.',
    why: 'Ta tek je tisti, ki širi tvojo mejo: nekaj minut več kot prejšnji teden je dovolj.',
  },
  shakeout: {
    title: 'Kratek tek za prebujanje nog',
    purpose: 'sprosti noge pred tekmo',
    how: 'Zelo lahkotno, na koncu trije kratki, sproščeni pospeški. Nič več.',
    why: 'Dan ali dva pred tekmo forme ne pridobiš več, lahko pa ohraniš prožne noge.',
  },
  race: {
    title: 'Dan tekme',
    purpose: 'ciljna tekma',
    how: 'Prvi del teci zadržano, srednji enakomerno, na koncu pa daj, kar je ostalo. Nič novega v obleki, hrani ali obutvi.',
    why: 'Vse delo je opravljeno. Danes ga samo še pokažeš.',
  },
}

export const milestoneTitle = (km) => `Mejnik: prvih ${km} km`
export const testTitle = (km) => `Preizkus na ${km} km`
export const goalDayTitle = (km) => `Tvoj dan: ${kmText(km)}`
export const longRaceNote = (km) => `Zadnjih ${km} km v ciljnem tempu.`
