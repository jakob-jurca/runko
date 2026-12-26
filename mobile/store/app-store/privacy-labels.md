# App Privacy answers (App Store Connect)

Privacy policy URL: https://runko-omega.vercel.app/zasebnost
User privacy choices URL (optional): https://runko-omega.vercel.app/izbris-racuna

**Do you or your third-party partners collect data from this app?** Yes.
**Used for tracking?** No, for every type. No ads, no advertising identifier, no third-party analytics SDK.

| Data type | Linked to the user | Purpose | What it is in the code |
| --- | --- | --- | --- |
| Contact Info: Name | Yes | App Functionality | the name typed in onboarding (`users`) |
| Contact Info: Email Address | Yes | App Functionality | the account (Supabase Auth) |
| Health & Fitness: Health | Yes | App Functionality | safety answers (pregnancy or birth, pain, injury), optional weight and health profile, injury and illness breaks |
| Health & Fitness: Fitness | Yes | App Functionality | logged runs, experience, goal, training plan, height climbed |
| User Content: Other User Content | Yes | App Functionality | messages to the coach, notes on runs, notes for the coach, facts the coach remembers, reports of coach answers (the answer, the reason, optional words) |
| Identifiers: User ID | Yes | App Functionality | the account id |
| Usage Data: Product Interaction | Yes | Analytics | first-party count: one row per runner, day and event (`usage_events`); can be turned off in Settings |

Age is asked in onboarding; Apple has no separate type for it, it belongs to the account and the health answers above.

Not collected: location, contacts, photos, browsing or search history, purchases, device ID, crash or performance data.
Reminders are local; no push token is created.

The same list is in the app's privacy manifest (`app.json`, `ios.privacyManifests`). Change both together.

## Third-party AI (guideline 5.1.2(i))

Coach messages go through our server to {{aiCompany}}. Before the first request a full screen names the company, lists what
is sent and what is not, and asks for permission. Declining keeps the plan, logging and reminders. The permission can be
withdrawn in Settings. The answer is stored with the account.
