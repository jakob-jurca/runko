# Runko: store checklist

What to do, in order: `OWNER_STEPS.md`. Texts and form answers: `store/`. This page keeps the reasons.

## 1. Payments

**Version 1.0 has no purchases.** No prices, buy buttons, checkout, or hints that access is sold elsewhere, whatever
`PAYMENTS_ENABLED` says. Access comes from the server (`fetchAccess`, `canUseApp`): trial, comped, creator and web
subscribers all work. Ended access shows a neutral screen with export, deletion and sign-out.
`tests/no-payments.test.mjs` guards this.

Before `PAYMENTS_ENABLED` is switched on:

1. **New accounts made in the app would have no access** (the no-card trial exists only while payments are off).
2. **Apple 3.1.3(b):** a subscription bought on the website may be used in the app only if the app also offers it as an
   in-app purchase. Google Play allows an app that only opens existing subscriptions, without telling where to buy.
3. So decide first: in-app purchases (StoreKit and Play Billing, checked by our server, written to `public.subscriptions`), or
   keep the app free of web subscriptions.
4. The server refuses to delete an account whose subscription still renews. Both stores expect deletion to work, so cancel the
   subscription as part of deletion.

## 2. HealthKit / Health Connect (not added yet)

Not part of this version. When you want it (for example importing runs from Apple Watch):

**iOS, HealthKit**
- Needs a **development build** (not Expo Go) with a config plugin such as `@kingstinct/react-native-healthkit`.
- Entitlement `com.apple.developer.healthkit` (the plugin adds it) and the HealthKit capability on the App ID in the developer portal.
- `NSHealthShareUsageDescription` (and `NSHealthUpdateUsageDescription` if writing) in Slovenian, saying exactly why.
- **Apple review of health data use** (guideline 5.1.3): health data must not be used for advertising or sold, must not be stored in
  iCloud, only the types actually needed may be requested, and the privacy policy and App Privacy labels must describe it.
  Expect questions from the reviewer; explain it in the App Review notes.
- Request read access to workouts and heart rate only, at the moment the runner taps "connect", never at launch.

**Android, Health Connect**
- Development build with `react-native-health-connect` and its plugin; declare permissions and the privacy-policy activity.
- Google Play Console **Health Connect permissions declaration form** and a compliant privacy policy, reviewed before release.

## 3. Permissions

Android: internet, vibration, notifications (asked when reminders are switched on), start after reboot (reminders). iOS: notifications
only. Storage, camera, microphone and overlay are blocked in `app.json`.
