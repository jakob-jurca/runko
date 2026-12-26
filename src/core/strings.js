/**
 * strings.js — EVERY user-facing string in Runko, in one place.
 *
 * The app speaks Slovenian. Code identifiers, database columns, workout
 * `type` values and log messages stay English; only what a runner reads
 * lives here. Editing copy means editing this file and nothing else.
 *
 * It sits in core because core also produces runner-facing text (AI error
 * messages, phase descriptions, workout titles) and core may not import from
 * the UI layer. This file is pure data — no React, no DOM — so it breaks no
 * rule. See ./README.md.
 *
 * Adding a language later means a sibling file and a picker; nothing else in
 * the app hardcodes copy.
 */
import { DEFAULT_PROVIDER, aiProvider, providerInfo } from './ai-provider.js'
import { operatorLine, supportContact } from './operator.js'

/** "5 tednov", "3 tedne", "2 tedna", "1 teden": the counted form after a verb taking the accusative. */
const weeksSl = (n) =>
  `${n} ${n % 100 === 1 ? 'teden' : n % 100 === 2 ? 'tedna' : n % 100 === 3 || n % 100 === 4 ? 'tedne' : 'tednov'}`
const kmSl = (km) => String(km).replace('.', ',')
const MONTHS_OF = ['januarja', 'februarja', 'marca', 'aprila', 'maja', 'junija', 'julija', 'avgusta', 'septembra', 'oktobra', 'novembra', 'decembra']
/** "2027-09-19" -> "19. septembra 2027" */
const dateSl = (iso) => {
  const [y, m, d] = String(iso).split('-').map(Number)
  return `${d}. ${MONTHS_OF[m - 1]} ${y}`
}
/** What a runner calls the distance, in the accusative: "priprava na polmaraton". */
const raceSl = (km) => (km > 42 && km < 42.3 ? 'maraton' : km > 21 && km < 21.2 ? 'polmaraton' : `tek na ${kmSl(km)} km`)

/**
 * Slovenian plural by count: [1, 2, 3-4, 5+], with 101, 102, 103 as 1, 2, 3.
 * slPlural(3, ['sporočilo', 'sporočili', 'sporočila', 'sporočil']) -> 'sporočila'
 */
export function slPlural(n, [one, two, few, many]) {
  const m = Math.abs(n) % 100
  if (m === 1) return one
  if (m === 2) return two
  if (m === 3 || m === 4) return few
  return many
}

/** 2864 -> "2.864" */
export const metres = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.')
/** 27.5 minutes -> "27:30", 95 -> "1:35:00" */
const timeSl = (min) => {
  const total = Math.round(Number(min) * 60)
  const two = (n) => String(n).padStart(2, '0')
  const h = Math.floor(total / 3600)
  return `${h ? `${h}:${two(Math.floor(total / 60) % 60)}` : Math.floor(total / 60)}:${two(total % 60)}`
}
const recordSl = (id) => ({ 5: '5 km', 10: '10 km', 21: 'Polmaraton', 42: 'Maraton' })[id]

/** Who gets what the runner tells the coach. Texts that use it are getters: the server may change the provider. */
const AI_COMPANY = () => `naš ponudnik umetne inteligence (${providerInfo().name})`

