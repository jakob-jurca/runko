# Kaj moraš narediti ti

Napisano za nekoga, ki ima iPhone in nima telefona Android. Koraki so po vrsti. Ukaze kopiraj v PowerShell. Vse, kar je v
`<oklepajih>`, zamenjaj s svojim. Ključev in gesel nikoli ne prilepi v pogovor.

**Pred oddajo ne vklopi `PAYMENTS_ENABLED`.** Dokler je izklopljen, vsak nov račun dobi mesec dostopa. Ko ga vklopiš, nov
račun iz aplikacije nima dostopa in vidi samo zaslon »Dostop do Runka trenutno ni aktiven«. S tem bi trgovini aplikacijo zavrnili.

## 1. Preizkusi aplikacijo na svojem iPhonu (brezplačno, brez računa Apple Developer)

1. Iz App Store namesti **Expo Go**.
2. Telefon in računalnik naj bosta v istem omrežju Wi-Fi.
3. Zaženi:

```powershell
cd D:\User\runko\mobile
npm run go
```

4. S kamero iPhona preberi kodo QR in odpri povezavo v Expo Go. Če se ne poveže, ustavi ukaz (Ctrl+C) in zaženi `npm run go -- --tunnel`.
5. Naredi preizkus iz `mobile/PHONE_TEST.md`. Tam piše, česa se v Expo Go ne da preveriti.

## 2. Podatki, ki manjkajo

1. Ustvari e-naslov za podporo.
2. Odpri `src/core/operator.js` in izpolni štiri vrstice: e-naslov, ime ali podjetje, naslov, matična številka (če je nimaš, `nima`).
   Od tam gredo v aplikacijo, na splet, v pogoje in v besedila za trgovini.
3. Pravnik naj pregleda pogoje in politiko zasebnosti, tudi besedilo o ponudniku umetne inteligence, in preveri pogodbe o
   obdelavi podatkov (Supabase in Groq ali Anthropic). Potem v `src/core/strings.js` izbriši vrstici `draftBadge` in `draftNote`.
4. Preveri, ali je vse vpisano:

```powershell
cd D:\User\runko\mobile
npm run check:release
npm run store:text
```

Prvi ukaz mora izpisati `Ready for a store build.` Drugi naredi izpolnjena besedila za trgovini v mapi `mobile/store-ready`.

## 3. Trener za preizkuševalce: Claude Haiku

Groq dovoli 100 zahtevkov na dan za vse skupaj, kar je za 20 ljudi premalo. Claude Haiku stane ocenjeno 3 do 7 USD na mesec.
Koda ustavi porabo pri 1 USD na dan.

1. Na https://platform.claude.com odpri račun, pod Billing kupi nekaj dobroimetja in nastavi mesečno mejo (na primer 10 USD).
2. Pod API keys naredi ključ.
3. V Supabase › Edge Functions › Secrets dodaj `ANTHROPIC_API_KEY` in ga prilepi tja, samo tja.
4. Šele nato dodaj `AI_PROVIDER` z vrednostjo `anthropic`. Od tega trenutka vsi uporabniki enkrat sprejmejo novo besedilo, ki
   imenuje Anthropic.
5. Trenerja vprašaj pet stvari in preberi slovenščino. Ta z novim modelom še ni bila preverjena.
6. Nazaj na Groq: izbriši `AI_PROVIDER`.

## 4. Supabase: povezave iz pošte

Authentication › URL Configuration › Redirect URLs, dodaj:

```
runko://reset-password
runko://auth
```

Obe obliki povezave za novo geslo delujeta. Če želiš varnejšo (poštni pregledovalniki je ne porabijo), v
Authentication › Emails › Reset password nastavi povezavo gumba na:

```
{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery
```

Vgrajeno pošiljanje pošte v Supabase dovoli le nekaj sporočil na uro. Pred javno objavo nastavi svoj SMTP.

## 5. Računa za trgovini

1. Apple Developer Program (letna naročnina): https://developer.apple.com/programs/
2. Google Play Console (enkratno plačilo): https://play.google.com/console

