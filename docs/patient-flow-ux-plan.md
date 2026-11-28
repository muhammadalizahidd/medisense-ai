# Patient flow: navigation and form fixes

Plan written 28 Nov 2026 after a hands-on test of `/care/new` (Enter a referral) and `/care?tab=referrals` on staging. Code references are to `feat/mobile-redesign`.

**Rule for this work:** no field is removed. We change when a field shows, where it sits, what it defaults to and when it is checked. Business rules in CLAUDE.design.md §12 stay as they are.

## What was reported, and the cause

| #   | Reported                                                    | Cause in the code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Errors only show up after the whole form is filled          | **Bug.** Every conditional rule (NDIS number, plan end date, plan type, funding periods, service address, behaviour and risk details, nursing type, "how often", booking email) lives in one `superRefine` on `referralSchema` (`src/lib/live/referral.ts:202`). Zod 4 skips a refinement while any other field fails, and consent on step 9 always fails until it's ticked. So **Next** on steps 3–8 never sees these rules; **Send** finds them all at once and throws you back. Checked with zod 4.6.7. |
| 2   | A past plan end date was accepted                           | The form never checks it. Only the post-submit operations review flags "Plan end date has passed" (`src/server/operations-review.ts:92`).                                                                                                                                                                                                                                                                                                                                                                  |
| 3   | Nine steps, for no clear reason                             | One step per data group in `steps` (`referral-form.tsx:53`). Several are 2–4 fields long (About you, Location, Goals).                                                                                                                                                                                                                                                                                                                                                                                     |
| 4   | Contacts feels like it asks for the patient again           | `ContactGroup` (`referral-form.tsx:1232`) always shows blank Name, Phone and Email. Choosing **Participant** (the default) still asks you to type the participant's details again. Booking repeats the same block a third time.                                                                                                                                                                                                                                                                            |
| 5   | Support coordinator section isn't distinct                  | Three groups with identical layout, separated by a hairline. The optional coordinator comes first and looks like the main question.                                                                                                                                                                                                                                                                                                                                                                        |
| 6   | On the referrals list you can't tell how to open a referral | Only the name is a link, styled as plain bold ink with no underline. `globals.css:1604` gives **every** `.table-frame` row a hover background and an accent bar, so the whole row looks clickable but isn't. A click anywhere but the name does nothing, which is why it seemed to need a double-click.                                                                                                                                                                                                    |

## Fixes

### A. Check each step when you leave it (fixes 1)

- Split `referralSchema` into one schema per step (`submitterSchema`, `participantSchema`, `fundingSchema`, …), each with its **own** `superRefine` for its own rules. `referralSchema` becomes their combination, so the API routes keep the same contract.
- `issuesFor(step)` parses only that step's schema, so its rules run whatever state later steps are in.
- Cross-step rule (participant or booking email): checked on the Contacts step, where the booking contact is, and the message names the fix ("Add an email for Muhammad, or for the booking contact").
- Add a field-level check on blur for formats (email, phone, NDIS number of 9 digits, postcode), so typing mistakes show before **Next**.
- On a failed **Next**: an error summary at the top of the step that links to each field (design rules §9), and focus moves to it.
- Test: `src/lib/live/referral.test.ts` asserts that each conditional rule fires on its own step with consent unticked. This is the regression that slipped through.

### B. Plan end date (fixes 2)

- In the Funding step, when the date is before today: inline message under the field, "This plan ended on Tue, 10 Nov. Enter the current plan's end date."
- Plans do lapse while a renewal is pending, so a hard block would stop real referrals. Instead show a tick card under the message: "The plan is being renewed. We'll ask for the new plan." Ticking it lets you continue and the operations review still raises its finding. Without the tick, **Next** is blocked.
- Funding periods that have already ended are left as they are for now; the plan end date is the one that blocks booking. Date of birth already rejects future dates; keep that.

### C. Nine steps become five (fixes 3)

