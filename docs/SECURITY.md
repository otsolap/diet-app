# Threat model

Scope: the invite-only session gate, and meals (and the saved foods and portions those meals use) that belong to one signed-in user.

## What the app must protect

- Account access: owner bootstrap, invite links, passwords, and the `diet_session` cookie.
- Invite-only membership: only the owner creates accounts after the first setup.
- Each user's saved foods, portions, and meals: names, contents, quantities, and the calorie totals shown from them.
- `AUTH_SECRET`, used to HMAC session and invite tokens before they are stored.

Public Fineli search and food detail pages are meant to be readable without a session.

## In scope

These are the risks the current code is built to stop.

1. **Signed-out access to private pages and APIs.** `/meals`, `/meals/{id}`, `/saved-ingredients`, `/portions/{id}`, `/invite`, and the meal, ingredient, and portion APIs require a session. `proxy.ts` redirects private pages and returns 401 JSON for private APIs when the cookie is missing. Pages still call `requireUser`. Writes call `requireFormUser`, which looks up a live session.

2. **A cookie that is not a live session.** `proxy.ts` treats any non-empty `diet_session` value as signed in. It does not check the `sessions` table or expiry. `getCurrentUser` hashes the cookie with `AUTH_SECRET` and accepts only an unexpired row. A forged, expired, or logged-out cookie must not read or write library data.

3. **Accounts without an invite.** `/setup` and `createOwner` work only when the user table is empty and the email matches `AUTH_BOOTSTRAP_EMAIL`. Later accounts come from `createInvite` (owner only) and `acceptInvite` (open, unexpired token, email not already taken). Invite and session tokens are 32 random bytes, stored as HMAC-SHA256.

4. **Password guessing and stolen hashes.** Passwords are scrypt with a random salt. Login always runs a hash, including for an unknown email. `passwordProblem` requires 12–200 characters and rejects a null byte. The session cookie is httpOnly, SameSite=Lax, and Secure in production. Logout deletes the session row and clears the cookie.

5. **Cross-site form posts.** Auth POSTs and `requireFormUser` reject a missing or foreign `Origin`. `safeReturn` only allows a small set of same-app paths after a save.

6. **One user reading or changing another user's meals.** Meal, saved-ingredient, and portion reads and writes take `user.id` and filter on `user_id`. `getMeal` returns nothing for another user's id. `addMealItem` requires the meal and the saved food or portion to belong to the same user. Rename, delete, remove-item, and quantity changes require that meal ownership.

## Out of scope

- Day plans, calendar, and the TDEE calorie goal. Those pages and APIs use the same session gate; this document does not model their own data.
- Fineli import, search ranking, and nutrition math, except that public food pages stay public.
- Hosting, Vercel, Docker, and Postgres operator access.
- Email delivery. The app does not send mail; the owner copies the invite link.
- Availability, backups, and supply-chain review of dependencies.
- New controls. This document records the current gate, ownership checks, and tests. It does not propose extra defenses.

## Existing tests

| In-scope risk | What the tests already check |
| --- | --- |
| Signed-out private pages and APIs | `proxy.test.ts`: `/meals` redirects to `/login?error=signedout`; `/api/meals` returns 401; `/ingredients` and `/about` stay open. `e2e/app.spec.ts`: signed-out `/meals`, `/tdee`, `/days`, and `/calendar` go to login; signed-out Save on search and food detail does not POST. |
| Session ends on logout | `e2e/app.spec.ts` "logging out protects meals again". `e2e/nav.spec.ts` menu and header logout, then `/meals` redirects to login. |
| Owner setup and password sign-in | `e2e/app.spec.ts` "owner can set up, save a food, and total a meal", then later tests sign in with that password. `src/lib/auth.test.ts`: email normalize/validate, password length and null byte, `AUTH_SECRET` length. |
| Cross-site form posts | `src/lib/http.test.ts`: matching Origin, `x-forwarded-host`, missing Origin, foreign Origin. |
| Save redirect stays on-app | `src/lib/safe-return.test.ts`: allows ingredient paths; rejects `https://`, `//`, `..`, and unrelated paths. |
| Meal and portion field checks | `src/lib/meals.test.ts` and `src/lib/portions.test.ts`: names, quantities, ids, gram weights. These are input checks, not ownership. |
| Signed-in meal write path | `e2e/app.spec.ts` creates a meal, adds a saved food, and checks the total. That is the owner's own meal, not a second user. |

No current test creates a second account, accepts an invite, sends a forged `diet_session` cookie, or asks one user to open another user's meal. Ownership in the table above is the `user_id` checks in `src/lib/meals.ts`, `src/lib/ingredients.ts`, and `src/lib/portions.ts`, plus the session checks on the pages and APIs. The tests named here are the ones that already exercise the gate and the owner's meal flow.
