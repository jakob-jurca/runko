# Store material

Listing texts are Slovenian, one field per file (`npm test` checks the stores' length limits).
Form answers and review notes are English. `{{details}}` come from `src/core/operator.js` and from the AI company in use:
`npm run store:text` writes filled-in copies to `store-ready/` (not committed). Paste from there.

`screenshots-draft/` holds pictures made in a DESKTOP BROWSER with an invented runner
(`node scripts/store-shots.mjs <web export>`). They show what to photograph. Do not upload them:
take the final ones on a phone or simulator.

| | App Store | Google Play |
| --- | --- | --- |
| Pictures | 1320 x 2868 (6.9"), 1 to 10 | 1080 x 1920 or taller, max ratio 2.3 : 1, 2 to 8 |
| Icon | from the build | `google-play/icon-512.png` |
| Feature graphic | none | `google-play/feature-graphic.png` |

## Missing, only the owner can supply these

1. The four details in `src/core/operator.js`: legal name, address, registration number, support e-mail
2. Lawyer's review of the privacy policy and terms (both are still marked as drafts)
3. Copyright holder's name (App Store Connect), developer name (Play Console), and the EU trader details (address, phone, e-mail) if you are a trader
4. Contact phone for App Review
5. A demo account for the reviewers