Google novim osebnim računom predpiše 14 dni testiranja z vsaj 12 ljudmi, ki imajo telefon Android. Mogoče bo ob odprtju računa
zahteval še potrditev s pravim telefonom (to ni potrjeno), zato prej poglej navodila v Play Console ali si telefon izposodi.
Če se ti ne mudi z Androidom, najprej izdaj aplikacijo za iPhone.

Ko imaš račun Apple, naredi pravo gradnjo za svoj iPhone. Z njo preveriš točke, ki jih Expo Go ne zmore:

```powershell
cd D:\User\runko\mobile
eas device:create
eas build --profile preview --platform ios
```

Naslov in javni ključ baze za okolje `production` (vrednosti sta v `D:\User\runko\.env`; skrivnih ključev sem ne vpisuj):

```powershell
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value "<naslov>" --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "<javni ključ>" --visibility sensitive
```

## 6. Gradnja za trgovini

```powershell
npm run check:release
eas build --profile production --platform all
```

Ključe za podpis naredi EAS. Varnostno kopijo Androidovega ključa preneseš z `eas credentials`.

## 7. Preizkuševalci

**Google Play**
1. Play Console › Create app: ime `Runko: tekaški načrt`, jezik slovenščina, App, Free.
2. Prvo datoteko `.aab` naložiš ročno: prenesi jo s strani gradnje na expo.dev in jo naloži v Testing › Internal testing.
3. Ko deluje, odpri Testing › Closed testing in povabi vsaj 12 ljudi. 14 dni zapored morajo ostati prijavljeni.
4. Nato v Play Console zaprosi za dostop do produkcije (Apply for production).

**TestFlight**

```powershell
eas submit --profile production --platform ios --latest
```

V App Store Connect › TestFlight dodaj sebe in preizkuševalce.

## 8. Račun za preglednike trgovin

1. V aplikaciji ustvari nov račun, na primer `<pregled@tvoja-domena>`, in sestavi načrt.
2. Da mu dostop ne poteče, v Supabase › SQL Editor zaženi:

```sql
insert into public.subscriptions (user_id, comped)
select id, true from auth.users where email = '<pregled@tvoja-domena>'
on conflict (user_id) do update set comped = true;
```

3. E-naslov in geslo vpiši v obe trgovini. V git ju ne shranjuj.

## 9. Vnos v trgovini

Izpolnjena besedila so v `mobile/store-ready/` (naredi jih `npm run store:text`), slike v `mobile/store/`:

| Kaj | App Store | Google Play |
| --- | --- | --- |
| Besedila | `app-store/sl/` | `google-play/sl/` |
| Zasebnost | `app-store/privacy-labels.md` | `google-play/data-safety.md` |
| Starost, zdravje, vsebina | `app-store/age-rating.md` | `google-play/declarations.md` |
| Opombe za pregled | `app-store/review-notes.md` | isto besedilo pod App access |

Slike v mapah `screenshots-draft` so osnutki iz brskalnika. Iste zaslone poslikaj na telefonu in naloži tiste slike.

Naslovi, ki jih trgovini zahtevata:
- politika zasebnosti: https://runko-omega.vercel.app/zasebnost
- izbris računa: https://runko-omega.vercel.app/izbris-racuna

V App Store Connect pod Business izpolni še podatke o trgovcu po evropskem aktu DSA.

## Pregled prijav

Prijave odgovorov trenerja preglej vsaj enkrat na teden, Google to pričakuje. Obvestila ob novi prijavi ni.
V Supabase › SQL Editor zaženi:

```sql
select created_at, place, reason, answer, comment
from public.answer_reports
order by created_at desc
limit 50;
```

## 10. Oddaja

- Apple: izberi gradnjo, prilepi opombe, Add for Review.
- Google: po 14 dneh testiranja Production › Create new release.

Naslednje gradnje za Android oddaš z ukazom spodaj. Prej v Play Console ustvari servisni račun, `eas credentials` te vodi skozi to.

```powershell
eas submit --profile production --platform android --latest
```
