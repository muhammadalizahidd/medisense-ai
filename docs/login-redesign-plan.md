# Login screen redesign plan

**Goal:** `/login` looks like [`design-reference/login-reference.webp`](../design-reference/login-reference.webp)
(1600 × 900). Signing in, MRN sign-in, demo accounts and password setup keep working as they do now.

## Changed while building (28 Nov 2026)

"Sign in with Microsoft" and the "Or continue with" divider were dropped. Quick sign-in sits under
the Sign in button, and the card's contents are centred. The original photo
(`public/images/login-care.jpg`) replaced the crop. Rows below that mention Microsoft no longer apply.

## Decisions to confirm before building

The recommended answer is what the rest of this plan assumes.

| #   | Question                                                                                               | Recommendation                                                           | Alternative                                                                    |
| --- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| 1   | **Photo.** The only copy is inside the mock-up, about 465 × 570 px there.                              | Use the original photo file if you have it (at least 1400 px wide)       | Crop it from the mock-up: same picture, but soft on large screens              |
| 2   | **"Sign in with Microsoft".** No Microsoft sign-in exists, and `CLAUDE.md` says to avoid vendor names. | Show it as designed. Clicking says "Microsoft sign-in isn't set up yet." | Leave the button and divider out. Real Microsoft sign-in is a separate project |
| 3   | **Colour.** The mock-up is green; the default theme is blue.                                           | Login is always this brand green, whatever theme is chosen               | Login follows the chosen theme                                                 |
| 4   | **Gradients.** The design rules ban them; the mock-up uses them on the button, waves and card corner.  | Allow them on the login screen only and record the exception             | Flat fills                                                                     |

## Files

| File                                      | Change                                                                                 |
| ----------------------------------------- | -------------------------------------------------------------------------------------- |
| `src/features/live/sign-in-screen.tsx`    | New layout. All state, redirects and the demo sign-in stay                             |
| `src/features/live/sign-in-art.tsx` (new) | Logo, waves, photo mask, plus outline, Australia outline. Inline SVG                   |
| `src/features/live/sign-in-form.tsx`      | Add `variant="welcome"`. The default look, used inside the mobile apps, doesn't change |
| `src/app/globals.css`                     | `--login-*` colour tokens and the login-only rules, under `[data-login]`               |
| `src/app/fonts.ts`                        | Add Plus Jakarta Sans, used by the login screen only                                   |
| `public/images/login-care.jpg` (new)      | The photo                                                                              |
| `CLAUDE.design.md`                        | Record the login exceptions                                                            |

No change to `src/app/login/page.tsx`, any API route or the proxy.

## Layout (positions on the 1600 × 900 reference)

Size everything from one unit, `--u: min(100vw / 1600, 100dvh / 900)`, so the composition keeps its
proportions on any wide screen. Background fills the viewport; content is centred. Keep body text at
13 px or more.

| Element      | x, y, size              | Detail                                                                                                          |
| ------------ | ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| Page         | full                    | Near-white to very pale mint, soft large curves behind the card                                                 |
| Logo         | 72, 48 · 300 × 58       | Two overlapping leaves; "Medisense" bold dark teal 40; "AUSTRALIA" 15, wide tracking                            |
| Tag          | 72, 165 · 222 × 36      | "Allied Health Platform", pale mint pill, 18 semibold                                                           |
| Headline     | 72, 220                 | 46/54 extra bold. "Allied health care / that puts **people first.**" (last two words green)                     |
| Intro        | 72, 350 · 480 wide      | 20/29 grey. "A connected platform for clinicians, patients and care teams to manage care, visits and outcomes." |
| Features     | 72, 443 · rows 78 apart | 64 pale mint tile with green outline icon; title 20 bold; detail 16 grey                                        |
| Plus outline | 697, 120 · 102 × 102    | 2 px pale green stroke, decorative                                                                              |
| Photo        | 489, 250 → 955, 812     | Organic curved mask on the top and left; card overlaps its right edge; wave covers the bottom                   |
| Bottom waves | 0, 690 → 955, 900       | Back wave pale mint, front wave teal to green                                                                   |
| Map and line | 66, 786                 | Australia outline; pin icon; "Proudly supporting allied health / across Australia", white 16                    |
| Card         | 955, 98 · 591 × 721     | White, radius 40, large soft shadow, green curved shape in the top right corner                                 |

