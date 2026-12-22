# Admin portal: fix plan after the 21 Dec 2026 review

Source: the screen-by-screen check of `design-reference/Admin/*.png` against the live app (21 Dec 2026).
Spec: `docs/admin-portal-spec.md`. Build plan: `docs/admin-portal-plan.md`.
Re-read this file after any autocompact and tick phases off as they land.

Every fix is made once, in the shared workflow (`src/lib/admin-flow`, `src/server/admin-flow.ts`), so the
admin screens, the therapist portal and the patient app all change together. No screen gets its own
copy of a rule, a count or a date.

## Status (22 Dec 2026): all phases done

Option A for dates (the workflow's today is the real Brisbane workday, seed offsets move by business
days, state reseeded daily). Also fixed on the way: the flow API now checks staff permissions per
action and therapists act only on their own offers and visits; Calendar no longer drops `?area=` on
load; typed dates in the seed moved from the authored day instead of today (now pinned by an
invariant). `pnpm lint`, `typecheck`, `test` (1860) and `build` pass; screens re-checked as Jo Marsh.

## Findings being fixed

| #   | Finding                                                                                                     | Who it affects                           |
| --- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | Website referrals never reach the admin inbox (live `referrals` collection vs `adminFlow` state)            | Referrer, family, admin, therapist       |
| 2   | Jo Marsh (Scheduler) can't open Leave requests; flow API doesn't check staff permissions at all             | All admin staff roles, therapists        |
| 3   | 48 hard-coded dates in `seed.ts` / `records.ts`; workflow "today" is a Thursday up to 3 days off real today | Admin, therapist, family                 |
| 4   | Public holidays are offsets from the anchor, so "Christmas Day" lands on Fri 13 Nov                         | Admin Calendar, Book a visit, leave      |
| 5   | Change-request count: Calendar card = new + waiting, Work & approvals = new                                 | Admin (cards, badges)                    |
| 6   | `/care/schedule?area=north` matches nothing (areas stored as "North")                                       | Admin Calendar                           |
| 7   | Book a visit opens on tomorrow 1:00 pm, which fails "Travel fits"                                           | Admin booking                            |
| 8   | Sarah double-booked Friday (filler generator ignores hand-written visits)                                   | Admin Calendar, Sarah's schedule, family |
| 9   | Failed texts "Aged Care · Aged Care", "Mother, mother"; `r.offer!` in `derive.ts:331`                       | Admin                                    |

Not code (check only): Jo's account has the saved "navy-rail" appearance, which is why the sidebar is dark;
the welcome tour is intended on first visit.

## Phase 0: tests first (they fail today, and pass at the end)

`src/lib/admin-flow/invariants.test.ts`, run against `seedFlow()` on several pinned dates (a Monday, a
Thursday, a Friday before a public holiday, the week of Christmas, a Saturday):

- No therapist has two non-cancelled visits that overlap (catches 8).
- No visit, offer or held time falls on a weekend or a Queensland public holiday (catches 3, 4).
- No string in the seeded state matches `/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} (Jan|Feb|…|Dec)\b/`
  unless it equals the label computed from a day number in the same record (catches 3).
- Every count shown on a card, badge or menu equals `queueCounts(state)` (catches 5): Calendar cards,
  Work & approvals cards, `menuCounts`, Needs you today.
- The first default booking for each seeded "Book" entry point passes every check (catches 7).

## Phase 1: dates and holidays (findings 3, 4)

**Decision needed (default chosen: A).**

- **A. The workflow's today is the real day.** Day 0 = Brisbane today from `src/lib/clock.ts` (the next
  workday on a weekend). Seed offsets become business days, so the story keeps its shape on any weekday.
  The state is reseeded when the Brisbane day changes, like "start of the day" in Reset. Every portal
  then agrees on what "today" is.
- B. Keep the Thursday anchor that moves in whole weeks, and fix only the text and holidays. Smaller, but
  admin "today" stays up to 3 days off the therapist portal and patient app.

