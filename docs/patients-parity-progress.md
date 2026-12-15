# Patients parity: progress

Plan: [patients-parity-plan.md](patients-parity-plan.md). Branch `feat/patients-parity`. Screenshots in `.parity/pat` and `.parity/pat2` (ignored by git).

## Sections

- [x] 2. Back end: `GET /api/care/therapist/patients` (`server/my-patients.ts`, rules in `lib/live/my-patients.ts`), `GET/POST /api/visits/[id]/safety-read`, check-in refused until the precaution is read
- [x] 3. Page frame, header and cards
- [x] 4. Filters (search, program chips, Therapy / Setting / Stage, tabs; all kept in the URL)
- [x] 5. Table (groups, stage bar, next visit, goals, needs, one action, 10 a page, tick boxes, Message / Book next)
- [x] 6. Tidy: old `features/live/patient-list.tsx` removed (nothing else used it)
- [x] 7. Acceptance

## Decisions as built

- P3: the new-requests card left this page; a one-line link to Today shows when requests wait.
- P5: the precaution read is stored on the visit (`safetyRead`, optional). The panel "I have read the precaution" sits in every check-in: the unified session check-in, the session workspace, the visit sheet and the phone app. Each Check in button stays disabled until it's read, and the server refuses check-in without it (409). A precaution chip in the list opens the same panel for the next visit.
- Seeing this week = next visit before Monday 00:00 Brisbane. Its card splits by the next visit's type (assessment or session).
- Action order: Finish (report or assessment to sign) → Start review (review due, nothing booked) → Book next (active plan, nothing booked) → Prepare (visit this week) → Write notes (a note late) → Open.
- Name cells keep the initials circle from the frame (`data-no-photo`), not the app-wide name photos.
- Ask Medisense was not extended: the screen adds no new stored data, only derives from records the assistant already reads.

## Acceptance (15 Dec 2026)

- Unit tests: `lib/live/my-patients.test.ts`, 11 tests (stage, goals, needs, action, grouping, week end, sorting, card counts, no finance field). Full suite: 81 files, 1784 tests pass.
- Lint, type check and Prettier are clean on every file this work touched. `pnpm check` as a whole fails on `src/features/live/schedule/*`, the schedule session's unfinished work, not this branch's patients code.
- Browser, as Sarah Thompson (23 patients): the page matches the frame's layout; the No visit booked card sets `?tab=no-visit` and filters; `?stage=Review due&page=2` shows the last of 11; ticking two rows shows "2 selected · Message · Book next · Clear"; Book next opens the booking form for that patient; the Falls risk chip opens the precaution.
- Not exercised live, to avoid writing to real records on the shared database: sending a message, marking a precaution read, and the 409 at check-in. They are covered by the code paths above and should be tried on a test patient.
- `pnpm build` succeeds.
- Speed: the endpoint answered in about 12 s on the shared dev database, where the existing `/api/care/therapist` took 16–33 s at the same time.

## Test data created

None.