export const t = {
  // -------------------------------------------------------------------------
  // Shared
  // -------------------------------------------------------------------------
  common: {
    appTagline: 'Tvoj AI tekaški trener.',
    continue: 'Naprej',
    back: 'Nazaj',
    cancel: 'Prekliči',
    save: 'Shrani',
    delete: 'Izbriši',
    loading: 'Nalagam…',
    thinking: 'Razmišljam…',
    km: 'km',
    min: 'min',
    bpm: 'bpm',
    week: 'teden',
    weeks: 'tednov',
    days: 'dni',
    day: 'dan',
    of: 'od',
    today: 'danes',
    current: 'trenutni',
    optional: 'neobvezno',
    notSet: '-',
  },

  // -------------------------------------------------------------------------
  // Navigation
  // -------------------------------------------------------------------------
  nav: {
    home: 'Danes',
    plan: 'Načrt',
    coach: 'Trener',
    log: 'Vpiši',
    settings: 'Nastavitve',
  },

  // -------------------------------------------------------------------------
  // Auth, signup, password reset
  // -------------------------------------------------------------------------
  auth: {
    login: 'Prijava',
    signup: 'Registracija',
    loginTitle: 'Prijava',
    signupTitle: 'Začni brezplačno',
    forgotTitle: 'Pozabljeno geslo',
    noAccount: 'Še nimaš računa?',
    haveAccount: 'Že imaš račun?',
    email: 'E-pošta',
    emailPlaceholder: 'ti@primer.com',
    password: 'Geslo',
    loginButton: 'Prijavi se',
    signupButton: 'Začni brezplačen mesec',
    forgotPassword: 'Pozabljeno geslo?',
    resetCta: 'Ponastavi geslo',
    trialNote: 'Vključuje 1 mesec brezplačnega preizkusa Runko Premium. Brez kartice.',
    confirmEmail: 'Preveri e-pošto in potrdi račun, nato se prijavi.',
    forgotIntro:
      'Vpiši e-naslov svojega računa in poslali ti bomo povezavo za novo geslo.',
    forgotButton: 'Pošlji povezavo',
    forgotSent: 'Če za ta e-naslov obstaja račun, je povezava na poti. Preveri nabiralnik.',
    backToLogin: 'Nazaj na prijavo',
    confirmResend: 'Pošlji potrditveno sporočilo znova',
    confirmResent: 'Potrditveno sporočilo je na poti. Preveri nabiralnik, tudi vsiljeno pošto.',
    sessionEnded: 'Tvoja seja se je končala. Prijavi se znova.',
    profileLoadFailed: 'Tvojih podatkov ni bilo mogoče naložiti. Preveri povezavo in poskusi znova.',
    retry: 'Poskusi znova',
    // Every Supabase auth error is shown as one of these (core/auth-flows.js).
    errors: {
      invalidCredentials: 'E-naslov ali geslo ni pravilno. Preveri oba in poskusi znova.',
      emailNotConfirmed:
        'E-naslov še ni potrjen. Odpri sporočilo, ki smo ti ga poslali ob registraciji, in klikni povezavo v njem.',
      userExists: 'Račun s tem e-naslovom že obstaja. Prijavi se ali ponastavi geslo.',
      invalidEmail: 'E-naslov ni veljaven. Preveri, ali je pravilno zapisan.',
      emailRateLimited: 'Sporočila trenutno ne moremo poslati. Počakaj nekaj minut in poskusi znova.',
      signupDisabled: 'Registracija trenutno ni mogoča. Poskusi pozneje.',
      sessionMissing: 'Seja je potekla. Prijavi se znova.',
      banned: 'Ta račun je onemogočen.',
      currentRequired: 'Vpiši trenutno geslo.',
      wrongCurrentPassword: 'Trenutno geslo ni pravilno.',
    },
  },

  reset: {
    title: 'Nastavi novo geslo',
    subtitle: 'Izberi geslo, ki ga tukaj še ni bilo.',
    expiredTitle: 'Povezava ne deluje več',
    expiredSubtitle: 'Povezave za ponastavitev so enkratne in veljajo omejen čas.',
    expiredBody:
      'Ta povezava je potekla ali je bila že uporabljena. Vpiši e-naslov in poslali ti bomo novo.',
    linkInvalid: 'Povezava je neveljavna. Zahtevaj novo spodaj.',
    // A link that is only spent when the runner presses the button.
    confirmTitle: 'Ponastavitev gesla',
    confirmBody: 'Za nadaljevanje potrdi, da želiš nastaviti novo geslo.',
    confirmButton: 'Nadaljuj',
    requestNew: 'Pošlji novo povezavo',
    newSent: 'Če za ta e-naslov obstaja račun, je nova povezava na poti. Odpri najnovejše sporočilo.',
    backToLogin: 'Nazaj na prijavo',
    newPassword: 'Novo geslo',
    confirmPassword: 'Ponovi novo geslo',
    submit: 'Shrani novo geslo',
    cancel: 'Prekliči in se odjavi',
    tooShort: (n) => `Uporabi vsaj ${n} znakov.`,
    mismatch: 'Gesli se ne ujemata.',
    samePassword: 'Novo geslo mora biti drugačno od starega.',
    weakPassword: 'Geslo je prešibko. Izberi daljše ali bolj raznoliko geslo.',
    sessionGone: 'Seja za ponastavitev je potekla. Zahtevaj novo povezavo.',
    rateLimited: 'Preveč poskusov. Počakaj nekaj minut in poskusi znova.',
    genericError: 'Gesla ni bilo mogoče shraniti. Poskusi znova.',
    doneTitle: 'Geslo posodobljeno',
    doneBody: 'Prijavljam te…',
  },


  // -------------------------------------------------------------------------
  // Dashboard
  // -------------------------------------------------------------------------
  longRunOffer: {
    title: 'Te je pri triurnem teku kaj bolelo?',
    body: (date, n) =>
      `Tvoj tek (${date}) je trajal tri ure. Če je minil brez bolečin, tudi naslednji dan, ${n === 1 ? 'lahko še en dolgi tek podaljšam' : 'lahko dva dolga teka podaljšam'} ` +
      'do največ treh ur in pol, z načrtovano hojo. Tako se bolj približaš maratonu, po njih pa bodo noge potrebovale več počitka. Če te je bolelo, načrt ostane pri treh urah.',
    painFree: 'Nič me ni bolelo',
    hurt: 'Bolelo me je',
  },
  dashboard: {
    ringLabel: 'ta teden',
    todayTitle: 'Danes',
    loadFailed: 'Tvojega načrta in tekov ni bilo mogoče naložiti. Načrt je varen, nič ni izbrisano. Preveri povezavo in poskusi znova.',
    greetingEarly: 'Zgodnja ptica',
    greetingMorning: 'Dobro jutro',
    greetingAfternoon: 'Dober dan',
    greetingEvening: 'Dober večer',
    runnerFallback: 'tekač',
    coachSays: 'Trener Runko pravi',
    trialLeft: (n) => `Premium preizkus: še ${n} dni`,
    thisWeek: 'Ta teden',
    trainingPlan: 'Načrt treninga',
    weekOf: (a, b) => `Teden ${a} od ${b}`,
    unlocks: (d) => `Odklene se ${d}`,
    backToThisWeek: 'Nazaj na ta teden',
    adaptedNote: 'Trener je po preteklem tednu prilagodil ta teden.',
    phaseSuffix: 'faza',
    recoveryWeek: 'Regeneracijski teden',
    targetThisWeek: (km) => `Cilj ta teden: ${km} km`,
    targetThisWeekTime: (min) => `Cilj ta teden: ${min} min teka in hoje`,
    fullPlan: 'Cel načrt',
    emptyWeek: 'Ta teden nima treningov, izberi drug teden ali vpiši tek.',
    noPlanTitle: 'Načrta še ni',
    noPlanBody:
      'Povej trenerju nekaj o svojem teku in sestavil ti bo načrt okoli tvojega cilja, tempa in tedna.',
    createPlan: 'Sestavi mi načrt',
    orLogRun: 'Ali pa samo vpiši tek, to deluje že zdaj',
    recentRuns: 'Zadnji teki',
    missedWorkout: 'Izpuščen trening',
    logSomethingElse: 'Vpiši drug tek',
    planEnded: 'Ta načrt se je iztekel. Sestavi novega, da bodo treningi spet sledili tvojim tekom.',
    loggedOutsidePlan: (d) => `Tek ${d} je shranjen, ni pa del tega tedna v načrtu.`,
    againstAdvice:
      'Ta načrt je zgrajen proti nasvetu trenerja: cilj v tem času ni varen. Načrt drži vse varne omejitve, na tekmi pa izmenjuj tek in hojo.',
    goalChanged: 'Se je cilj spremenil?',
    goalChangedBody:
      'Sestavi nov načrt okoli druge razdalje, datuma ali ciljnega časa. Trener začne znova od tvojih zadnjih tekov.',
    createNewPlan: 'Sestavi nov načrt',
  },

  // -------------------------------------------------------------------------
  // The road to the goal (Today and Plan)
  // -------------------------------------------------------------------------
  journey: {
    stageWeek: (week, weeks) => (weeks > 1 ? `${week}. od ${weeks} tednov` : 'en teden'),
    distance: (km) => (Math.abs(km - 21.1) < 0.2 ? 'Polmaraton' : Math.abs(km - 42.2) < 0.3 ? 'Maraton' : `${kmSl(km)} km`),
    test: (km) => `Preizkus na ${kmSl(km)} km`,
    first: (km) => `Prvih ${kmSl(km)} km`,
    race: (km) => `Tekma: ${kmSl(km)} km`,
    goalDay: (km) => `Tvojih ${kmSl(km)} km`,
    /** Days from today, the way people say it. */
    inDays: (n) =>
      n <= 0 ? 'danes' : n === 1 ? 'jutri' : n < 14 ? `čez ${n} dni` : `čez ${Math.round(n / 7)} ${slPlural(Math.round(n / 7), ['teden', 'tedna', 'tedne', 'tednov'])}`,
    next: 'Naslednji mejnik',
    routeLabel: (week, total) => `Obremenitev po tednih, zdaj ${week}. od ${total} tednov`,
    openPlan: 'Poglej celo pot',
    youAreHere: 'Tukaj si',
    comesNext: 'Sledi',
    doneOf: (done, planned) => `opravljenih ${done} od ${planned}`,
    weeksCount: (n) => `${n} ${slPlural(n, ['teden', 'tedna', 'tedni', 'tednov'])}`,
    longest: (km) => `najdaljši tek ${kmSl(km)} km`,
    keySessions: 'Ključni treningi',
    milestones: 'Mejniki',
    weeks: 'Tedni',
    lighter: 'lažji teden',
    thisWeek: 'ta teden',
    totals: (runs, km) => `Do zdaj ${runs} ${slPlural(runs, ['tek', 'teka', 'teki', 'tekov'])} in ${km} km.`,
  },

  today: {
    restTitle: 'Danes počivaš',
    restBody: 'Forma nastaja med počitkom, zato je tudi ta dan del načrta.',
    nextUp: (when, title) => `Naslednji trening: ${when}, ${title}.`,
    done: 'Opravljeno',
    weekDone: (done, planned) => `${done} od ${planned}`,
    askCoach: 'Vprašaj trenerja',
    logAnother: 'Vpiši drug tek',
    more: 'Še več',
    howTitle: 'Kako',
    whyTitle: 'Zakaj',
    changeLog: 'Vpiši drugače',
    ifMore: 'Če imaš čas',
  },

  // -------------------------------------------------------------------------
  // Workout card
  // -------------------------------------------------------------------------
  // -------------------------------------------------------------------------
  // Vzpon: long-term progress (core/climb.js, core/moment.js)
  // -------------------------------------------------------------------------
  climb: {
    title: 'Tvoja višina',
    pageTitle: 'Vzpon',
    rule: (m) => `Vsak dan po načrtu te dvigne za ${m} m, tudi počitek.`,
    daysTo: (n) => (n <= 1 ? 'še 1 dan po načrtu' : `še ${n} dni po načrtu`),
    marks: { run: 'tek', rest: 'dan po načrtu', past: 'brez vpisa', ahead: 'še pride' },
    weekPaused: 'Ta teden je na pavzi in ne prekine zaporedja.',
    weekKept: 'Teden je izpolnjen.',
    streak: (n) => `${n}. izpolnjen teden zapored`,
    weekLeft: (n) => `Do izpolnjenega tedna ${n === 1 ? 'še 1 tek' : n === 2 ? 'še 2 teka' : n < 5 ? `še ${n} teki` : `še ${n} tekov`}`,
    now: (place) => `Zdaj si ${place.at}.`,
    top: 'Višje od Everesta ni ničesar več. Od tu naprej štejejo samo še metri.',
    placesTitle: 'Kraji na poti',
    reached: (date) => date,
    showAll: 'Pokaži vse kraje',
    showLess: 'Pokaži manj',
    weeksTitle: 'Tedni',
    weeksBody: 'Teden je izpolnjen, če manjka največ en trening. Bolezen, poškodba in dopust ga ustavijo, zaporedja pa ne prekinejo.',
    weekStates: { kept: 'izpolnjen', paused: 'pavza', open: 'še teče', missed: 'brez', neutral: 'se ne šteje' },
    figures: { streak: 'zapored', best: 'najdaljše zaporedje', kept: 'izpolnjenih skupaj' },
    recordsTitle: 'Osebni rekordi',
    recordsEmpty: 'Rekordi pridejo s teki. Najdaljši tek se vpiše sam, čas na 5 km pa ob prvem preizkusu ali tekmi.',
    records: { longest: 'Najdaljši tek', 5: '5 km', 10: '10 km', 21: 'Polmaraton', 42: 'Maraton' },
    totals: (runs, km) => `${runs} ${slPlural(runs, ['tek', 'teka', 'teki', 'tekov'])}, ${metres(km)} km`,
    howTitle: 'Kako se šteje',
    how: [
      'Dan, ko tečeš po načrtu, šteje 20 metrov. Toliko šteje tudi dan počitka.',
      'Kratek in dolg tek sta vredna enako. Dodatni kilometri ne prinesejo dodatnih metrov.',
      'Če te kaj boli in trening zato izpustiš, je tudi to dan po načrtu.',
      'Prvi tek po daljšem premoru šteje dvojno. Že zbrani metri ostanejo tvoji.',
    ],
    onGoalDay: 'na dan cilja',
    onPlanEnd: 'ob koncu načrta',
    forecast: (when, height, place) => `Če slediš načrtu, boš ${when} na ${height}\u00a0m${place ? `, ${place.at}` : ''}.`,
    loadFailed: 'Vzpona ni bilo mogoče naložiti. Tvoji teki so varni.',
  },
  moment: {
    continue: 'Nadaljuj',
    over: 'Teka je bilo več, kot ga je predvidel načrt. Vpisan je, višina pa ostane enaka. Naslednji lahkotni dan naj bo res lahkoten.',
    /** Two or three ways to say each, taken in turn. */
    kinds: {
      finish: [{ title: () => 'V cilju', body: (d) => `${kmSl(d.km)} km je za tabo. Za ta dan so bili vsi prejšnji treningi, tudi tisti v dežju.` }],
      firstRun: [{ title: () => 'Prvi tek je tvoj', body: () => 'Začetek je najtežji del in ta je opravljen. Naslednjič greš ven že z enim tekom za sabo.' }],
      back: [{ title: () => 'Spet na poti', body: () => 'Prvi tek po premoru šteje dvojno, 40 metrov. Naslednji naj bo prav tako miren.' }],
      place: [{ title: (d) => d.place.name, body: (d) => `Tvoja višina je dosegla ${metres(d.place.m)} m. Do sem so te pripeljali dnevi, ko je bil na vrsti tek, in dnevi, ko je bil na vrsti počitek.` }],
      time: [{ title: () => 'Osebni rekord', body: (d) => `${recordSl(d.id)} v ${timeSl(d.value)}, prej ${timeSl(d.old)}.` }],
      firstKm: [{ title: (d) => `Prvih ${kmSl(d.km)} km`, body: (d) => `Prejšnji najdaljši tek je imel ${kmSl(d.old)} km. Telo je zdaj pripravljeno na več kot takrat.` }],
      longest: [{ title: () => 'Tvoj najdaljši tek', body: (d) => `${kmSl(d.km)} km. Prej je bilo najdlje ${kmSl(d.old)} km.` }],
      week: [
        { title: () => 'Teden je izpolnjen', body: () => 'Za izpolnjen teden sme en trening tudi manjkati. Kar še ostane, je dodatek, ne dolg.' },
      ],
      weeks: [
        { title: (d) => `${d.n}. teden zapored`, body: () => 'Redni tedni naredijo več kot en junaški trening. Tvoji se že nabirajo.' },
        { title: () => 'Teden je izpolnjen', body: (d) => `To je že ${d.n}. zapored. Kondicija raste ravno iz takšnih navadnih tednov.` },
      ],
      count: [{ title: (d) => `${d.n}. tek`, body: () => 'Okrogla številka, zbrana počasi, tek za tekom.' }],
      test: [{ title: () => 'Preizkus je opravljen', body: (d) => `${kmSl(d.km)} km z uro. Po tem rezultatu trener uravna tempe za naslednje tedne.` }],
      hard: [
        { title: () => 'Zahtevni del je za tabo', body: () => 'Hitrost iz tega treninga dobiš šele, ko se spočiješ. Naslednji dan naj bo miren.' },
        { title: () => 'Močan trening', body: () => 'Takšen trening je v tednu eden, največ dva. Današnji je opravljen.' },
      ],
      easy: [
        { title: () => 'Lahkotno, kot mora biti', body: () => 'Lahkotni teki gradijo vzdržljivost in pustijo noge sveže za ključne treninge.' },
        { title: () => 'Miren tek je opravljen', body: () => 'Tempo, pri katerem lahko govoriš, je pri tem treningu pravi. Hitrost ima svoje dneve.' },
        { title: () => 'Še en dan po načrtu', body: () => 'Takih tekov je v načrtu največ, ker prav ti naredijo osnovo.' },
      ],
      easyHard: [{ title: () => 'Tek je vpisan', body: () => 'Danes je bil lahkoten tek precej naporen. Naslednjega začni počasneje, lahko tudi z vmesno hojo.' }],
      long: [
        { title: () => 'Dolgi tek je opravljen', body: () => 'To je najpomembnejši trening tedna. Zdaj nekaj pojej in popij, preostanek dneva pa naj bo miren.' },
        { title: () => 'Dolgo na nogah', body: () => 'Pri dolgem teku šteje čas na nogah. Vsaka minuta te je pripravila na cilj.' },
      ],
      plain: [
        { title: () => 'Tek je vpisan', body: (d) => `To je tvoj ${d.n}. tek v Runku.` },
        { title: () => 'Opravljeno', body: (d) => `V dnevniku ${d.n === 1 ? 'je' : 'jih je'} zdaj ${d.n}.` },
      ],
    },
    facts: {
      place: (d) => `Nov kraj na poti: ${d.place.name}, ${metres(d.place.m)} m.`,
      week: () => 'Teden je izpolnjen.',
      weeks: (d) => `Teden je izpolnjen, ${d.n}. zapored.`,
      count: (d) => `To je tvoj ${d.n}. tek.`,
      time: (d) => `Osebni rekord, ${recordSl(d.id).toLowerCase()}: ${timeSl(d.value)}.`,
      longest: (d) => `Najdaljši tek do zdaj, ${kmSl(d.km)} km.`,
      firstKm: (d) => `Prvič ${kmSl(d.km)} km.`,
    },
  },
  checkin: {
    title: 'Kako so danes noge?',
    answers: { fresh: 'Sveže', fine: 'V redu', heavy: 'Težke', hurts: 'Boli' },
    reply: {
      run: {
        fresh: 'Odlično. Tempo vseeno pusti takšen, kot je v načrtu, svežina pride prav ob koncu tedna.',
        fine: 'Potem drži načrt.',
        heavy: 'Prvih deset minut teci zelo počasi. Če se noge ne razrahljajo, tek skrajšaj ali danes raje počivaj.',
        hurts: 'Potem danes ne teci. Tak počitek šteje kot dan po načrtu.',
      },
      rest: {
        fresh: 'Počitek deluje. Naj ostane pri njem še danes.',
        fine: 'Dobro. Danes ni treba narediti ničesar.',
        heavy: 'Zato je danes počitek. Kratek sprehod in zgodnja postelja bosta pomagala.',
        hurts: 'Naj miruje. Če bo bolelo tudi na dan treninga, ga izpusti ali prilagodi načrt.',
      },
    },
    restInstead: 'Danes raje počivam',
    rested: 'Danes počivaš. To šteje kot dan po načrtu, treninga ni treba nadoknaditi.',
    changeMind: 'Če si premisliš, izberi drug odgovor in trening se vrne.',
    adapt: 'Prilagodi načrt za nekaj dni',
  },
  comeback: {
    title: 'Lepo, da si spet tu',
    kept: (height, weeks) => `Tvoja višina je še vedno ${height} m${weeks ? `, izpolnjenih tednov pa ${weeks}` : ''}. Nič od tega se med premorom ni izgubilo.`,
    why: 'Kaj je bilo vmes?',
    reasons: { illness: 'Bolezen', injury: 'Poškodba', other: 'Dopust ali delo', none: 'Ni se izšlo' },
    paused: 'Zabeleženo kot pavza, zato tvoje zaporedje tednov ostane. Izpuščenega ni treba nadoknaditi, nadaljuj z naslednjim treningom.',
    noReason: 'Se zgodi. Izpuščenega ni treba nadoknaditi, nadaljuj z naslednjim treningom. Začni ga počasneje, kot se ti zdi potrebno.',
    notWell: 'Teci šele, ko si brez simptomov in bolečin.',
    gradual: 'Prilagodi načrt za postopno vrnitev',
  },
  share: {
    open: 'Deli sliko teka',
    title: 'Slika teka',
    preview: 'Predogled slike',
    distance: 'Razdalja',
    time: 'Čas',
    height: 'Višina',
    privacy: 'Na sliki ni imena, datuma ali kraja. Vidi jo samo tisti, ki mu jo pošlješ.',
    send: 'Pošlji',
    save: 'Shrani sliko',
    failed: 'Slike ni bilo mogoče deliti. Poskusi znova.',
    invite: 'Povabi nekoga na ta tek',
    inviteText: (when, size) => `Moj naslednji tek: ${when}${size ? `, ${size}` : ''}. Greš zraven?`,
    copied: 'Besedilo je kopirano.',
  },
  push: {
    title: 'Opomniki',
    intro: 'Največ eno obvestilo na dan, ob uri, ki jo izbereš. Če je tek že vpisan ali imaš pavzo, ga ni.',
    time: 'Ura',
    kinds: 'Vrste opomnikov',
    on_run_days: 'Na dan treninga',
    on_run_days_hint: 'Kateri trening je na vrsti.',
    on_rest_days: 'Na dan počitka',
    on_rest_days_hint: 'Da je danes prosto in kaj sledi.',
    on_sunday: 'Pregled tedna v nedeljo',
    on_sunday_hint: 'Kaj prinaša naslednji teden.',
    enable: 'Vklopi opomnike',
    disable: 'Izklopi opomnike',
    test: 'Pošlji poskusno obvestilo',
    testSent: 'Poslano. Obvestilo naj bi prišlo v nekaj sekundah.',
    isOn: (time) => `Vklopljeno. Opomnik pride okoli ${time}.`,
    isOff: 'Opomniki so izklopljeni.',
    denied: 'Obvestila za Runko so v tem brskalniku blokirana. Dovoliš jih v nastavitvah brskalnika pri tej strani.',
    none: 'Ta brskalnik ne podpira obvestil. Na telefonu odpri Runko v brskalniku Chrome ali Safari.',
    failed: 'Ni uspelo. Preveri povezavo in poskusi znova.',
    askTitle: 'Te spomnim na naslednji trening?',
    askBody: 'Eno obvestilo na dan treninga, ob uri, ki jo izbereš.',
    askYes: 'Izberi uro',
    askNo: 'Ne zdaj',
    install: {
      why: 'Na iPhonu obvestila delujejo, ko je Runko na začetnem zaslonu.',
      share: 'V Safariju tapni Skupna raba.',
      add: 'Izberi Dodaj na začetni zaslon.',
      open: 'Odpri Runko z nove ikone in v Nastavitvah vklopi opomnike.',
    },
  },
  start: {
    title: 'Načrt je pripravljen',
    first: 'Prvih 20 metrov je že tvojih.',
    past: (runs) => `Tvoji dosedanji teki že štejejo: ${runs} ${slPlural(runs, ['tek', 'teka', 'teki', 'tekov'])}.`,
    firstSession: 'Prvi trening',
    when: 'Kdaj običajno tečeš?',
    whenHint: 'Kdor si vnaprej določi čas, lažje začne. Uro lahko kadar koli spremeniš.',
    times: [[7 * 60, 'Zjutraj'], [12 * 60, 'Opoldne'], [17 * 60, 'Popoldne'], [19 * 60, 'Zvečer']],
    whenSaved: 'Velja.',
    go: 'Pokaži današnji dan',
  },
  usage: {
    title: 'Štetje uporabe',
    body: 'Zapišemo, na kateri dan je bila aplikacija odprta in kateri deli so bili uporabljeni, brez vsebine in podatkov o zdravju. Tako vidimo, kje se zatika.',
    on: 'Dovoli štetje',
    offDone: 'Štetje je izklopljeno, dosedanji zapisi so izbrisani.',
  },
  stats: {
    title: 'Pregled',
    note: (date) => `Brez tvojega računa. Odprtja štejemo od ${date}, prej štejejo teki in sporočila trenerju.`,
    noCount: 'Štetje odprtij se začne z objavo te različice. Do takrat štejejo teki in sporočila trenerju.',
    people: 'Računi',
    activated: 'Aktivirani',
    activatedHint: 'načrt in tek v prvih 7 dneh',
    reminders: 'Vklopljeni opomniki',
    returns: 'Vračanje',
    returnRow: { 1: 'Dan po prijavi', 7: 'V drugem tednu (dan 7 do 13)', 30: 'Po mesecu (dan 30 do 36)' },
    of: (came, of) => (of ? `${came} od ${of}` : 'premalo časa'),
    weeks: 'Zadnjih 12 tednov',
    week: 'Teden',
    runners: 'Tekači',
    sessions: 'Teki',
    funnel: 'Kje odpadejo',
    steps: { signup: 'Račun', profile: 'Profil', plan: 'Načrt', run1: 'Prvi tek', run2: 'Drugi tek', week2: 'Tek v 2. tednu', week4: 'Tek v 4. tednu' },
    onboarding: 'Koraki uvoda',
    onboardingSteps: {
      aim: 'Na kaj se pripravljaš', path: 'Hitra ali temeljita pot', name: 'Ime in starost', level: 'Raven', goal: 'Cilj', goals: 'Cilji', block: 'Dolžina načrta',
      experience: 'Izkušnje', safety: 'Varnostna vprašanja', days: 'Dnevi', runbefore: 'Dosedanji tek', runs: 'Zadnji teki', gorun: 'Najprej teci',
      notes: 'Zapiski', clarify: 'Dodatna vprašanja', blocked: 'Načrt ni varen', done: 'Načrt sestavljen',
    },
    uses: 'Uporaba v 30 dneh',
    useNames: { open: 'Odprli aplikacijo', checkin: 'Odgovorili, kako so noge', climb: 'Odprli Vzpon', share: 'Delili sliko', push_on: 'Vklopili opomnike' },
    failed: 'Pregleda ni bilo mogoče naložiti.',
  },
  workout: {
    move: 'Prestavi na drug dan',
    moveTo: 'Na kateri prost dan tega tedna?',
    moveNotAllowed: 'Tega treninga ni mogoče prestaviti na ta dan.',
    moved: (day) => `Trening je prestavljen na ${day}.`,
    offPlanRun: (km) => `Tek izven načrta: ${String(km).replace('.', ',')} km`,
    distance: 'Dolžina',
    time: 'Čas',
    pace: 'Tempo',
    heartRate: 'Utrip',
    details: 'Podrobnosti',
    doneAsPlanned: 'Opravljeno kot načrtovano',
    logging: 'Shranjujem…',
    adjust: 'Prilagodi',
    howTo: 'Kako izvesti',
    why: 'Zakaj ta trening',
    logIt: 'Vpiši',
    lockedHint: 'Odklene se, ko pride ta teden',
    types: {
      easy: 'lahkoten',
      long: 'dolgi',
      tempo: 'tempo',
      interval: 'intervali',
      repetition: 'ponovitve',
      cross: 'druga vadba',
      race: 'tekma',
      rest: 'počitek',
      walk_run: 'hoja-tek',
      walk: 'hitra hoja',
      time_trial: 'preizkus',
    },
  },

  // -------------------------------------------------------------------------
  // Plan overview
  // -------------------------------------------------------------------------
  plan: {
    title: 'Tvoj načrt',
    summary: (weeks, km) => `${weeks} tednov · ${km} km skupaj`,
    summaryTime: (weeks, hours) => `${weeks} tednov · približno ${hours} ur teka in hoje`,
    rangeNote:
      'Številke so okvirne. Teren, veter in počutje jih vsak dan malo premaknejo, zato manjša odstopanja niso napaka.',
    rangeNoteStrong: 'okvirne',
    yourPaces: 'Tvoji tempi',
    paceNames: {
      easy: 'Lahkotno', marathon: 'Maratonski', threshold: 'Prag', interval: 'Intervali', repetition: 'Ponovitve', goal: 'Ciljni',
    },
    coachNote: 'Trener o načrtu',
    changeTitle: 'Če se kaj spremeni',
    weeklyVolume: 'Tedenski obseg',
    peak: (n, unit = 'km') => `vrh ${n} ${unit}`,
    recoveryWeekLegend: 'Regeneracijski teden',
    recoveryShort: 'Regeneracija',
    weekTooltip: (n, v, rec, unit = 'km') => `Teden ${n}: ${v} ${unit}${rec ? ' (regeneracija)' : ''}`,
    weekByWeek: 'Teden za tednom',
    noPlan: 'Načrta še ni.',
    howBuilt: 'Kako je nastal ta načrt',
    howBuiltBody:
      'Obseg raste počasi (za odrasle do 50 let za največ 10 % na teden, pozneje manj), vsak 3. ali 4. teden je lažji, da trening zaleže, in večina teka je lahkotnega. Faze:',
    phases: {
      base: 'Osnova',
      speed: 'Hitrost',
      threshold: 'Prag',
      strength: 'Moč',
      build: 'Nadgradnja',
      sharpen: 'Ostrenje',
      taper: 'Razbremenitev',
      walk_run: 'Hoja-tek',
      walk: 'Hoja',
      walk_base: 'Hitra hoja',
      return: 'Vrnitev',
      consistency: 'Rednost',
      maintain: 'Ohranjanje',
      foundation: 'Predpriprava',
    },
    scenarioLabel: 'Vrsta načrta',
    verdictLabel: 'Ocena cilja',
    originalGoal: 'Tvoj prvotni cilj',
    builtFor: 'Načrt je zgrajen za',
    otherOption: 'Druga možnost',
    againstAdvice: 'Zgrajeno proti nasvetu trenerja',
    saferOption: 'Varnejša možnost',
    fallbackLabel: 'Rezervni cilj',
  },

  // -------------------------------------------------------------------------
  // Coach chat
  // -------------------------------------------------------------------------
  chat: {
    retry: 'Poskusi znova',
    title: 'Trener Runko',
    leftHeader: (n) => `Danes še ${n} ${slPlural(n, ['sporočilo', 'sporočili', 'sporočila', 'sporočil'])}`,
    placeholder: 'Vprašaj trenerja…',
    send: 'Pošlji',
    loadEarlier: 'Naloži starejša sporočila',
    loading: 'Nalagam…',
    clear: 'Počisti pogovor',
    greeting: (name) =>
      `Živjo${name ? ', ' + name : ''}! Sem tvoj trener. Vprašaj me karkoli o treningu, tempu, regeneraciji ali pripravi na tekmo.`,
    suggestions: [
      'Kako naj razporedim tempo na dolgem teku?',
      'Noge so težke, naj vseeno tečem?',
      'Kaj naj pojem pred jutranjim tekom?',
    ],
    // The coach's answer to anything that is not about running (coach-prompt.js).
    offTopic:
      'Pomagam samo pri teku in treningu. Lahko pa pogledava tvoj naslednji trening ali kako ti gre ta teden.',
    offTopicNoPlan:
      'Pomagam samo pri teku in treningu. Lahko pa ti pomagam začeti teči ali odgovorim na vprašanje o treningu.',
    clearTitle: 'Počistim pogovor?',
    clearBody: 'To izbriše vsa sporočila med tabo in trenerjem. Dejanja ni mogoče razveljaviti.',
    clearKeepsMemoryStrong: 'Kar si trener zapomni o tebi, ostane.',
    clearKeepsMemory:
      'Tvoje poškodbe, urnik in preference ostanejo nespremenjeni, lahko jih kadarkoli pregledaš ali izbrišeš v nastavitvah.',
    clearConfirm: 'Počisti pogovor',
    clearing: 'Čistim…',
  },

  // -------------------------------------------------------------------------
  // Logging a run
  // -------------------------------------------------------------------------
  log: {
    duplicateTitle: 'Za ta dan je tek že vpisan.',
    duplicateBody: (km) => `Vpisan je ${String(km).replace('.', ',')} km. Če sta bila ta dan dva teka, shrani še drugega.`,
    duplicateConfirm: 'Vseeno shrani drugi tek',
    title: 'Vpiši tek',
    subtitle: 'Kako je šlo?',
    distance: 'Razdalja (km)', // mobile; the web field shows its unit inside
    duration: 'Čas (min)',
    distanceLabel: 'Razdalja',
    durationLabel: 'Čas',
    effort: 'Kako naporno je bilo?',
    notes: 'Zapiski (neobvezno)',
    notesPlaceholder: 'Kako so se počutile noge, vreme, teren…',
    missed: 'Trening je odpadel',
    missedTitle: 'Trening je odpadel',
    missedSave: 'Zabeleži izpuščen trening',
    missedDone: 'Zabeleženo',
    didRun: 'Vseeno vpiši tek',
    submit: 'Shrani tek',
    date: 'Datum',
    futureDate: 'Teka v prihodnosti ni mogoče vpisati. Izberi današnji ali pretekli dan.',
    invalidDate: 'Neveljaven datum.',
    invalidNumbers: 'Razdalja in čas morata biti veljavni številki.',
    fromPlan: 'Iz načrta',
    manualTitle: 'Vpiši tek',
    saving: 'Shranjujem…',
    doneTitle: 'Tek je shranjen',
    adapted: 'Trener je zaradi tega prilagodil naslednji teden.',
    repacedFaster: 'Napredek se pozna. Od naslednjega tedna so tempi v načrtu uravnani po tem preizkusu.',
    repacedSlower: 'Tempi od naslednjega tedna so uravnani po tem preizkusu, da bodo treningi spet pravi zate.',
    backToDashboard: 'Nazaj na Danes',
    fallbackReaction: 'Tek je v zgodovini in šteje k napredku.',
    fallbackMissed: 'En izpuščen trening ne pokvari priprave. Nadaljuj z naslednjim po načrtu, tega ni treba nadoknaditi.',
    efforts: [
      { v: 1, label: 'Zelo lahko', emoji: '😌' },
      { v: 2, label: 'Lahko', emoji: '🙂' },
      { v: 3, label: 'Zmerno', emoji: '😅' },
      { v: 4, label: 'Naporno', emoji: '🥵' },
      { v: 5, label: 'Na polno', emoji: '💀' },
    ],
  },

  // -------------------------------------------------------------------------
  // Onboarding
  // -------------------------------------------------------------------------
  onboarding: {
    stepOf: (n, total) => `Korak ${n} od ${total}`,
    newEngine: {
      title: 'Načrti so zdaj boljši',
      body: 'Vsak trening ima svojo nalogo, dolgi tek raste bolj premišljeno, pred tekmo pa te čaka prava razbremenitev. Če želiš, ti sestavim nov načrt.',
      keep: 'Trenutni načrt ostane, dokler novega ne potrdiš. Teki in pogovori ostanejo v vsakem primeru.',
      make: 'Sestavi nov načrt',
      later: 'Ostanem pri tem',
    },
    // A plan that starts too hard for this runner (core/plan-start.js).
    startFault: {
      title: 'Začetek načrta je prezahteven',
      long: (km, known) => `V načrtu te čaka tek na ${String(km).replace('.', ',')} km, tvoj najdaljši tek pa je ${String(known).replace('.', ',')} km. To je napaka v načrtu, ne tvoja.`,
      hard: () => 'Trd trening pride v tvojem načrtu prezgodaj, najprej potrebuješ nekaj tednov lahkotnega teka. To je napaka v načrtu, ne tvoja.',
      meanwhile: 'Dokler načrta ne popraviš, teci lahkotno in ne dlje kot doslej.',
      make: 'Sestavi popravljen načrt',
      understood: 'Razumem',
    },
    rebuildReplaces: (date) =>
      `Nov načrt zamenja trenutnega: trenutni načrt se izbriše, novi pa začne s 1. tednom v tem tednu (od ponedeljka, ${date}). Tvoji teki in pogovori s trenerjem ostanejo.`,
    welcome: 'Živjo, tukaj Runko',
    pathQuestion: 'Koliko časa imaš zdaj?',
    thoroughTitle: 'Temeljita priprava',
    thoroughBadge: 'Priporočeno',
    thoroughDesc:
      'Približno 5 minut. Vpišeš še zadnje teke, zato se načrt že prvi dan ujema s tvojo formo.',
    quickTitle: 'Hitra priprava',
    quickDesc: 'Približno 2 minuti. Samo osnove, ostalo lahko trenerju poveš pozneje.',

    nameTitle: 'Najprej osnovno',
    nameQuestion: 'Kako naj te trener kliče?',
    namePlaceholder: 'Tvoje ime',

    bodyTitle: (name) => `O tebi, ${name}`,
    bodySubtitle: 'Starost potrebujemo za varen načrt in srčni utrip. Teža ni obvezna in je AI trener ne prejme.',
    age: 'Starost',
    weight: 'Teža (kg)',

    levelTitle: 'Kje si zdaj?',
    levelSubtitle: 'Od tega je odvisno, kako zahtevni bodo treningi.',
    levels: [
      { id: 'beginner', title: 'Začenjam', desc: 'S tekom šele začenjam ali se vračam po daljšem premoru' },
      { id: 'intermediate', title: 'Tečem redno', desc: 'Od 5 do 10 km pretečem brez težav' },
      { id: 'advanced', title: 'Treniram za rezultat', desc: 'Poznam intervale in tempo tek, za mano je nekaj tekem' },
    ],

    goalTitle: 'Za kaj treniraš?',
    goalSubtitle: 'Izberi razdaljo ali vpiši svojo.',
    targetDistance: 'Ciljna razdalja',
    distancePlaceholder: 'ali vpiši poljubno razdaljo, npr. 15',
    when: 'Kdaj?',
    onADate: 'Na določen datum',
    noDate: 'Brez datuma',
    targetTime: 'Ciljni čas (neobvezno)',
    targetTimeHint: 'Pusti prazno, če želiš samo priteči do cilja.',
    hours: 'ur',
    minutes: 'min',
    seconds: 's',
    requiredPace: (pace) => `To je ${pace}/km.`,
    paceTooFast: (pace) =>
      `Hm, ${pace}/km je hitreje od svetovnih rekorderjev. Preveri, prosim, ali so ure in minute v pravih poljih.`,
    paceTooSlow: (pace) =>
      `${pace}/km je bolj hoja kot tek. Preveri, prosim, ali je čas pravilno vpisan. Če je, je vse v redu.`,
    pickDistanceFirst: 'Najprej izberi ciljno razdaljo.',

    experienceTitle: 'Od kod začenjaš?',
    experienceSubtitle: 'To določi začetni obseg, da ti prvi teden ustreza.',
    howLongRunning: 'Kako dolgo že tečeš?',
    select: 'Izberi…',
    weeklyVolume: 'Običajen tedenski obseg',
    longestRun: 'Najdaljši nedavni tek',
    experienceHint: 'Če ne veš, pusti prazno. Kar trener še potrebuje, te vpraša na koncu.',
    experienceOptions: [
      { months: 0, label: 'Teka še ne poznam' },
      { months: 2, label: 'Šele začenjam (manj kot 3 mesece)' },
      { months: 6, label: '3-12 mesecev' },
      { months: 24, label: '1-3 leta' },
      { months: 60, label: '3-10 let' },
      { months: 144, label: 'Več kot 10 let' },
    ],

    daysTitle: 'Kdaj lahko tečeš?',
    daysSubtitle: 'Načrt ti bo dal treninge samo na dneve, ki ti ustrezajo.',
    daysPerWeek: 'Dni na teden',
    whichDays: 'Kateri dnevi? (neobvezno)',
    noDaysPicked: 'Pusti vse izklopljene in trener izbere dneve.',
    daysAvailable: (n) => `Na voljo ${slPlural(n, ['je', 'sta', 'so', 'je'])} ${n} ${slPlural(n, ['dan', 'dneva', 'dnevi', 'dni'])}.`,
    daysConflict: (picked, wanted) =>
      `Na voljo ${slPlural(picked, ['je', 'sta', 'so', 'je'])} ${picked} ${slPlural(picked, ['dan', 'dneva', 'dnevi', 'dni'])}, želiš pa ${wanted} ${slPlural(wanted, ['tek', 'teka', 'teke', 'tekov'])} na teden. Načrt jih bo imel ${picked}.`,
    weekdays: ['Pon', 'Tor', 'Sre', 'Čet', 'Pet', 'Sob', 'Ned'],

    runBeforeTitle: 'Zdaj že tečeš?',
    runBeforeSubtitle:
      'Nekaj zadnjih tekov o tvoji formi pove več kot vprašalnik.',
    yesRecent: 'Vpišeš enega do tri nedavne teke.',
    recentTitle: 'Tvoji zadnji teki',
    recentSubtitle: 'Dovolj je en tek, s tremi je ocena natančnejša. Približne številke so v redu.',
    previous: 'Nazaj',
    yesRegularly: 'Da, redno ali občasno',
    yesDesc: 'Vpisal boš 3 nedavne teke.',
    noBrandNew: 'Ne, čisto na začetku sem',
    noDesc: 'Trener ti bo dal preprost testni tek.',

    runsTitle: 'Tvoji 3 zadnji teki',
    runsSubtitle: 'Približne številke so povsem v redu, trener po njih umeri načrt.',
    runLabel: (i) => `Tek ${i}`,
    remove: 'Odstrani',
    distanceKm: 'Razdalja (km)',
    timeMin: 'Čas (min)',
    date: 'Datum',
    effort: 'Napor',
    avgHr: 'Povpr. utrip (neobvezno)',
    addRun: '+ Dodaj še en tek',

    testRunTitle: 'Tvoja prva naloga',
    coachSays: 'Trener Runko pravi',
    testRunBody:
      'Preteci 3 km v pogovornem tempu, tako da lahko ves čas govoriš v celih stavkih. Vmes lahko tudi hodiš. Nato se vrni in ga vpiši spodaj.',
    logTestRun: 'Vpiši testni tek',
    howHard: 'Kako naporno je bilo?',
    skipTestRun: 'Testni tek naredim kasneje, preskoči za zdaj',

    notesTitle: 'Še kaj?',
    notesSubtitle:
      'Povej trenerju karkoli pomembnega: poškodbe, urnik, pretekle tekme, kako rad treniraš.',
    notesPlaceholder:
      'npr. Koleno nagaja, če tečem dva dneva zapored. Tečem lahko samo zjutraj. Lani 5 km v 25:30…',
    buildMyPlan: 'Sestavi mi načrt',

    // Safety questions: only what the plan engine needs to keep you safe.
    safetyTitle: 'Nekaj vprašanj o zdravju',
    get safetyConsent() {
      return 'Ta vprašanja so o zdravju. Odgovore uporabimo za to, da je tvoj načrt varen; shranimo jih v tvojem računu in jih ne ' +
        'pošiljamo ponudniku umetne inteligence. Kar trener potrebuje za svetovanje (starost, poročane poškodbe ali bolezni, ' +
        `tvoja sporočila), obdela ${AI_COMPANY()}, da sestavi odgovor. Podatkov ne prodajamo in jih ne ` +
        'uporabljamo za oglaševanje. Spremeniš jih ob novem načrtu, izbrišeš pa kadar koli v Nastavitvah › Zdravstveni profil.'
    },
    pregnancyQuestion: 'Si noseča ali si v zadnjem letu rodila?',
    pregnancyOptions: [
      { value: 'none', label: 'Ne' },
      { value: 'pregnant', label: 'Noseča sem' },
      { value: 'postpartum', label: 'Rodila sem' },
    ],
    weeksPostpartum: 'Koliko tednov je od poroda?',
    painQuestion: 'Te kaj boli v mirovanju ali pri hoji?',
    injuryQuestion: 'Te je v zadnjih 12 mesecih ustavila tekaška poškodba?',
    breakQuestion: 'Kdaj je bil tvoj zadnji redni tek?',
    breakOptions: [
      { value: '0', label: 'Tečem redno' },
      { value: '5', label: 'Pred manj kot tednom' },
      { value: '28', label: 'Pred 1-4 tedni' },
      { value: '56', label: 'Pred 1-2 mesecema' },
      { value: '90', label: 'Pred več kot 2 mesecema' },
      { value: 'never', label: 'Nikoli' },
    ],
    yes: 'Da',
    no: 'Ne',
    blockedBack: 'Popravi odgovore',
    blockedToApp: 'V aplikacijo',
    clarifyTitle: 'Še nekaj vprašanj',
    clarifySubtitle: 'Brez teh odgovorov bi moral trener ugibati, in ugibanje tu pomeni napačen načrt.',
    clarifyContinue: 'Naprej',
    changeGoal: 'Spremeni cilj',
    verdictTitle: 'Trenerjeva ocena tvojega cilja',
    chooseGoal: 'Izberi, za kaj naj sestavim načrt:',
    verdictWhy: 'Zakaj je tvegano',
    overrideButton: 'Vseeno naredi plan',
    overrideBody:
      'Runko sestavi načrt za tvoj prvotni cilj, a brez bližnjic: tedenski obseg in dolgi tek rasteta le toliko, kolikor je varno. ' +
      'Zato priprava na tekmo morda ne bo popolna. Za dan tekme bo načrt priporočil izmenjavo teka in hoje ter zadržan tempo.',
    overrideConfirm: 'Razumem, da ta cilj v tem času ni varen, in tveganje sprejemam.',
    overrideBack: 'Nazaj na varnejše možnosti',
    overrideNotAllowed:
      'Možnosti »Vseeno naredi plan« tu ni: omejitev razdalje velja zaradi tvoje starosti ali števila tekov na teden in je ni mogoče preklicati.',

    building: 'Runko sestavlja tvoj načrt…',
    saving: 'Shranjujem tvoje odgovore…',
    skipForNow: 'Preskoči za zdaj',
    notNow: 'Ne zdaj, nazaj v aplikacijo',
  },

  // -------------------------------------------------------------------------
  // Planning pipeline — scenarios, verdicts, follow-up questions, plan intro
  // -------------------------------------------------------------------------
  planning: {
    scenarios: {
      complete_beginner: 'Popoln začetnik',
      beginner_with_deadline: 'Začetnik z rokom',
      recreational: 'Rekreativni tek',
      short_race: 'Kratka tekma',
      long_race: 'Dolga tekma',
      returning: 'Vrnitev k teku',
      maintenance: 'Ohranjanje forme',
    },
    // Beside the running, always a choice (planning/optional-work.js).
    optional: {
      strength: ({ beginner, balance }) =>
        `Neobvezno: 20 do 30 minut vaj za moč${beginner ? ' z lastno težo' : ''} (počepi, izpadni koraki, dvigi na prste, most${balance ? ', stoja na eni nogi' : ''}).`,
      cross: (days) =>
        days <= 2
          ? 'Neobvezno, a zelo koristno: 30 do 40 minut lahkotnega teka, kolesa ali plavanja.'
          : 'Neobvezno: 30 do 45 minut kolesa, plavanja ali hitre hoje.',
    },
    verdicts: { feasible: 'Izvedljivo', stretch: 'Izziv', unsafe: 'Ni varno' },

    questions: {
      event_date: {
        text: 'Datum tvoje tekme je že mimo. Kako naj sestavim načrt?',
        why: 'Brez veljavnega datuma ne vem, kdaj naj bo forma na vrhuncu.',
        options: [{ value: 'no_date', label: 'Treniraj za razdaljo, brez datuma' }],
      },
      current_volume: {
        text: 'Koliko trenutno pretečeš na teden?',
        why: 'Od tega je odvisno, kje načrt začne, prehiter začetek je najpogostejši vzrok poškodb.',
        options: [
          { value: '0', label: 'Trenutno ne tečem' },
          { value: '5', label: 'Do 5 km' },
          { value: '15', label: 'Okoli 15 km' },
          { value: '30', label: 'Okoli 30 km' },
          { value: '50', label: '50 km ali več' },
        ],
      },
      returning: {
        text: 'Se vračaš k teku po premoru ali poškodbi?',
        why: 'Vrnitev zahteva drugačen, previdnejši začetek kot redni trening.',
        options: [
          { value: 'no', label: 'Ne, tečem redno' },
          { value: 'break', label: 'Da, po daljšem premoru' },
          { value: 'injury', label: 'Da, po poškodbi (zdaj brez bolečin)' },
        ],
      },
      longest_run: {
        text: 'Kako dolg je bil tvoj najdaljši tek v zadnjem mesecu?',
        why: 'Dolgi tek mora rasti postopoma od tega, kar zmoreš zdaj.',
        options: [
          { value: '3', label: 'Do 3 km' },
          { value: '5', label: 'Okoli 5 km' },
          { value: '8', label: 'Okoli 8 km' },
          { value: '12', label: 'Okoli 12 km' },
          { value: '16', label: 'Okoli 16 km' },
          { value: '21', label: '20 km ali več' },
        ],
      },
      intent: {
        text: 'V dobri formi si. Kaj želiš v naslednjih tednih?',
        why: 'Ohranjanje in nadgradnja sta dva različna načrta.',
        options: [
          { value: 'maintain', label: 'Ohraniti formo' },
          { value: 'build', label: 'Postopoma jo nadgraditi' },
        ],
      },
    },

    assumptions: {
      event_date: 'Datum tekme je bil v preteklosti, zato načrt ni vezan na datum.',
      current_volume: 'Trenutni obseg ni znan, zato načrt začne previdno pri približno 5 km na teden.',
      returning: 'Ni jasno, ali se vračaš po premoru, zato načrt začne previdno, kot vrnitev.',
      longest_run: 'Najdaljši tek ni jasen, zato je upoštevana previdnejša ocena.',
      intent: 'Cilj ni znan, zato načrt ohranja trenutno formo.',
    },

    priorities: {
      complete_beginner: [
        'rednost pred hitrostjo',
        'hoja-tek po minutah, ne po kilometrih',
        'brez trdih treningov',
        'dan počitka med vsakim tekom',
      ],
      beginner_with_deadline: [
        'varno priti do cilja, tempo ni pomemben',
        'hoja med tekmo je dovoljena in pametna',
        'brez hitrostnih treningov',
        'previden, postopen porast',
      ],
      recreational: [
        'rednost',
        'večinoma lahkoten tek',
        'raznolikost po želji (kratki pospeški)',
        'počasen porast do stabilne ravni',
      ],
      short_race: [
        'hitrost: intervali in kratke ponovitve',
        'pragovni tempo',
        'krajši dolgi teki',
        'razbremenitev pred tekmo',
      ],
      long_race: [
        'dolgi tek kot temelj',
        'postopna rast obsega',
        'hitrost in moč pred posebno pripravo',
        'tempo tekme v zadnjem delu',
      ],
      returning: [
        'začetek precej pod prejšnjo ravnjo',
        'previden porast',
        'intenzivnost šele, ko je osnova spet trdna',
        'bolečina pomeni korak nazaj, ne naprej',
      ],
      maintenance: [
        'stabilen obseg, brez nadgradnje',
        'en do dva kakovostna treninga na teden',
        'lažji teden vsak 3. ali 4. teden',
      ],
    },

    goal: (km, date, walkBreaks) => {
      if (!km) return 'rednost in splošno kondicijo'
      const d = String(km).replace('.', ',')
      const base = date ? `${d} km ${dateSl(date)}` : `${d} km`
      return walkBreaks ? `${base} (s hojo po potrebi)` : base
    },
    time: (minutes) => {
      const total = Math.round(minutes * 60)
      const h = Math.floor(total / 3600)
      const m = Math.floor((total % 3600) / 60)
      const s = total % 60
      return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
    },

    // Built-in intro, used whenever the AI does not write one.
    intro: {
      opening: (weeks, km) =>
        `Pred tabo ${weeks % 100 === 2 ? 'sta' : [3, 4].includes(weeks % 100) ? 'so' : 'je'} ${weeks} ${weeks % 100 === 1 ? 'teden' : weeks % 100 === 2 ? 'tedna' : [3, 4].includes(weeks % 100) ? 'tedni' : 'tednov'} ` +
        `${km ? `priprave na ${raceSl(km)}` : 'teka brez tekme in brez pritiska'}.`,
      feasible: 'Časa je dovolj in cilj je dosegljiv brez bližnjic.',
      stretchDays: 'Časa imaš dovolj in cilj je dosegljiv, omejuje te le število tekov na teden.',
      feasibleUntested: 'Časa je dovolj. Ali je ciljni čas pravi zate, bo pokazal šele prvi preizkus, ker vpisanih tekov še ni.',
      daysJoin: (n) =>
        `Začneš s ${n === 2 ? 'dvema tekoma' : `${n} teki`} na teden, ostali izbrani dnevi se pridružijo, ko je kilometrov dovolj za prave teke.`,
      daysFewer: (n) =>
        `Čeprav lahko tečeš večkrat, imaš v načrtu ${n === 2 ? 'dva teka' : n === 3 ? 'tri teke' : 'štiri teke'} na teden: kite in kosti bolj potrebujejo počitek kot še en tek.`,
      stretchShort: 'Razdaljo že zmoreš, do tekme pa je malo tednov. Zato načrt predvsem izostri formo, ki jo že imaš.',
      longRunGap: (longKm, raceKm) =>
        `Najdaljši tek pred tekmo bo ${kmSl(longKm)} km, približno ${Math.round((longKm / raceKm) * 100)} % razdalje. Zadnji del tekme bo zato nov: začni počasneje, kot se ti zdi treba, in si dovoli kratke postanke za hojo.`,
      longRunClock:
        'Pri tvojem tempu daljši tek pomeni več kot tri ure na nogah, zato ga načrt tam ustavi: utrujenost in tveganje za poškodbo od tam naprej hitro rasteta. ' +
        'Ko opraviš tek, dolg tri ure, te vprašam, ali te je kaj bolelo. Če te ni, lahko največ dva dolga teka podaljšam do treh ur in pol, z načrtovano hojo.',
      pacesGuess: (fromTarget, tested) =>
        `${fromTarget ? 'Tempe sem izračunal iz tvojega ciljnega časa, ker še ni vpisanih tekov.' : 'Tvojih hitrosti še ne poznam, zato so tempi samo izhodišče.'} ` +
        `Če se ti zdijo prehitri ali prepočasni, teci po občutku${tested ? '; po prvem preizkusu se popravijo sami' : ''}.`,
      stretch: (fallback) =>
        `Cilj je dosegljiv, a zahteven. Če bo šlo težje, je dober rezervni cilj tudi ${fallback}.`,
      unsafe: (original, adopted) =>
        `Tvoj prvotni cilj (${original}) v tem času ni varen: mišice, kite in kosti se na toliko teka ne navadijo tako hitro. ` +
        `Zato je načrt zgrajen za ${adopted}.`,
      unsafeDays: (days, original, adopted) =>
        `${['', 'En tek', 'Dva teka', 'Trije teki', 'Štirje teki'][days] ?? `${days} tekov`} na teden za tvoj cilj (${original}) ` +
        `${days === 1 ? 'ne zadošča' : days === 2 ? 'ne zadoščata' : 'ne zadoščajo'}, zato je načrt zgrajen za ${adopted}.`,
      otherOption: (option) => `Druga varna možnost: ${option}.`,
      // A plan built against advice (the runner confirmed the risk).
      againstAdvice: (goal) =>
        `Tvoj cilj (${goal}) v tem času ni varen: mišice, kite in kosti se na toliko teka ne navadijo tako hitro. ` +
        'Na tvojo željo je načrt vseeno zgrajen zanj, a ne prehiteva: obseg in dolgi tek rasteta le toliko, kolikor je varno. ' +
        'To je najboljša varna priprava v času, ki ga imaš, ne pa popolna pripravljenost.',
      longRunShort: (longKm, raceKm, pct) =>
        `Povedano naravnost: najdaljši trening v načrtu je približno ${kmSl(longKm)} km, to je okoli ${pct} % razdalje tekme ` +
        `(${kmSl(raceKm)} km). To je premalo, da bi računali na tek od začetka do konca.`,
      raceDayRunWalk:
        'Na dan tekme od prvega kilometra izmenjuj tek in hojo, drži pogovorni tempo in se ne oziraj na čas. ' +
        'Če se pojavi bolečina, odstopi: tekem bo še veliko.',
      walkOnly: 'To je načrt hitre hoje brez teka: hodiš 3-5-krat na teden, dolžina sprehodov pa se počasi povečuje do 45-60 minut.',
      walkBase: (weeks) => `Pred prvimi tekaškimi koraki ${weeksSl(weeks)} hitro hodiš (pogovorni tempo), da se kite in sklepi navadijo obremenitve.`,
      timeThenDistance: (week, minutes) =>
        `Začneš s hojo-tekom po minutah. Ko zmoreš približno ${minutes || 30} minut teka brez premora (predvidoma v ${week - 1}. tednu), načrt preide na kilometre in te postopno pripelje do tekme.`,
approach: {
        complete_beginner: 'Najprej pride rednost, šele potem hitrost. Med teki je vedno vsaj dan počitka.',
        beginner_with_deadline: 'Edini cilj je, da zdravo prideš do konca. Tempo ni pomemben, hoja na tekmi pa je del načrta.',
        recreational: 'Večina teka je lahkotna, raznolikost pa prinesejo kratki pospeški in razgibane poti.',
        short_race: 'Dolgi tek skrbi za osnovo, s hitrejšimi treningi pa gradiš tekmovalni tempo.',
        long_race: 'Temelj je dolgi tek, ki raste počasi. Ob njem gradiš moč in vzdržljivost, proti koncu pa vadiš tempo tekme.',
        returning: 'Začneš precej pod nekdanjo ravnjo. Če se oglasi bolečina, narediš korak nazaj.',
        maintenance: 'Obseg ostaja enak, menjajo se le vrste treningov, ena zahtevnejša vadba na teden in občasno živahnejši konec dolgega teka pa ohranjata ostrino.',
      },
    },
    // Why a goal is unsafe (feasibility.risks), shown with the verdict.
    risk: {
      body: 'Tveganje je preobremenitvena poškodba: srce in pljuča napredujejo v tednih, kite in kosti v mesecih.',
      time: (available, needed, longKm, weeklyKm) =>
        needed
          ? `Do tekme imaš ${weeksSl(available)}, varna priprava iz tvojega sedanjega stanja pa traja vsaj ${weeksSl(needed)} ` +
            `(dolgi tek vsaj ${kmSl(longKm)} km in približno ${kmSl(weeklyKm)} km na teden).`
          : `Do tekme imaš ${weeksSl(available)}, kar je za varno pripravo na to razdaljo občutno premalo.`,
      days: (have, need) =>
        `Tečeš ${have}-krat na teden, ta razdalja pa zahteva vsaj ${need === 2 ? '2 teka' : `${need} teke`} na teden.`,
      ceiling: (maxKm) =>
        `Za tvojo starost je najdaljša razdalja, za katero Runko sestavi načrt, ${kmSl(maxKm)} km.`,
    },
    // What the chosen number of days means for the goal (explain.js).
    daysAdvice: {
      pair:
        'Tečeš dva dni zapored, to je v tvojem razporedu največje tveganje. Zato je po hitrejšem prvem dnevu dolgi tek krajši, pred najdaljšimi teki pa je prvi dan lahkoten. Če le gre, en tek prestavi med teden.',
      one:
        'En tek na teden formo bolj ohranja, kot jo gradi. Največ bi prinesel drugi lahkoten tek; če zanj ni časa, dvakrat na teden pol ure hitro hodi ali kolesari.',
      twoHalf:
        'Dva teka na teden sta dovolj, da polmaraton dobro odtečeš, za boljši čas pa sta malo. Največ bi pomagal tretji lahkoten tek, 30 do 40 minut; namesto njega je dobro tudi kolo ali plavanje.',
      marathon:
        'Trije teki na teden za maraton zadoščajo le, če vsak opravi svojo nalogo. Dodaj dvakrat na teden kolo ali plavanje, še boljši bi bil četrti lahkoten tek.',
    },
    fallback: {
      time: (time) => `čas ${time}`,
      walk_breaks: (km) => `priti do cilja na ${String(km).replace('.', ',')} km s hojo po potrebi`,
      finish: (km) => `udobno priti do cilja na ${String(km).replace('.', ',')} km, brez ciljnega časa`,
    },
    // Safety gate (core/planning/gate.js): when Runko builds no plan, and why.
    gate: {
      title: 'Načrta zaenkrat ne sestavim',
      under15:
        'Runko je zaenkrat na voljo od 15. leta naprej, zato ti načrta še ne morem sestaviti. ' +
        'Do takrat je za tek najboljša igra, šport s prijatelji in tekaški klub za mlade, kjer te vodi trener. ' +
        'Veseli bomo, ko se vrneš.',
      pregnant:
        'Iskrene čestitke! V nosečnosti Runko ne sestavlja tekaških načrtov: kaj je varno, je odvisno od tvojega zdravja ' +
        'in poteka nosečnosti, tega pa aplikacija ne more zanesljivo oceniti. O gibanju se posvetuj s svojim ginekologom, ' +
        'osebnim zdravnikom ali babico, povedali ti bodo, kaj je zate primerno. Ko boš po porodu pripravljena, ti Runko ' +
        'pomaga pri postopni vrnitvi k teku.',
      postpartumEarly:
        'V prvih šestih tednih po porodu je tek še prezgoden: telo, zlasti medenično dno, potrebuje čas, da se zaceli. ' +
        'Zdaj so pravi izbor sprehodi in vaje za medenično dno. Po poporodnem pregledu pri zdravniku ali babici se vrni, ' +
        'Runko ti pripravi postopno vrnitev k teku, praviloma od 12. tedna po porodu naprej.',
      postpartumNotCleared: (weeksLeft) =>
        'Med 6. in 12. tednom po porodu je tek smiseln le, če ti ga odobri zdravnik ali babica in so opravljeni testi ' +
        'obremenitve (na primer pri fizioterapevtu za medenično dno). Če to dovoljenje imaš, ga označi v Nastavitvah › ' +
        `Zdravstveni profil. Sicer se vrni čez ${weeksLeft} ${weeksLeft === 1 ? 'teden' : weeksLeft === 2 ? 'tedna' : weeksLeft <= 4 ? 'tedne' : 'tednov'}, ` +
        'do takrat pa sprehodi in vaje za medenično dno.',
      painAtRest:
        'Bolečina v mirovanju ali pri hoji pomeni, da tek zdaj ni varen, najprej jo mora pogledati strokovnjak. ' +
        'Obišči osebnega zdravnika ali fizioterapevta. Ko pri hoji ne bo več bolelo, ti Runko pripravi previdno vrnitev k teku.',
      cardiacSymptoms:
        'Bolečina ali pritisk v prsih, omotica ali omedlevica, nenavadna zadihanost ali razbijanje srca med naporom so znaki, ' +
        'ki jih mora pred začetkom treninga pregledati zdravnik. Obišči osebnega zdravnika; ob bolečini v prsih, ki v ' +
        'mirovanju traja več kot 5 minut, pokliči 112. Ko ti zdravnik tek odobri, to označi v Zdravstvenem profilu in ' +
        'Runko ti sestavi načrt.',
      knownConditionInactive:
        'Z boleznijo srca, sladkorno boleznijo ali boleznijo ledvic je pred začetkom vadbe potreben posvet z zdravnikom, ' +
        'tako bo začetek varen in prilagojen tebi. Ko ti zdravnik vadbo odobri, to označi v Zdravstvenem profilu in ' +
        'Runko ti sestavi načrt.',
      bmi40:
        'Pri tvoji telesni teži je tek za sklepe in kite zaenkrat prevelika obremenitev, zato je to načrt hoje, ne teka. ' +
        'Posvetuj se z osebnim zdravnikom; ko lahko 45-60 minut hodiš brez bolečin in ti zdravnik tek odobri (označi to ' +
        'v Zdravstvenem profilu), ti Runko pripravi postopen prehod na hojo-tek. Hojo lahko dopolniš s kolesarjenjem, ' +
        'plavanjem ali tekom v vodi.',
      caesareanWait: (weeks) =>
        `Po carskem rezu je privzeti začetek teka 16. teden po porodu (najprej 12., z zdravniškim dovoljenjem in zaceljeno brazgotino). Počakaj še približno ${weeks} ${weeks === 1 ? 'teden' : 'tednov'}, hodi in krepi medenično dno; potem ti Runko sestavi načrt.`,
      severeTear:
        'Po poškodbi presredka 3. ali 4. stopnje je pred tekom potreben pregled pri fizioterapevtu za medenično dno. Ko ti tek odobri, to označi v Zdravstvenem profilu in Runko ti sestavi načrt.',
      pelvicFloor:
        'Uhajanje urina, teža ali pritisk v mednožju ob teku so znak, da medenično dno še ni pripravljeno. Zaustavi tek in obišči fizioterapevta za medenično dno; ko ti tek odobri, ti Runko sestavi previden načrt.',
      pelvicFloorTraining:
        'Prvo leto po porodu vsak dan dodaj vaje za mišice medeničnega dna (3 serije po 8-12 stiskov).',
      caesareanUnknown:
        'Če je bil porod s carskim rezom, je privzeti začetek teka 16. teden po porodu; to lahko označiš v Zdravstvenem profilu.',
      fewDays:
        'Že 1-2 teka na teden sta povezana z bistveno manjšim tveganjem za zgodnjo smrt kot brez teka. Na proste dni dodaj 30-45 minut kolesarjenja, plavanja ali hitre hoje.',
      knownConditionActive:
        'Zaradi znane bolezni načrt ne vsebuje trdih treningov, dokler ti jih zdravnik ne odobri (označi v Zdravstvenem profilu).',
      bmi35: 'Pred začetkom teka priporočamo pregled pri osebnem zdravniku. Načrt je previden, s hojo kot delom treninga.',
      ultraLimited:
        'Ultramaratoni in trail so v Runku zaenkrat omejeno podprti: načrt je zgrajen po pravilih za cestne teke, brez ' +
        'posebnosti vzponov, spustov in zelo dolgih tekov.',
    },
    alternative: {
      shorter: (goal) => goal,
      later: (goal) => goal,
      more_days: (goal, days) => `${goal}, če lahko tečeš vsaj ${days}-krat na teden`,
      no_event: 'najprej začetni program hoje-teka, tekma pa ob naslednji priložnosti',
    },
  },

  // -------------------------------------------------------------------------
  // Goal blocks — a plan for a runner with a goal instead of a race
  // (core/planning/goals.js). No text here ever names a weight or a calorie
  // figure: the "teza" goal is measured in sessions done, nothing else.
  // -------------------------------------------------------------------------
  goals: {
    aimTitle: 'Na kaj se pripravljaš?',
    aimSubtitle: 'Izberi, kar ti je bližje. Kasneje lahko izbereš drugače.',
    aimRace: 'Tekma',
    aimRaceDesc: 'Imam razdaljo in običajno datum.',
    aimGoal: 'Samo tečem, imam svoj cilj',
    aimGoalDesc: 'Brez tekme: izboljšati želim nekaj določenega.',

    mainTitle: 'Kaj želiš izboljšati?',
    mainSubtitle: 'Izberi en glavni cilj. Načrt je zgrajen okoli njega.',
    secondaryTitle: 'Še kaj drugega? (neobvezno)',
    secondaryHint: 'Glavni cilj ima vedno prednost.',
    noSecondary: 'Brez drugega cilja',

    blockTitle: 'Kako dolg naj bo blok?',
    blockSubtitle: 'Po koncu bloka se odločiš, kako naprej.',
    blockWeeks: (n) => `${n} ${slPlural(n, ['teden', 'tedna', 'tedni', 'tednov'])}`,
    blockHints: { 4: 'Kratek začetek', 8: 'Za večino', 12: 'Za trajnejšo spremembo' },

    items: {
      kondicija: {
        label: 'Kondicija',
        desc: 'Teči dlje brez ustavljanja',
        intro:
          'Dolgi tek je ključni trening tedna in počasi raste. Napredek merimo z najdaljšim neprekinjenim tekom.',
        priorities: [
          'dolgi tek kot ključni trening tedna',
          'postopen porast neprekinjenega teka',
          'večinoma lahkoten tempo',
          'lažji teden vsak 3. ali 4. teden',
        ],
      },
      hitrost: {
        label: 'Hitrost',
        desc: 'Hitrejših 5 km',
        intro:
          'Prvi in zadnji teden opraviš preizkus na 5 km, vmes pa te hitrejši tek gradi v okviru tvoje ravni.',
        priorities: [
          'dva preizkusa na 5 km: prvi in zadnji teden',
          'ena do dve kakovostni vadbi na teden, glede na tvojo raven',
          'pragovni tempo, intervali in kratke ponovitve',
          'večina teka ostane lahkotna',
        ],
      },
      zdravje: {
        label: 'Zdravje',
        desc: 'Zdravje in dobro počutje',
        intro: 'Večina teka je lahkotna (cone 1-2), rednost je pomembnejša od hitrosti.',
        priorities: [
          'rednost pred hitrostjo',
          'lahkoten tek v conah 1-2',
          'počasen porast obsega',
          'počitek je del načrta',
        ],
      },
      navada: {
        label: 'Navada',
        desc: 'Redno teči, brez pritiska',
        intro:
          'Načrt ima najmanj treningov, ki te še peljejo naprej. Izpuščen trening ni nikoli kazen: teden se ne spremeni.',
        priorities: [
          'najmanj treningov, ki še napredujejo',
          'izpuščen trening ni nikoli kazen',
          'lahkoten tek',
          'počasen, prizanesljiv porast',
        ],
      },
      glava: {
        label: 'Glava',
        desc: 'Manj stresa, boljše počutje',
        intro: 'Tek je lahkoten, v pogovornem tempu (cone 1-2): pomembno je, da ti po teku odleže.',
        priorities: [
          'lahkoten tek, ki sprosti',
          'pogovorni tempo (cone 1-2)',
          'rednost brez pritiska',
          'pospeški le po želji',
        ],
      },
      teza: {
        label: 'Teža',
        desc: 'Teža in kondicija',
        intro:
          'Načrt gradi lahkoten obseg in pogostost teka, brez intenzivnih treningov. Napredek merimo z opravljenimi treningi.',
        priorities: [
          'lahkoten obseg in pogostost',
          'brez naporov, ki bi te odvrnili',
          'večinoma lahkoten tek',
          'postopen porast obsega',
        ],
      },
      baza: {
        label: 'Osnova',
        desc: 'Osnova za tekmo kasneje',
        intro:
          'Z rednim, postopno rastočim lahkotnim tekom gradiš aerobno osnovo, ki jo po koncu bloka nadgradiš z načrtom za tekmo.',
        priorities: [
          'aerobna osnova',
          'postopna rast obsega in dolgega teka',
          'večinoma lahkoten tek',
          'na koncu blok pripravljen za priprave na tekmo',
        ],
      },
    },

    opening: (label, weeks) => `${label}: ${weeks}-tedenski blok brez tekme.`,
    secondary: (label) => `Drugi cilj: ${label} (glavni cilj ima prednost).`,
    adjustReasons: {
      teza_age: 'ta cilj ni na voljo mlajšim od 18 let',
      trial_conflict: 'preizkus na 5 km ne sodi k lahkotnemu glavnemu cilju',
      trial_not_running: 'najprej moraš zmoči teči',
      trial_no_intensity: 'zaradi previdnostnih pravil v načrtu zaenkrat ni trdih tekov',
      trial_not_ready: 'preizkus zahteva, da že tečeš vsaj 5 km naenkrat in približno 17-20 km na teden',
      trial_placement: 'tvoj teden preizkusa ne prenese znotraj varnih omejitev',
    },
    adjustText: (from, to, reason) =>
      to
        ? `Glavni cilj «${from}» je zamenjan s ciljem «${to}»: ${reason}.`
        : `Cilj «${from}» ni del načrta: ${reason}.`,

    // Dashboard
    progressTitle: 'Napredek v bloku',
    blockWeek: (n, total) => `Teden ${n} od ${total}`,
    trial: {
      title: 'Preizkus na 5 km',
      first: 'Prvi preizkus',
      last: 'Zadnji preizkus',
      notYet: 'še ni vpisan',
      logIt: 'Vpiši čas',
      planned: (week) => `V ${week}. tednu`,
      change: (faster, diff) => (faster ? `${diff} hitreje` : `${diff} počasneje`),
      same: 'Enako kot na začetku',
    },
    longest: {
      title: 'Najdaljši tek brez ustavljanja',
      minutes: (m) => `${m} min`,
      start: (m) => `na začetku ${m} min`,
      target: (m) => `cilj bloka okoli ${m} min`,
      none: 'Prvi tek te še čaka.',
    },
    completion: {
      title: 'Opravljeni treningi',
      of: (done, planned) => `${done} od ${planned}`,
      none: 'Prvi trening te še čaka.',
    },

    // End of the block
    endTitle: 'Zadnji teden bloka',
    endSummaryTitle: 'Kako je šlo',
    summary: {
      trialBoth: (a, b, change) => `5 km: na začetku ${a}, zdaj ${b} (${change}).`,
      trialFirstOnly: (a) => `Prvi preizkus na 5 km: ${a}. Zadnji še čaka.`,
      trialNone: 'Preizkusa na 5 km še nista vpisana.',
      longest: (start, best) => `Najdaljši tek brez ustavljanja: na začetku ${start} min, zdaj ${best} min.`,
      longestNow: (best) => `Najdaljši tek brez ustavljanja: ${best} min.`,
      completion: (done, planned, pct) => `Opravljenih je ${done} od ${planned} načrtovanih treningov (${pct} %).`,
      completionNone: 'V tem bloku še ni vpisanega treninga.',
      ready: (km) => `Osnova je dovolj za začetek priprav na ${String(km).replace('.', ',')} km.`,
      notReady: 'Osnova še raste: nov blok osnove je pameten korak.',
    },
    raceEnd: {
      title: 'Načrt za tekmo je končan',
      summary: (runs, km) => `V tem načrtu imaš vpisanih ${runs} ${slPlural(runs, ['tek', 'teka', 'teke', 'tekov'])}, skupaj ${String(km).replace('.', ',')} km.`,
      recover: 'Lahki tedni po tekmi',
      recoverHint: '4 tedni lahkega teka brez pritiska, potem nov cilj.',
    },
    next: {
      title: 'Kako naprej?',
      repeat: 'Ponovi cilj s težjim blokom',
      repeatHint: 'Isti cilj, malo več, začneš tam, kjer si zdaj.',
      switch: 'Zamenjaj cilj',
      switchHint: 'Izbereš nekaj drugega, kar želiš izboljšati.',
      race: 'Začni načrt za tekmo',
      raceHint: 'Izbereš razdaljo in datum.',
    },
    logMinutes: 'min',
    logSeconds: 's',
    logTrialHint: 'Vpiši čas na sekundo natančno.',
  },

  // -------------------------------------------------------------------------
  // Settings
  // -------------------------------------------------------------------------
  settings: {
    title: 'Nastavitve',
    generalGoal: 'Splošna kondicija',
    editProfile: 'Uredi',
    editProfileHint: 'Cilj in dneve za trening spremeniš z novim načrtom. Teže AI trener ne prejme.',
    profile: 'Profil',
    name: 'Ime',
    email: 'E-pošta',
    age: 'Starost',
    weight: 'Teža',
    level: 'Raven',
    goal: 'Cilj',
    maxHr: 'Ocenjen maks. utrip',
    levels: { beginner: 'Začenjam', intermediate: 'Tečem redno', advanced: 'Treniram za rezultat' },

    memoryTitle: 'Kaj si trener zapomni',
    memoryBody:
      'Pobrano iz tvojih pogovorov s trenerjem, da ti ni treba dvakrat razlagati iste stvari. Izbriši, kar ne drži več.',
    memoryEmpty: 'Zaenkrat nič. Ko trenerju poveš kaj pomembnega, na primer o urniku ali poškodbi, se pojavi tukaj.',
    forget: 'Pozabi to',
    memoryCategories: {
      injury: 'poškodba',
      schedule: 'urnik',
      preference: 'preference',
      life_context: 'življenje',
      goal_change: 'sprememba cilja',
    },

    health: {
      title: 'Zdravstveni profil',
      body: 'Neobvezno. Pomaga, da je načrt varen in prilagojen tebi, npr. srčni utrip za ženske, previdnejši začetek ali vrnitev po porodu.',
      get consent() {
        return 'Podatki o zdravju so posebna vrsta osebnih podatkov. Če nadaljuješ, se strinjaš, da jih Runko shrani in uporabi ' +
        'za sestavo tvojega načrta. Teh odgovorov ne pošiljamo ponudniku umetne inteligence. Kar trener potrebuje za ' +
        `svetovanje (starost, poročane poškodbe ali bolezni, tvoja sporočila), obdela ${AI_COMPANY()}, da ` +
        'sestavi odgovor. Podatkov ne prodajamo in jih ne uporabljamo za oglaševanje. Vsako vprašanje je neobvezno, ' +
        'privolitev pa lahko kadar koli prekličeš z izbrisom podatkov spodaj.'
      },
      // Shown instead of the form when the stored consent predates this text.
      consentUpdated: 'Besedilo privolitve smo posodobili. Preberi ga in ga potrdi, da lahko urejaš zdravstveni profil.',
      accept: 'Strinjam se, izpolni profil',
      optionalHint: 'Vsa polja so neobvezna. Kjer odgovora ni, načrt izbere previdnejšo možnost.',
      sex: 'Spol',
      sexOptions: [
        { value: 'female', label: 'Ženska' },
        { value: 'male', label: 'Moški' },
      ],
      height: 'Višina',
      cardiac:
        'Imaš med naporom bolečino ali pritisk v prsih, omotico ali omedlevico, nenavadno zadihanost ali razbijanje srca?',
      condition: 'Imaš znano bolezen srca, sladkorno bolezen ali bolezen ledvic?',
      clearance: 'Ti je zdravnik potrdil, da smeš teči in trenirati?',
      caesarean: 'Je bil porod s carskim rezom?',
      postpartumCleared:
        'Ti je zdravnik ali babica po porodu odobrila tek in so opravljeni testi obremenitve (npr. pri fizioterapevtu)?',
      pelvicFloor:
        'Ali med tekom ali po njem občutiš uhajanje urina, pritisk ali težo v mednožju ali bolečino v mednožju?',
      severeTear: 'Je bila pri porodu poškodba presredka 3. ali 4. stopnje?',
      heightGain: 'Koliko centimetrov znaša tvoja rast v zadnjih 3 mesecih?',
      marathons: 'Koliko maratonov je že za tabo?',
      openNew: 'Izpolni zdravstveni profil',
      openEdit: 'Uredi zdravstveni profil',
      save: 'Shrani',
      saved: 'Shranjeno. Upoštevano bo pri naslednjem načrtu.',
      deleteAll: 'Izbriši vse zdravstvene podatke (tudi varnostne odgovore)',
      deleted: 'Zdravstveni podatki so izbrisani.',
    },

    account: {
      title: 'Račun',
      changePassword: 'Spremeni geslo',
      currentPassword: 'Trenutno geslo',
      newPassword: 'Novo geslo',
      confirmPassword: 'Ponovi novo geslo',
      save: 'Shrani novo geslo',
      passwordChanged: 'Geslo je spremenjeno. Na drugih napravah se bo treba prijaviti znova.',
      forgot: 'Trenutnega gesla se ne spomniš? Odjavi se in na prijavi izberi »Pozabljeno geslo?«.',
    },

    planTitle: 'Načrt treninga',
    planBody:
      'Se je cilj spremenil ali se vračaš po premoru? Sestavi načrt na novo, trener začne od tvojih zadnjih tekov.',
    createNewPlan: 'Sestavi nov načrt',

    subscription: 'Naročnina',
    premiumActive: 'aktivna',
    trial: 'Preizkus',
    trialDaysLeft: (n) => `Še ${n} dni`,
    subscribeEarly: 'Naroči se že zdaj, kmalu',
    trialEnded:
      'Preizkus se je iztekel. Na brezplačnem paketu si: ročno vpisovanje in trenutni načrt.',
    upgrade: 'Nadgradi na Premium',


    signOut: 'Odjava',
    version: 'Runko v0.1.0',
  },

  // -------------------------------------------------------------------------
  // Paywall
  // -------------------------------------------------------------------------
  paywall: {
    title: 'Tvoj brezplačni preizkus se je iztekel',
    body: (feature, plan) => `${feature} je del paketa ${plan}. Obdrži trenerja ob sebi.`,
    featureChat: 'AI trener',
    featureDefault: 'Ta funkcija',
    subscribe: 'Naroči se, kmalu',
    freeNote: 'Na brezplačnem paketu obdržiš ročno vpisovanje in trenutni načrt.',
    // Shown where a premium feature is quietly absent, so the free tier reads
    // as a deliberate tier rather than as something that failed.
    ended: 'Preizkus se je iztekel, poglej Premium',
    thoughtOfDay: 'Misel dneva',
    dashboardLocked: 'Dnevno sporočilo trenerja je del paketa Premium.',
    logLocked: 'Odziv trenerja in samodejno prilagajanje načrta sta del paketa Premium.',
    planLocked:
      'Načrt je izračunan posebej zate, opisi tednov pa so standardni. S Premium jih napiše trener.',
  },

  // -------------------------------------------------------------------------
  // "Poškodba / bolezen" (core/health-break.js)
  // -------------------------------------------------------------------------
  healthBreak: {
    button: 'Poškodba, bolezen ali dopust',
    title: 'Premor od teka',
    intro: 'Načrt se takoj prilagodi: najprej počitek, nato postopna vrnitev z lahkotnimi teki.',
    whatLabel: 'Kaj se je zgodilo?',
    kinds: { injury: 'Poškodba', illness: 'Bolezen', other: 'Dopust ali drugo' },
    daysLabel: 'Koliko dni ne bo treninga?',
    daysUnit: (n) => slPlural(n, ['dan', 'dneva', 'dnevi', 'dni']),
    fewer: 'Manj dni',
    more: 'Več dni',
    strongPain: 'Bolečina je močna',
    confirm: 'Prilagodi načrt',
    saving: 'Prilagajam …',
    close: 'V redu',
    done: (restUntil, returnUntil) =>
      `Načrt je prilagojen: počitek do ${restUntil}, nato postopna vrnitev z lahkotnimi teki do ${returnUntil}.`,
    activeTitle: { injury: 'Okrevanje po poškodbi', illness: 'Okrevanje po bolezni', other: 'Premor' },
    resting: (date) => `Počitek do ${date}. Potem začneš z lahkotnimi teki.`,
    returning: (date) => `Postopna vrnitev do ${date}: samo lahkotni teki, ki se počasi daljšajo.`,
    doctor:
      'Ker gre za daljši premor ali močno bolečino, se pred ponovnim tekom posvetuj z zdravnikom. Načrt bo počakal nate.',
    doctorInjury:
      'Ker gre za daljši premor ali močno bolečino, se pred ponovnim tekom posvetuj z zdravnikom ali fizioterapevtom. Načrt bo počakal nate.',
    raceAtRisk: 'Tekma je v obdobju počitka ali vrnitve. Ali jo teči, se pogovori s trenerjem v klepetu.',
    undo: 'Razveljavi',
  },

  // -------------------------------------------------------------------------
  // Weekly progress review (Pro and trial)
  // -------------------------------------------------------------------------
  review: {
    title: 'Tedenski pregled',
    lastWeek: 'Pretekli teden',
    done: (done, planned, doneKm, plannedKm) =>
      // A new plan starts this week: last week has nothing left to compare with.
      planned
        ? `Opravljenih ${done} od ${planned} treningov, ${kmSl(doneKm)} od ${kmSl(plannedKm)} km.`
        : `${done} ${slPlural(done, ['tek', 'teka', 'teki', 'tekov'])}, ${kmSl(doneKm)} km.`,
    writing: 'Trener pripravlja pregled preteklega tedna …',
    focus: 'Naloga za ta teden:',
    teaser:
      'Vsak teden: koliko načrta je opravljenega, kaj je šlo dobro in ena naloga za nov teden. Na voljo s paketom Pro.',
    upgrade: 'Paket zamenjaš v Nastavitvah',
  },

  // -------------------------------------------------------------------------
  // Paid plans: Start / Pro, Stripe
  // -------------------------------------------------------------------------
  billing: {
    tiers: { trial: 'Preizkus', start: 'Start', pro: 'Pro', creator: 'Ustvarjalec', none: 'Brez paketa' },
    intervals: { month: 'mesečno', year: 'letno' },
    sectionTitle: 'Naročnina',
    comped: 'Paket Pro, brezplačen dostop (testni račun).',
    creator: 'Račun ustvarjalca: vse funkcije, brez omejitev.',
    trialUntil: (date, next) =>
      next ? `Brezplačni preizkus do ${date}. Nato se začne paket ${next}.` : `Brezplačni preizkus do ${date}.`,
    renews: (date) => `Naslednje plačilo ${date}.`,
    endsOn: (date) => `Naročnina je preklicana. Dostop ostane do ${date}.`,
    paymentFailed: 'Zadnje plačilo ni uspelo. Posodobi kartico, da obdržiš dostop.',
    manage: 'Upravljaj naročnino',
    manageHint: 'Zamenjava paketa, preklic, kartica in računi.',
    choosePlan: 'Izberi paket',
    opening: 'Odpiram …',
    confirming: 'Potrjujem naročnino …',
    limits: {
      chatLeft: (n) => `Danes še ${n} ${slPlural(n, ['sporočilo', 'sporočili', 'sporočila', 'sporočil'])} trenerju.`,
      chatDone: 'Današnja sporočila trenerju so porabljena. Nova so na voljo od polnoči.',
      chatMoreOnPro: 'S paketom Pro imaš 50 sporočil na dan. Paket zamenjaš v Nastavitvah pod Naročnina.',
      planNext: (date) => `Nov načrt lahko sestaviš ${date}.`,
      planTrial: 'Med preizkusom lahko sestaviš en načrt. Ko se naročnina začne, lahko sestaviš novega.',
      planFairUse: 'Danes je nastalo že veliko načrtov. Novega lahko sestaviš jutri.',
      planMoreOnPro: 'S paketom Pro lahko nov načrt sestaviš kadarkoli.',
      planLimitTitle: 'Nov načrt še ni na voljo',
      planLimitBack: 'Nazaj',
    },
    // While payments are off (PAYMENTS_ENABLED): shown instead of the paywall.
    comingSoon: {
      titleEnded: 'Tvoj brezplačni mesec se je iztekel',
      title: 'Plačljiva paketa prihajata kmalu',
      body: 'Paketa Start in Pro bosta na voljo kmalu. Do takrat se nič ne zaračuna in ti ni treba narediti ničesar.',
      data: 'Tvoji podatki so shranjeni: načrt, treningi in pogovori s trenerjem. Ko bo naročnina na voljo, je vse spet tukaj.',
      endedOn: (date) => `Preizkus se je končal ${date}.`,
      next: 'Ko bosta paketa na voljo, ob prijavi izbereš enega in nadaljuješ, kjer je načrt obstal. Medtem lahko izvoziš svoje podatke ali izbrišeš račun.',
    },
    paywall: {
      titleNew: 'Izberi svoj paket',
      titleEnded: 'Tvoj dostop se je iztekel',
      titlePayment: 'Plačilo ni uspelo',
      titleChoose: 'Izberi paket',
      bodyNew:
        'Najprej 14 dni brezplačno, z vsemi funkcijami paketa Pro. Potem nadaljuješ s paketom, ki ga izbereš zdaj.',
      bodyEnded: 'Tvoji podatki so shranjeni: načrt, treningi in pogovori. Ko izbereš paket, je vse spet tukaj.',
      bodyPayment:
        'Zadnjega plačila ni bilo mogoče izvesti, zato je dostop zaprt. Posodobi kartico in vse bo spet tukaj, tudi tvoji podatki.',
      updatePayment: 'Posodobi plačilo',
      checkoutCancelled: 'Plačilo ni bilo zaključeno. Paket lahko izbereš znova.',
      intervalLabel: 'Način plačila',
      yearly: 'Letno',
      monthly: 'Mesečno',
      billedYearly: (amount) => `Plačilo ${amount}`,
      billedMonthly: 'Plačilo vsak mesec',
      startTrial: 'Začni 14 dni brezplačno',
      choose: (name) => `Izberi ${name}`,
      noTrialLine: 'Brezplačni preizkus je že bil izkoriščen, zato se plačilo izvede takoj. Prekličeš lahko kadarkoli.',
      promoHint: 'Imaš kodo ustanovnega člana? Vpišeš jo v naslednjem koraku, pri plačilu.',
    },
  },

  // -------------------------------------------------------------------------
  // Terms, privacy, age (core/legal.js). The two documents are DRAFTS.
  // -------------------------------------------------------------------------
  legal: {
    terms: 'Pogoji uporabe',
    privacy: 'Politika zasebnosti',
    signupConsentPrefix: 'Imam 15 let ali več in sprejemam ',
    signupConsentAnd: ' ter ',
    termsAccepted: 'Pogoje uporabe',
    privacyAccepted: 'Politiko zasebnosti',
    signupConsentSuffix: '.',
    signupConsentRequired: 'Za registracijo potrdi, da imaš 15 let ali več in da sprejemaš pogoje in politiko zasebnosti.',
    draftBadge: 'OSNUTEK, v pravnem pregledu',
    draftNote: 'To besedilo je osnutek in še ni pravno pregledano. Pred javnim zagonom ga bo pregledal pravnik.',
    updated: (date) => `Različica z dne ${date}`,
    back: 'Nazaj',
    // Shown to a signed-in runner whose accepted version is not the current one.
    gateTitle: 'Posodobili smo pogoje',
    get gateBody() {
      return 'Preden nadaljuješ, preberi posodobljene pogoje uporabe in politiko zasebnosti. ' +
        (aiProvider() === DEFAULT_PROVIDER
          ? 'Novo so opomniki, ki jih vklopiš po želji, in štetje uporabe, ki ga lahko izklopiš v Nastavitvah. '
          : 'Novo je, kdo sestavlja odgovore trenerja. ') +
        'Na kratko: kar trener potrebuje za svetovanje (starost, poročane poškodbe ali bolezni, tvoji teki in sporočila), ' +
        `obdela ${AI_COMPANY()}, da sestavi odgovor. Tvojih podatkov ne prodajamo in jih ne uporabljamo za oglaševanje. Telesne ` +
        'teže AI ne prejme.'
    },
    gateAccept: 'Sprejmem',
    gateFailed: 'Shranjevanje ni uspelo. Preveri povezavo in poskusi znova.',
    // Under 15: nothing is saved. The account (e-mail only) can be deleted here.
    underAgeTitle: 'Runko je za tekače od 15. leta naprej',
    underAgeBody:
      'Žal ti še ne moremo sestaviti načrta. Tvojih odgovorov nismo shranili. Račun lahko izbrišeš tukaj; ko dopolniš 15 let, ' +
      'se lahko registriraš znova.',
    underAgeDelete: 'Izbriši račun',
    underAgeSignOut: 'Odjava',
    underAgeError: 'Runko je za tekače od 15. leta naprej. Podatkov nismo shranili.',
    // One line under the chat and in the injury dialog (S3).
    get aiNotice() { return `Sporočila obdela ${providerInfo().name}, naš ponudnik umetne inteligence. Ne prodajamo jih in ne uporabljamo za oglase.` },
    get injuryNotice() { return `Trener bo pri odgovorih upošteval to poročilo, zato ga obdela ${providerInfo().name}, naš ponudnik umetne inteligence. Ne prodajamo ga in ne uporabljamo za oglase.` },
    // Draft documents: [heading, paragraph, paragraph…] per section.
    get privacyDoc() { return [
      ['Kdo smo', `Upravljavec osebnih podatkov je ${operatorLine()}. Za vprašanja o zasebnosti nam piši na ${supportContact()}.`],
      ['Katere podatke zbiramo', 'E-naslov in geslo (geslo hrani Supabase v zgoščeni obliki). Podatke iz uvoda: ime, starost, neobvezno telesna teža, cilj, izkušnje, dneve za trening in zapiske za trenerja. Varnostne odgovore (nosečnost ali porod, bolečina v mirovanju, poškodba v zadnjem letu, premor). Neobvezni zdravstveni profil. Vpisane teke, načrt treningov, pogovor s trenerjem in dejstva, ki si jih trener zapomni. Poročila o poškodbi, bolezni ali drugem premoru. Pri vprašanju »Kako so danes noge?« odgovora ne shranimo v bazo, ostane v tvojem brskalniku; shranimo le, da je bil dan potrjen ali da je bil namesto treninga počitek. Če vklopiš opomnike: izbrano uro, vrste opomnikov, časovni pas, zadnji dan uporabe in naslov, na katerega brskalnik sprejema obvestila. Štetje uporabe: na kateri dan je bila aplikacija odprta in kateri njeni deli so bili uporabljeni, brez vsebine, naprave in podatkov o zdravju. Tehnične zapise o uporabi AI (čas in vrsta klica) za omejitve porabe. Če v aplikaciji za telefon prijaviš odgovor trenerja: ta odgovor, kje je bil prikazan, razlog, tvoj neobvezni opis in čas prijave.'],
      ['Zakaj in na kateri podlagi', 'Za izvajanje storitve, ki si jo naročil (sestava načrta, trener, beleženje tekov): pogodba. Podatke o zdravju obdelujemo samo na podlagi tvoje izrecne privolitve, ki jo lahko kadar koli prekličeš z izbrisom podatkov v Nastavitvah. Opomnike pošiljamo na podlagi tvoje privolitve, ki jo prekličeš z izklopom. Zapise o porabi AI hranimo zaradi zakonitega interesa (preprečevanje zlorab), štetje uporabe pa zaradi zakonitega interesa (izboljšanje aplikacije). Prijave odgovorov trenerja pregledamo zaradi zakonitega interesa (varnost in kakovost odgovorov). Če je v prijavljenem odgovoru ali opisu podatek o zdravju, ga obdelamo na podlagi privolitve, ki jo daš s pošiljanjem prijave. Štetju lahko ugovarjaš z enim klikom v Nastavitvah, s čimer izbrišemo tudi dosedanje zapise.'],
      ['Umetna inteligenca', `Odgovore trenerja in besedilo načrta sestavi jezikovni model ponudnika ${providerInfo().by}. Pri pogovoru mu pošljemo, kar trener potrebuje za odgovor: ime, starost, cilj, načrt, zadnje teke, sporočila, dejstva, ki si jih trener zapomni (tudi poročane poškodbe) in morebitno poročilo o poškodbi ali bolezni. Telesne teže, varnostnih odgovorov in zdravstvenega profila mu ne pošiljamo. Pri sestavi načrta mu ne pošiljamo podatkov o zdravju. Podatkov ne prodajamo in jih ne uporabljamo za oglaševanje.`],
      ['Obdelovalci', `Supabase (gostovanje baze in prijava, EU), Vercel (gostovanje spletne aplikacije), ${providerInfo().processor}. Ko bodo vklopljena plačila: Stripe (plačila). Ko bo vklopljeno pošiljanje e-pošte: Resend (sistemska sporočila). Če vklopiš opomnike, jih dostavi storitev tvojega brskalnika (Google, Apple, Mozilla ali Microsoft); vsebina je šifrirana in je ta storitev ne more prebrati.`],
      ['Koliko časa hranimo', 'Dokler imaš račun. Ko račun izbrišeš, takoj izbrišemo račun in vse podatke, povezane z njim. Zapise o porabi AI hranimo največ 90 dni, štetje uporabe in prijave odgovorov trenerja največ 13 mesecev.'],
      ['Tvoje pravice', 'Pravica do dostopa in prenosljivosti (Nastavitve › Izvozi podatke), popravka, izbrisa (Nastavitve › Izbriši račun), omejitve obdelave, ugovora in preklica privolitve. Pritožbo lahko vložiš pri Informacijskem pooblaščencu RS (www.ip-rs.si).'],
      ['Mladoletni', 'Runko je namenjen osebam, starim 15 let ali več. Za mlajše ne shranimo nobenih podatkov.'],
      ['Aplikacija za telefon', 'V aplikaciji za iPhone in Android veljajo ista pravila. Opomniki nastanejo na telefonu in jih ne pošilja naš strežnik. Na telefonu hranimo prijavo, osnutek uvoda, zadnji naloženi načrt in teke za ogled brez povezave ter drobne zapiske za prikaz. Ob odjavi jih izbrišemo. Podatke ponudniku umetne inteligence pošljemo šele, ko to v aplikaciji dovoliš, dovoljenje pa lahko prekličeš v Nastavitvah. Prijava odgovora trenerja gre v našo bazo, ne ponudniku umetne inteligence. Aplikacija ne uporablja lokacije, stikov, kamere ali oglasnega identifikatorja.'],
      ['Piškotki', 'Ne uporabljamo piškotkov za analitiko ali oglaševanje. V brskalniku hranimo le prijavo, osnutek uvoda in drobne zapiske za prikaz (na primer današnji odgovor o nogah).'],
    ] },
    termsDoc: [
      ['O storitvi', `Runko je spletna aplikacija, ki sestavi tekaški načrt in ponuja AI trenerja za pogovor o teku. Upravljavec je ${operatorLine()}.`],
      ['Pogoji za uporabo', 'Uporabljaš jo lahko, če si star 15 let ali več. Za varnost svojega gesla skrbiš sam.'],
      ['Ni zdravniški nasvet', 'Runko ne nadomešča zdravnika ali fizioterapevta. Ob bolečini, poškodbi, bolezni, nosečnosti ali kronični bolezni se posvetuj z zdravnikom. Če kljub opozorilu izbereš cilj, ki ga Runko ne šteje za varnega v razpoložljivem času, to storiš na lastno odgovornost; načrt kljub temu ohrani vse varnostne omejitve.'],
      ['AI trener', 'Odgovore sestavi umetna inteligenca in so lahko napačni ali nepopolni. Preveri jih s svojo presojo.'],
      ['Preizkus in plačila', 'Novi računi dobijo brezplačen preizkus brez kartice. Plačljivi paketi in njihovi pogoji bodo objavljeni, preden bodo na voljo.'],
      ['Poštena uporaba', 'Storitve ne uporabljaj za namene, ki niso povezani s tekom, in je ne poskušaj obiti ali preobremeniti. Ob zlorabi lahko račun omejimo ali ukinemo.'],
      ['Odgovornost', 'Storitev nudimo takšno, kot je. V obsegu, ki ga dovoljuje zakon, ne odgovarjamo za škodo zaradi uporabe načrta ali nasvetov.'],
      ['Odpoved', 'Račun lahko kadar koli izbrišeš v Nastavitvah. S tem izbrišemo vse tvoje podatke.'],
      ['Spremembe', 'Ob spremembi pogojev te bomo ob naslednji prijavi prosili, da jih znova sprejmeš.'],
      ['Pravo', 'Velja pravo Republike Slovenije.'],
    ],
  },

  // -------------------------------------------------------------------------
  // Account: export and deletion (core/account.js, delete-account function)
  // -------------------------------------------------------------------------
  account: {
    sectionTitle: 'Tvoji podatki',
    legalLinks: 'Pravno',
    contact: (email) => `Vprašanja ali težave: ${email}`,
    signOutEverywhere: 'Odjavi me na vseh napravah',
    signOutEverywhereFailed: 'Odjava na vseh napravah ni uspela. Preveri povezavo in poskusi znova.',
    exportTitle: 'Izvozi podatke',
    exportBody: 'Prenesi vse, kar hranimo o tebi (profil, načrt, teki, pogovor, spomin trenerja, zdravstveni podatki, prijave odgovorov), v eni datoteki JSON.',
    exportButton: 'Prenesi moje podatke',
    exporting: 'Pripravljam…',
    deleteTitle: 'Izbriši račun',
    deleteBody: 'Takoj in dokončno izbriše račun in vse podatke: profil, načrt, teke, pogovor, spomin trenerja in zdravstvene podatke. Tega ni mogoče razveljaviti.',
    deleteButton: 'Izbriši račun',
    deleteConfirmTitle: 'Res želiš izbrisati račun?',
    deleteConfirmBody: 'Za potrditev vpiši geslo. Vse bo izbrisano takoj.',
    deleteConfirmButton: 'Izbriši za vedno',
    deleting: 'Brišem…',
    deleted: 'Račun je izbrisan.',
  },

  // -------------------------------------------------------------------------
  // Run history (/teki), edit and delete a logged run (AUDIT F1, F2)
  // -------------------------------------------------------------------------
  history: {
    title: 'Moji teki',
    link: 'Vsi teki',
    empty: 'Še ni vpisanih tekov. Vpiši prvega, pa se bo pokazal tukaj.',
    weekOf: (date) => `Teden od ${date}`,
    weekTotals: (km, runs) => `${String(km).replace('.', ',')} km, ${runs} ${slPlural(runs, ['tek', 'teka', 'teki', 'tekov'])}`,
    missed: 'Izpuščen trening',
    pace: (p) => `${p}/km`,
    edit: 'Uredi',
    save: 'Shrani spremembe',
    saving: 'Shranjujem…',
    delete: 'Izbriši tek',
    deleteTitle: 'Izbrišem ta tek?',
    deleteBody: 'Tek bo izbrisan iz zgodovine in iz izračunov napredka. Tega ni mogoče razveljaviti.',
    deleteConfirm: 'Izbriši',
    deleted: 'Tek je izbrisan.',
    saved: 'Spremembe so shranjene.',
    loadMore: 'Pokaži starejše',
  },

  // -------------------------------------------------------------------------
  // Errors and system messages
  // -------------------------------------------------------------------------
  errors: {
    renderFailed: 'Nekaj se je zalomilo pri prikazu te strani. Tvoji podatki so varni. Poskusi znova.',
    backHome: 'Na začetno stran',
    aiQuota:
      'Trener ima zdaj preveč vprašanj hkrati. Počakaj minuto in poskusi znova.',
    aiUsedUp:
      'Trener je za zdaj porabil vse odgovore. Poskusi znova čez nekaj ur. Načrt in vpis tekov ta čas delujeta kot vedno.',
    aiGeneric: 'Trenerja trenutno ni bilo mogoče doseči. Preveri povezavo in poskusi čez trenutek.',
    aiSignedOut: 'Za pogovor s trenerjem se je treba prijaviti.',
    // Fallback only: the proxy's own 402 message is shown when it arrives.
    aiNotPremium: 'Tvoj brezplačni preizkus se je iztekel. AI trener je del paketa Premium.',
    supabaseMissing:
      'Supabase ni nastavljen. Kopiraj .env.example v .env in vpiši svoje ključe, nato znova zaženi strežnik.',
    sessionInvalid:
      'Tvoja seja ni več veljavna. Odjavi se, znova prijavi in poskusi še enkrat.',
    generic: 'Nekaj je šlo narobe. Poskusi znova.',
    duplicate: 'Ta zapis že obstaja.',
    invalidValue: 'Ena od vrednosti ni veljavna. Preveri vnos.',
    notAllowed: 'Za to dejanje nimaš dovoljenja.',
    network: 'Ni povezave s strežnikom. Preveri internet in poskusi znova.',
    linkFailed:
      'Profila še ni bilo mogoče povezati z računom. Odjavi se, znova prijavi in dokončaj uvod.',
  },

  // -------------------------------------------------------------------------
  // Subscription plan copy
  // -------------------------------------------------------------------------
  subscription: {
    planName: 'Runko Premium',
    price: '7,99 € / mesec',
    features: [
      'Neomejen pogovor z AI trenerjem',
      'Osebni tedenski načrti treninga',
      'Samodejno prilagajanje načrta',
      'Prednostni dostop do integracij',
    ],
    checkoutComingSoon:
      'Plačila so skoraj pripravljena! Stripe blagajna bo omogočena v eni prihodnjih posodobitev.',
  },

  // -------------------------------------------------------------------------
  // Mobile app only. No prices, no packages, no hint that access can be bought.
  // -------------------------------------------------------------------------
  mobile: {
    signupTitle: 'Ustvari račun',
    signupButton: 'Ustvari račun',
    signupNote: 'Potrebuješ samo e-naslov in geslo.',
    emailConfirmed: 'E-naslov je potrjen. Zdaj se lahko prijaviš.',
    showPassword: 'Pokaži geslo',
    hidePassword: 'Skrij geslo',
    offline: 'Ni povezave. Vidiš zadnji shranjeni načrt in teke.',
    offlineAccess: 'Ni povezave s strežnikom. Ko se povežeš, poskusi znova.',
    pullToRefresh: 'Osveži',
    close: 'Zapri',
    version: (v) => `Runko ${v}`,
    ended: {
      title: 'Dostop do Runka trenutno ni aktiven',
      body: 'Nič ni izbrisano. Načrt, teki in pogovori s trenerjem ostajajo shranjeni v tvojem računu.',
      data: 'Podatke lahko preneseš ali račun izbrišeš tudi zdaj.',
      check: 'Preveri znova',
    },
    planLimitTitle: 'Novega načrta zdaj ni mogoče sestaviti',
    planLimit: 'Trenutni načrt velja naprej, teke vpisuješ kot običajno.',
    planLimitNext: (date) => `Nov načrt lahko sestaviš ${date}. Trenutni do takrat velja naprej.`,
    notAvailable: 'To trenutno ni na voljo.',
    ai: {
      title: 'Trener uporablja umetno inteligenco',
      get intro() { return `Odgovore trenerja in opise treningov sestavi jezikovni model podjetja ${providerInfo().by}. Podatke mu pošljemo samo, če to dovoliš.` },
      sentTitle: 'Kar mu pošljemo',
      sent: [
        'Ime, starost, cilj, izkušnje in načrt.',
        'Zadnje teke z zapiski in oceno napora.',
        'Tvoja sporočila, zapiske za trenerja in dejstva, ki si jih trener zapomni.',
        'Poškodbo ali bolezen, ki jo vpišeš v aplikacijo ali omeniš trenerju.',
      ],
      notSentTitle: 'Česar mu ne pošljemo',
      notSent: 'E-naslova, telesne teže, varnostnih odgovorov iz uvoda in zdravstvenega profila.',
      use: 'Podatkov ne prodajamo in jih ne uporabljamo za oglaševanje.',
      without: 'Brez dovoljenja načrt, vpis tekov in opomniki delujejo. Pogovora s trenerjem in njegovih komentarjev ni.',
      allow: 'Dovolim',
      decline: 'Nadaljuj brez AI trenerja',
      change: 'Izbiro lahko kadar koli spremeniš v Nastavitvah.',
      failed: 'Izbire ni bilo mogoče shraniti. Preveri povezavo in poskusi znova.',
      off: 'AI trener je izklopljen.',
      offBody: 'Za pogovor s trenerjem moramo nekaj podatkov poslati ponudniku umetne inteligence. Najprej preberi, katerih.',
      read: 'Preberi in izberi',
      settingsTitle: 'AI trener',
      get settingsOn() { return `Trener sme uporabiti tvoje podatke za odgovore. Obdela jih ${providerInfo().by}.` },
      settingsOff: 'Tvojih podatkov ne pošiljamo ponudniku umetne inteligence.',
      turnOff: 'Prekliči dovoljenje',
    },
    report: {
      action: 'Prijavi odgovor',
      title: 'Kaj je narobe s tem odgovorom?',
      reasons: { harmful: 'Nevaren nasvet', offensive: 'Žaljiva ali neprimerna vsebina', wrong: 'Napačen podatek', other: 'Nekaj drugega' },
      comment: 'Dodaj opis (neobvezno)',
      body: 'Runko prejme ta odgovor, razlog in tvoj opis. Vprašanja in ostalega pogovora ne pošljemo.',
      send: 'Pošlji prijavo',
      hidden: 'Odgovor je skrit.',
      hide: 'Samo skrij odgovor',
      sentTitle: 'Prijava je poslana',
      sent: 'Hvala. Pregledali jo bomo, odgovor pa smo ti skrili.',
      failed: 'Prijave ni bilo mogoče poslati. Preveri povezavo in poskusi znova.',
      tooMany: 'Danes je bilo poslanih že veliko prijav. Poskusi znova jutri.',
    },
    reminders: {
      local: 'Opomniki nastanejo na tem telefonu. Izbrana ura velja samo zanj.',
      denied: 'Obvestila za Runko so v telefonu izklopljena.',
      openSettings: 'Odpri nastavitve telefona',
      unavailable: 'Obvestila v tem okolju ne delujejo.',
      isOn: (time) => `Vklopljeno. Opomnik pride ob ${time}.`,
    },
    health: 'Runko ni medicinski pripomoček in ne nadomešča zdravnika. Ob bolečini v prsih, omotici ali nenavadni zadihanosti prenehaj teči in poišči zdravniško pomoč.',
    ask: 'O bolečini ali bolezni se posvetuj z zdravnikom.',
    exportTitle: 'Izvoz podatkov Runko',
    contactTitle: 'Pomoč',
    contactMissing: 'Kontaktni naslov še ni nastavljen.',
    deleteBlocked: 'Račun ima še aktivno naročnino. Najprej jo prekliči v nastavitvah na spletu, nato lahko račun izbrišeš tudi tukaj.',
    exportReady: 'Datoteka je pripravljena.',
    exportFailed: 'Datoteke ni bilo mogoče pripraviti. Poskusi znova.',
    pickDate: 'Izberi datum',
    pickTime: 'Izberi uro',
    done: 'Končano',
  },

  // -------------------------------------------------------------------------
  // /izbris-racuna: the public page Google Play links to (pages/DeleteInfo.jsx)
  // -------------------------------------------------------------------------
  deletion: {
    title: 'Izbris računa Runko',
    intro: 'Račun v aplikaciji Runko in vse podatke v njem lahko izbrišeš kadar koli. Aplikacije na telefonu za to ne potrebuješ.',
    webTitle: 'Izbriši račun v brskalniku',
    webBody: 'Prijavi se in odpri Nastavitve. Na dnu strani izberi »Izbriši račun« in izbris potrdi z geslom.',
    signIn: 'Prijava',
    openSettings: 'Odpri Nastavitve',
    appTitle: 'Izbriši račun v aplikaciji',
    appBody: 'Odpri Nastavitve, izberi »Izbriši račun« in izbris potrdi z geslom.',
    forgotTitle: 'Če gesla nimaš več',
    forgotBody: 'Na strani za prijavo izberi »Pozabljeno geslo?« in nastavi novo. Potem lahko račun izbrišeš.',
    whatTitle: 'Kaj se izbriše',
    whatBody: 'Izbrišemo račun z e-naslovom, profil, načrt, vpisane teke, pogovor s trenerjem, njegove zapiske o tebi, zdravstvene podatke, premore, nastavitve opomnikov, prijave odgovorov in štetje uporabe. To se zgodi takoj in ga ni mogoče razveljaviti.',
    partTitle: 'Izbris samo dela podatkov',
    partBody: 'V Nastavitvah lahko brez izbrisa računa izbrišeš zdravstvene podatke, zapiske trenerja in štetje uporabe. Pogovor počistiš pri Trenerju, posamezen tek pa v seznamu tekov.',
    contact: (email) => `Če ti ne uspe, piši na ${email} z naslova, s katerim se prijavljaš.`,
  },
}

export default t
