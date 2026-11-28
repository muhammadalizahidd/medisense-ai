# Quick sign-in inside the mobile apps

**Goal:** each mobile app has the same one-tap demo sign-in as the website's `/login`, and each app
lists only its own kind of user. The accounts are the ones the website and seed data already use.
No new accounts, and no passwords in the browser.

## How the website does it today

| Piece        | File                                        | What it does                                                |
| ------------ | ------------------------------------------- | ----------------------------------------------------------- |
| Account list | `src/app/login/page.tsx` (`testAccounts()`) | 4 admins + 5 therapists                                     |
| Control      | `src/features/live/sign-in-screen.tsx`      | A "Quick sign-in" disclosure under the form                 |
| Sign-in      | `src/app/api/auth/demo/route.ts`            | Starts a session for a `@medisense.test` admin or therapist |
| Off switch   | `HIDE_TEST_ACCOUNTS=1`                      | Hides the list and returns 404 from the route               |

Two facts shape the work:

1. `/mobile/therapist`, `/mobile/staff` and `/mobile/family` are not public. A signed-out visitor is
   sent to the website's `/login`, so those apps' own sign-in screens are never seen. Only
   `/mobile/patient` is public (`src/lib/permissions/apps.ts`, `PUBLIC`).
2. The website list has **no patients**, and the demo route refuses them.

## Accounts per app

| App       | Accounts                                                               | Source                                           |
| --------- | ---------------------------------------------------------------------- | ------------------------------------------------ |
| Therapist | Sarah Thompson, Emma Clarke, Daniel Okafor, Olivia Reyes, Nadia Hassan | Website list                                     |
| Staff     | Neil Hensley, Jo Marsh, Morgan Blake, Sam Rivera                       | Website list                                     |
| Patient   | Harper Nguyen (`MRN-04092026-0001`)                                    | Seeded patient, `src/server/portal-seed.ts`      |
| Family    | Rachel Carter, parent                                                  | `portalLogin`, the app's existing sample sign-in |

Sarah is listed first in the therapist app because the demo story follows her.

A staff account appears only if its role switches the staff app on. Otherwise tapping it would
bounce the person to another page.

## The control

- On the app's sign-in screen, under the form card: one small pill button, **Quick sign-in**, with a
  chevron. 44px high, quiet (outline), so the real sign-in stays the main action.
- Tapping it opens an `AppSheet` with an `AppListCard`: photo, name, role. One line above:
  "Demo accounts. Tap one to sign in."
- Tapping a row signs in at once. The row shows a spinner and the other rows are disabled.
- A failure shows a message inside the sheet. (The website stays silent on failure.)
- If only one account is available (patient, family), the pill reads **Sign in as Harper Nguyen** or
  **Sign in as Rachel Carter**, with no sheet.
- To switch accounts: **Sign out** in the app's Me or More tab, which returns to this screen.

## Changes

1. **One shared list.** New `src/server/demo-accounts.ts` exporting
   `demoAccounts(app: "therapist" | "staff" | "patient")`. Move `testAccounts()` there. The login
   page takes therapist + staff from it, so the website looks exactly as before. It returns an empty
   list when `HIDE_TEST_ACCOUNTS=1`. Each item has `{ id, name, role }`; `id` is the email for
   staff and a fixed key such as `harper` for patients, so no MRN is sent to the browser.
2. **Demo route.** `POST /api/auth/demo` still accepts any `@medisense.test` staff email (the
   demo-video scripts rely on it) and now also a listed demo patient id. For a patient it finds the
   client by MRN, then the user with that `clientId` and `role: "client"`. Disabled accounts and
   `HIDE_TEST_ACCOUNTS=1` still return 404.
3. **Open the app sign-in screens.** Add `/mobile/therapist` and `/mobile/staff` to `PUBLIC`.
   Signed out, they show their own sign-in screen. Signed in with an app switched off, the proxy
   still redirects as today. Data stays protected because every API route checks the session itself.
4. **Pass the list in.** The three `src/app/mobile/*/page.tsx` files call `demoAccounts(...)` and
   pass it to `TherapistApp`, `AdminApp` and `ClientApp`.
5. **New component** `src/features/mobile/quick-sign-in.tsx`: pill, sheet and the fetch. On success
   it calls `sessionChanged()` and the app's `reload()`, with no page navigation.
6. **Family app.** It uses a sample sign-in, not a real account. Add the same pill to
   `src/features/portal/family-portal.tsx` only when shown in the mobile app; it calls
   `setFamilySignedIn(true)`. The family route stays behind the website sign-in as today.

## One limit to know

The website and all apps share **one session per browser**. Signing in as Harper in the patient app
signs the website tab out of the staff account. For a side-by-side demo, use a second browser or a
private window. Separate sessions per app would be a much larger change and isn't in this plan.

## Safety

- One-tap access is for the private demo only. `HIDE_TEST_ACCOUNTS=1` removes it everywhere.
- Anyone with the URL of a deployment can use it while it's on. That is already true of the website,
  but this adds the demo patient.
- Only the listed demo patient can be opened; no other patient record.

## Check when done

1. Signed out, each app shows its sign-in screen with only its own accounts.
2. Each account signs in with one tap and lands on that app's first tab.
3. Sign out returns to the same screen.
4. Posting a patient id that isn't listed to `/api/auth/demo` returns 404.
5. With `HIDE_TEST_ACCOUNTS=1` the pill is gone and the route returns 404.
6. The website `/login` looks and works as before.
7. `pnpm check && pnpm build` pass, including the access and permission tests.