Steps for A:

1. `time.ts`: `FLOW_SHIFT` from `TODAY` in days (weekend → next workday). Add `bd(n)` = n business days
   from day 0 (negative for the past), using `addBusinessDays`.
2. Holidays: replace the `HOLIDAYS` offset table with `publicHoliday(iso)` from `src/lib/live/holidays.ts`
   (one Queensland table for the whole app). `isHoliday(d)` maps `d` to its ISO date. Calendar's subtitle,
   "Coming up", the week view and Leave requests list the next real holidays; remove the fixed
   "Fri 25 Dec, Mon 28 Dec, Fri 1 Jan" text. Add 2027 dates to the table if missing.
3. School holidays: add the Queensland school term dates to `holidays.ts`; Match shows the school holiday
   note only when the first visit falls in a school holiday, with the real return date.
4. Seed: every explicit day offset (about 59) becomes `bd(n)`; the filler loop walks workdays only. Every
   date in text (change request details, missed-visit history, close-off reminders, oversight items,
   records `Due …`, `Signed …`, audit details, message bodies such as "Ava's visit on Tue 29 Dec") is built
   from the same day number with `dayShort` / `dayMonth`, never typed. A record's due, signed and visit
   dates come from one source, so "Visit Fri 23 Oct · Due Tue 15 Dec" can't happen again.
