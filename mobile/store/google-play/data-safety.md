# Data safety form (Play Console)

- Does your app collect or share any of the required user data types? **Yes**
- Is all collected data encrypted in transit? **Yes** (HTTPS only)
- Account creation: **username and password** (e-mail and password)
- Delete account URL: https://runko-omega.vercel.app/izbris-racuna
- Can users ask for some data to be deleted without deleting the account? **Yes**, same page
- Independent security review: **No**. Families policy: does not apply.

Nothing is **shared** in Google's sense. Supabase (database, sign-in) and {{ai}} (coach answers) process data for us as service
providers, and {{ai}} only after the runner agrees on a separate screen. Before submitting, the owner must have the data
processing terms of both in place; without them, mark the {{ai}} rows as shared.

| Data type | Collected | Ephemeral | Required or optional | Purpose |
| --- | --- | --- | --- | --- |
| Personal info: Name | Yes | No | Required | App functionality, Account management |
| Personal info: Email address | Yes | No | Required | App functionality, Account management |
| Personal info: User IDs | Yes | No | Required | App functionality, Account management |
| Personal info: Other info (age) | Yes | No | Required | App functionality |
| Health and fitness: Health info | Yes | No | Required (safety questions; weight and health profile are optional) | App functionality |
| Health and fitness: Fitness info | Yes | No | Required | App functionality, Personalization |
| Messages: Other in-app messages | Yes | No | Optional | App functionality, Personalization |
| App activity: App interactions | Yes | No | Optional (switch in Settings) | Analytics |
| App activity: Other user-generated content (notes, reports of coach answers) | Yes | No | Optional | App functionality, Personalization |

Not collected: location, financial info, photos, videos, audio, files, calendar, contacts, web history, crash logs,
diagnostics, device or other IDs. No advertising ID.