Same fields, grouped by the question a referrer is answering:

| New step                     | Holds today's steps                   | Why together                                       |
| ---------------------------- | ------------------------------------- | -------------------------------------------------- |
| 1. Who is this for           | About you + Participant               | "About you" is 3–4 fields; staff mode prefills it. |
| 2. Funding                   | Funding                               | Its own decision, with conditional fields.         |
| 3. Contacts and where        | Contacts + Service location           | Both are "who and where we visit".                 |
| 4. What's needed             | Supports + Health and safety          | What we'll do, and what the therapist must know.   |
| 5. Goals, documents and send | Goals and documents + Review and send | The review becomes a summary with Edit links.      |

- In staff mode "About you" collapses to one line ("Entered by Neil Hensley · Change") because we already know who they are.
- The review in step 5 shows each section as a short summary card with **Edit**, which jumps to that step and returns to review on **Next**.
- The step rail keeps the captions; flagged steps stay red.

### D. Contacts stop asking twice (fixes 4 and 5)

- Order: **Support coordinator** (a single Yes / No / Unsure question) → **Who signs the service agreement** → **Who should we call to book visits**. The coordinator comes first because choosing "Support coordinator" as signer or booking contact reuses their details.
- Each group sits in its own bordered sub-panel (`bg-surface border border-border rounded-card`) with a `text-section` heading, an icon and a one-line purpose, so the three read as separate questions.
- **Role first, then fields only when needed.** If the role is Participant, show a read-only card with the participant's name, phone and email from step 1 and a **Change** link back to it, not empty fields. If it's Support coordinator, reuse the coordinator's details the same way.
- Booking gets a tick card at the top, ticked by default: "Same person who signs the agreement". Untick to choose someone else.
- Support coordinator becomes a question: "Does the participant have a support coordinator?" Yes / No / Not sure. The three fields appear only on Yes.
- If the chosen contact has no email and the participant has none either, the email field appears with the message from A, so you're never asked to find a field on another step.

### E. Lists open in one click (fixes 6)

- Referral rows open with a single click anywhere on the row, and with Enter. Clicks on inner links or buttons don't trigger it. The name stays a real `<Link>`, so middle-click and screen readers still work.
- The name gets link styling at rest (`text-accent`, underline on hover) and the row gets `cursor-pointer`.
- A trailing column with a chevron and a visible "Open" label on hover, so the action is discoverable without hovering first.
- Move the hover bar in `globals.css` from every `.table-frame` row to rows marked `data-row-link`, so only rows that open something look like they do. Then go through each `.table-frame` table and either make the row open its record or leave it without the hover effect.
- Make the stage tiles above the table (Intake review 5, Clinical triage 2, …) set the matching filter, since they look like buttons. Accepted stays a plain figure: its count would not match the Closed filter, which also holds declined and withdrawn referrals.

## Status

All five fixes were built on `fix/referral-step-validation` on 28 Nov 2026. Row links apply to the referrals, patients and therapists tables; the finance tables that already opened a sheet on click are marked as row links too.

## Order of work

1. **A** (the validation bug) with its test. This is the one that breaks the flow and it is independent of layout.
2. **E** (one-click rows), small and visible straight away.
3. **B** (plan date), builds on A's per-step schemas.
4. **D** (contacts), then **C** (step merge). C moves D's groups, so do D first.

Each lands as its own PR from `fix/…` or `feat/…`, with `pnpm check && pnpm build` and a walk-through of `/care/new` in both public (`/refer`) and staff mode, plus the patient app's embedded referral.

## Check before shipping

- Fill a referral with plan type empty and an expired plan: both errors appear on step 2, not at Send.
- Choose Participant as signatory: no name, phone or email fields are shown.
- On `/care?tab=referrals`, a single click on any cell opens the referral; keyboard Enter does too.
- A saved draft from the nine-step form still restores (map the old `step` index to the new one in the draft loader at `referral-form.tsx:146`).