Feature rows: **Manage Visits** (calendar): "Bookings, schedules and care plans".
**Collaborate** (people): "Care teams and multi-disciplinary support".
**Track Progress** (chart): "Goals, notes and measurable outcomes".

### Inside the card (58 px side padding)

| Order | Element                            | Detail                                                                                          |
| ----- | ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1     | "Welcome to Medisense"             | y 170, 36 extra bold                                                                            |
| 2     | "Sign in to access your workspace" | 21 grey                                                                                         |
| 3     | Short accent rule                  | 61 × 5, green, rounded                                                                          |
| 4     | Email address                      | Label with envelope icon above a 470 × 53 field, radius 22, placeholder `name@medisense.com.au` |
| 5     | Password                           | Lock icon label; same field; placeholder "Enter your password"; show/hide eye                   |
| 6     | Links row                          | Right: "Forgot your password?" · Left: "Sign in with MRN"                                       |
| 7     | Sign in →                          | 485 × 63 pill, green gradient, 22 bold                                                          |
| 8     | Divider                            | "Or continue with"                                                                              |
| 9     | Sign in with Microsoft             | 472 × 57 outline pill, four-square mark                                                         |
| 10    | Quick sign-in                      | Small centred text button at the foot of the card                                               |

## Keeping today's features

The mock-up doesn't show these, so each gets a place that leaves the picture intact.

| Today                               | In the new design                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| "Sign in / I have an MRN" tabs      | The **Sign in with MRN** link swaps the two fields for the MRN field; it then reads **Sign in with email**. The button says "Continue"           |
| Staff-only destinations hide MRN    | The link is hidden                                                                                                                               |
| Forgotten password text             | **Forgot your password?** opens a small note with today's wording. There is no reset email, so it doesn't pretend to send one                    |
| Quick sign-in accounts              | Opens a panel over the card with the same accounts and one-click behaviour. It scrolls, and Escape closes it. Hidden with `HIDE_TEST_ACCOUNTS=1` |
| Quick sign-in failure is silent     | Unchanged                                                                                                                                        |
| Errors, Caps Lock, "Signing in…"    | Under the fields and on the button, as now. The card grows if needed                                                                             |
| Database offline notice             | Above the fields                                                                                                                                 |
| Temporary password: choose your own | Same card, title "Choose your password"; hides links, Microsoft and quick sign-in                                                                |
| `?next=`, `?switch=1`               | Unchanged                                                                                                                                        |
| Floating Guide button               | Stays at the top right                                                                                                                           |

## Smaller screens

| Width         | Layout                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| 1280 and up   | As the reference                                                                                     |
| 1024 – 1279   | Same composition, scaled; feature details may wrap                                                   |
| Under 1024    | Logo, headline, then the card, centred. Photo, features, plus and map hidden; one wave at the bottom |
| Short screens | The page scrolls; nothing is clipped                                                                 |

## Accessibility

Real labels and buttons, visible focus ring, 44 px touch targets, decorative art `aria-hidden`, photo
with short alt text. Check grey text and white-on-teal text reach 4.5:1; darken slightly where they
don't, even if that differs a shade from the mock-up.

## Build order

1. Tokens, font, photo.
2. Art components and the desktop layout.
3. Form `variant="welcome"`, MRN link, password note, quick sign-in panel.
4. Smaller screens.
5. Verify.

## Check when done

1. At 1600 × 900, compare side by side with the reference.
2. Also at 1920 × 1080, 1366 × 768, 768 × 1024 and 390 × 844: no overlap, no sideways scroll.
3. Email sign-in (wrong and right password), MRN sign-in, each quick sign-in account, the
   temporary-password step, `/login?next=/mobile/therapist` (no MRN link) and `/login?switch=1`.
4. The sign-in screens inside the mobile apps look unchanged.
5. `pnpm check && pnpm build` pass.