5. Sequences that must stay ordered (Harper's S1–S6, plan end after NDIS end, report due "4 weeks before
   the NDIS plan ends") are computed from their anchor date.
6. Reseed: store `seededFor` (ISO day) in the state; `loadFlow` reseeds when it differs from today. Bump
   `FLOW_VERSION` to 4. Real website referrals survive the reseed (Phase 2, step 4).
7. `NOW_MIN` stays 12:20 (the story's time of day); the presenter panel says so.

Cross-user: the therapist portal (offer sheet, schedule, "New health info") and the patient app
(appointments, offered times) read the same visits, so they move with this change; check both in Phase 6.

## Phase 2: website referrals in the inbox (finding 1)

One record, linked both ways, so the referrer, family, admin and therapist see the same status.

1. Types: `Referral.liveId?: string` (the Mongo `_id`) and `Referral.reference` (the tracking reference).
2. Shared intake: move the Checks list and stage rule out of `features/admin-flow/add-referral.tsx` into
   `src/lib/admin-flow/intake.ts` (`referralChecks(form)`, `stageFor(checks)`), used by both Add referral
   and the website path, so both create the same record with the same checks.
3. Website → flow: after `submitReferral` saves to Mongo, `addReferralFromLive(doc)` in
   `src/server/admin-flow.ts` maps it (channel "Website form", or the staff channel; no owner, so the
   1-business-day red flag shows) and runs `referral.add`. Mongo first; if the flow write fails, step 4
   picks it up.
4. Reconcile: on load and on reseed, import open Mongo referrals with no flow referral yet (by `liveId`).
   A reseed never drops a real referral.
5. Flow → referrer and family: after `referral.decide`, `decline`, `askInfo` and `assign` on a referral
   with `liveId`, mirror the status with the existing `setStatus` / `referralAction`, so the tracking page,
   the acceptance email (`emailAccepted`) and the patient app follow. On accept, call `acceptFromIntake`
   so the patient exists for the patient app, and store the client id on the flow patient.
6. Referrer → flow: `answerInfo` and `withdrawReferral` on the tracking page run flow actions
   (`referral.infoReceived` re-runs the checks, so Needs info moves to Needs review by itself, as in the
   spec; `referral.withdrawn` closes it).
7. `referral.add` ids: max existing number + 1, not `143 + count`.
8. Tests: website submit lands in the inbox with the same checks as Add referral; accept updates the
   tracking status and creates the patient; an info answer moves the stage; reseed keeps it.

## Phase 3: who can do what (finding 2)

1. Pages: `/care/therapists/leave` allows `schedule.manage`, `hr.manage` and `therapists.view` (Scheduler,
   Operations, Clinical lead, Therapist coordinator). Check every admin-flow route in `pages.ts` has an
   entry: missed, close-off, app-requests, failed-texts, changes, book, oversight, records.
2. Actions: `src/lib/admin-flow/permissions.ts` maps every admin `FlowAction` type to the permissions of
   the page its button lives on (e.g. `leave.*` = the leave page's list, `referral.*` = Referrals,
   `app.*` = `patient-requests.process`). `actOnFlow` checks it with `permissionsOf(user)`; the map is
   typed over `FlowAction["type"]` so a new action without an entry fails the typecheck.
3. Therapist actions: `offer.*`, `closeoff.done`, `visit.closeOff` and `health.read` check that the item
   belongs to the acting therapist, as family actions already check the patient.
4. UI: Work & approvals cards, Needs you today rows, Calendar links and menu badges hide (or show read
   only) a queue the person can't open, using `canOpenPage`. Buttons the person can't use explain why.
5. Tests: Jo opens Leave and approves; Finance-only Morgan Blake can't run `leave.approve` through the API;
   a therapist can't accept another therapist's offer.

## Phase 4: schedule correctness (findings 7, 8)

1. Filler generator: skip any slot that overlaps a visit already on that therapist's day (the general rule,
   replacing the `fixed` day list). The Phase 0 overlap test guards it.
2. Book a visit default: when no date or time is passed, use the first slot from `suggestSlots` for the
   usual therapist (the same checks as the form), not `nextWorkday(1)` at 1:00 pm. Isla's DVA example
   seeds so the first good slot matches the reference story.

## Phase 5: counts and small fixes (findings 5, 6, 9)

1. One source: Calendar cards read `queueCounts(state)` for change requests (new only, as in the
   reference), missed, close-off and ready to match; only "Visits today" and "Not closed off yet today" come
   from `dayStats`. `menuCounts` and Work & approvals already use it.
2. Area URL: read `area` case-insensitively against `AREAS`, write it lower case; `?area=north` works.
3. Failed texts: seed `sub` without the program; contact names such as "Kai's mother", never repeating the
   relation. Check the other queues for the same "x, x" pattern.
4. `derive.ts:331`: replace `r.offer!` with a guard. Turn on
   `@typescript-eslint/no-non-null-assertion` if the rest of the repo passes; otherwise fix only admin-flow.

## Phase 6: verify across users

1. `pnpm check && pnpm build`, all tests, Phase 0 invariants on all pinned dates.
2. Visual pass at 1440×900 against every reference (a Playwright script: demo sign-in, dismiss the tour,
   wait for page content instead of `networkidle`, log any 4xx resource URL to find the stray 404).
   Includes the three screens the review couldn't check: Leave requests, the therapist offer sheet (send
   an offer first) and the Calendar visit popup.
3. Cross-user walk-through:
   - Website form → inbox (no owner flag) → assign → decide (referrer's tracking page and email update) →
     match → offer → Sarah accepts on her schedule → family gets the text → visit on the Calendar and in
     the patient app.
   - Family change request in the patient app → admin offers times → family picks → visit moves for
     Sarah, the Calendar and the app.
   - Sarah's leave from Profile → Jo plans each visit and approves → families and cover therapist told.
   - Close-off late → reminder lands in Sarah's Tasks → oversight counts agree.
   - Repeat on a Friday and the day before a public holiday (`NEXT_PUBLIC_DEMO_DATE`).
4. Ask Medisense: `get_admin_work` answers with the same counts and real dates.

## Order

0 → 1 → 2 → 3 → 4 → 5 → 6. Dates first because the reseed and business-day offsets change the state that
Phases 2 and 4 build on. Typecheck after each phase; full checks once, in Phase 6.
