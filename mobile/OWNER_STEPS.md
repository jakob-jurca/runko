# Kaj moraš narediti ti

Koraki so po vrsti. Ukaze kopiraj v PowerShell. Vse, kar je v `<oklepajih>`, zamenjaj s svojim.
Google novim osebnim računom predpiše 14 dni testiranja z vsaj 12 ljudmi, zato korake 1 do 4 začni čim prej.

**Pred oddajo ne vklopi `PAYMENTS_ENABLED`.** Dokler je izklopljen, vsak nov račun dobi mesec dostopa. Ko ga vklopiš, nov
račun iz aplikacije nima dostopa in vidi samo zaslon »Dostop do Runka trenutno ni aktiven«. S tem bi trgovini aplikacijo zavrnili.

## 1. Odpri račune

1. Expo (brezplačno): https://expo.dev
2. Apple Developer Program (letna naročnina): https://developer.apple.com/programs/
3. Google Play Console (enkratno plačilo): https://play.google.com/console

## 2. Podatki, ki manjkajo

1. Ustvari e-naslov za podporo in ga vpiši na dve mesti:
   - `mobile/lib/config.js`, vrstica `SUPPORT_EMAIL = ''`
   - Vercel › Project › Settings › Environment Variables: `VITE_SUPPORT_EMAIL`
2. V `src/core/strings.js` poišči `[ime in naslov upravljavca` (dvakrat) in `[kontaktni e-naslov]` ter vpiši prave podatke.
3. Pravnik naj pregleda pogoje in politiko zasebnosti. Potem v isti datoteki izbriši vrstici `draftBadge` in `draftNote`; do takrat gradnja za trgovini ne steče.
   Naj pove tudi, ali je besedilo o Groqu dovolj, in preveri pogodbi o obdelavi podatkov s Supabase in Groq.
4. Preveri, ali je vse vpisano:

```powershell
cd D:\User\runko\mobile
npm run check:release
```

Ukaz mora izpisati `Ready for a store build.` Dokler ne, gradnja za trgovini ne steče.

## 3. Supabase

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

## 4. Prva testna gradnja

```powershell
npm install -g eas-cli
eas login
cd D:\User\runko\mobile
npm install
eas init
```

`eas init` vpiše številko projekta v `app.json`. To spremembo shrani v git.

Nastavi naslov in javni ključ baze. Vrednosti sta isti kot `VITE_SUPABASE_URL` in `VITE_SUPABASE_ANON_KEY` v `D:\User\runko\.env`.
Skrivnih ključev (service role, Groq) sem ne vpisuj.

```powershell
eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value "<naslov>" --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "<javni ključ>" --visibility sensitive
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value "<naslov>" --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "<javni ključ>" --visibility sensitive
```

Android (na koncu dobiš povezavo in kodo QR, odpri jo na telefonu):

```powershell
eas build --profile preview --platform android
```

iPhone (najprej registriraj telefon, nato gradi; EAS te vpraša za prijavo v Apple):

```powershell
eas device:create
eas build --profile preview --platform ios
```

Zdaj na obeh telefonih naredi preizkus iz datoteke `mobile/PHONE_TEST.md`.

## 5. Gradnja za trgovini

```powershell
npm run check:release
eas build --profile production --platform all
```

Ključe za podpis naredi EAS. Varnostno kopijo Androidovega ključa preneseš z `eas credentials`.

## 6. Preizkuševalci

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

## 7. Račun za preglednike trgovin

1. V aplikaciji ustvari nov račun, na primer `<pregled@tvoja-domena>`, in sestavi načrt.
2. Da mu dostop ne poteče, v Supabase › SQL Editor zaženi:

```sql
insert into public.subscriptions (user_id, comped)
select id, true from auth.users where email = '<pregled@tvoja-domena>'
on conflict (user_id) do update set comped = true;
```

3. E-naslov in geslo vpiši v obe trgovini. V git ju ne shranjuj.

## 8. Vnos v trgovini

Vse je pripravljeno v `mobile/store/`:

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

## 9. Oddaja

- Apple: izberi gradnjo, prilepi opombe, Add for Review.
- Google: po 14 dneh testiranja Production › Create new release.

Naslednje gradnje za Android oddaš z ukazom spodaj. Prej v Play Console ustvari servisni račun, `eas credentials` te vodi skozi to.

```powershell
eas submit --profile production --platform android --latest
```
