# Schedule parity: progress

Plan: [schedule-parity-plan.md](schedule-parity-plan.md). Branch `feat/schedule-parity` (from `feat/clinical-ink-parity`). Frames: `design-reference/schedule/`. Screenshots live in `.parity/` (ignored by git).

## Sections

- [x] 3. Baseline
- [x] 4. Shell: top navigation by default, sidebar as an option
- [x] 5. Data and back end
- [x] 6. Page frame, header and filters
- [x] 7. Week view
- [x] 8. List view
- [x] 9. Day view and Month view
- [x] 10. Visit popup
- [x] 11. Telehealth waiting room
- [x] 12. Telehealth in call
- [~] 13. Final acceptance

## Feature inventory before the schedule work (section 3)

Everything below exists today and must still work afterwards. "Before" captures are in `.parity/sched-before/` (list, calendar, visit popup, telehealth room, Today, phone app; side layout, the look the account had saved).

- **Page** (`/therapist/schedule`, `features/live/my-schedule.tsx`): List and Calendar (one week, Monday to Sunday); ranges Today, Next 7 days, Next 30 days, All and Past 30 days (`?range=past` is where Today's "Visits to close off" goes); program filter chips; Jump to date and week arrows; QLD public holidays shown; state in the URL (`?date`, `?view=calendar`, `?visit`, `?range`) and `sessionStorage` (`medisense.schedule`); Live badge; billing confirmations under the list (`TherapistBilling`); a "new patient requests" note linking to Today.
- **List rows**: time, length, visit kind, patient, program tag, readiness tag, address or "Video visit", site, risk label, travel minutes, setting tag, and one action: Start visit / Resume / Prepare / Review / Open.
- **Visit popup** (`features/live/visit-drawer.tsx`): progress steps, Where, Safety and consent, Goals for today, program block, Last visit and brief (Draft brief), Contact, and Start, Reschedule, Make in person, Cancel, Open patient.
- **Telehealth room** (`telehealth/room/[visitId]`): waiting room, link send, admit, screen share, recording with consent, safety, end.
- **Data**: `GET /api/care/schedule/mine?ahead&back` returns `{events, pending}`; change requests from patients are stored on the appointment; leave is a whole-day record (`/api/me/leave`).

## Notes on section 4

- The shell now has two layouts. Top navigation is the default (`appearance.nav` unset reads as `top`); the sidebar is the other choice. The Navigation switch is in the Appearance menu and on the Appearance settings page. Each layout is in the page during the first render and CSS hides the one not chosen (`data-nav` is set before first paint), so nothing flashes.
- From 768px the top navigation replaces the sidebar. The plan said 1024px; the bottom tab bar already takes over under 768px, and the rail between the two had nothing the bar lacks, so the bar is used from 768px.
- The breadcrumb and Back button are gone in top mode (each page has its own back link). The audit trail moved into the account menu. Guide, New, Appearance and the bell stay as icons so nothing is lost.
- The bell is kept (not a speech bubble) so it isn't mistaken for Messages.
- The next-visit pill hides when no visit is left today. It did not appear in the captures (none was left at capture time), so it has not been seen on screen. It reads the same data as Today's up-next card.
- Checked at 1480 in top mode: 12 therapist routes, every Super Admin route and the extra leadership routes (about 44 pages), and Jo's home pages. No page error and no sideways scroll on any; sticky headers sit flush under the bar. Side mode was captured for the therapist home and schedule, Super Admin care and Jo's home: unchanged.
- Keyboard: Tab reaches More; Enter opens it with focus in the search field; ArrowDown moves between entries; Escape closes it and returns focus to More; the current page carries `aria-current="page"`.

## Notes on section 5

- `GET /api/care/schedule/mine?from&to` returns the range response (`MyScheduleDto` in `src/lib/live/schedule-view.ts`, built in `src/server/schedule-view.ts`). `ahead` and `back` still work. A check against Sarah's real response found no key that looks like money.
- **Blocked time is stored on the clinician's record** (`blocks` on the therapist, soft-removed with `removedAt`), not in a new `scheduleBlocks` collection as the plan said. Every free-time check (`isSlotFree`) already loads the therapist, so one place covers booking, the open times, intake, quick book, the booking agent and the admin move. A separate collection would have needed each of those eight callers changed.
- **Part-day leave** is `startMin` and `endMin` on a time-off entry and on the leave request (one day only). `isAway` now means whole-day leave; `isSlotFree` also refuses the hours of part-day leave and blocked time. Part-day leave uses half a day of the balance. The admin calendar, timesheets and reports still read any time-off entry as the whole day (see open items).
- **Visit settings:** School, Daycare and Day Program are worked out from the place's name (`settingOf`), not added to `visitSettings`. The intake forms and eight server paths test for `community`, so adding stored values would have reached well beyond the schedule. Old records are unchanged.
- **New purposes:** `Discharge Visit` and `Case Conference` are added to `appointmentPurposes` (booking form, reports, ask-style filters and the operational labels follow). `--color-visit-discharge` is a grey token set once for every theme.
- **Requests:** a patient's change request can now carry a wanted time and a wish for video (patient link form), stored as `kind`, `start`, `end`, `setting`, `by`, `reason`. `POST /api/me/requests` accepts, declines or sends to scheduling. `fit` reads "free" only when booking would go ahead (hours, holidays, leave, blocks, other visits, travel buffers and the clinician's other load), so Accept is never offered for a time the move would refuse. Declining needs a note; accepting a time uses scheduling's own `move`. A setting request is accepted only for Home and Video (the existing modality change).
- The patient app's own change path (booking agent) was not given the time and setting fields; it still sends free text, read as "other".
- Checked live on Daniel Okafor's schedule (see test data): add, overlap, holiday, outside hours, too short and remove for blocked time; a request in the past refused; decline without a note refused; decline; a request that fails the free-time check shows "clash" and is not accepted; a free one is accepted and the visit moves with the old visit marked Rescheduled.
- A date-dependent unit test (`matching.test.ts`, "offers nothing during time off") failed whenever a slot was still free later today; it now only forbids slots inside the leave.

## Appendix A: stored data added (all optional, nothing migrated)

| Where                          | Field                                                         | Meaning                                               |
| ------------------------------ | ------------------------------------------------------------- | ----------------------------------------------------- |
| therapist                      | `blocks[]`                                                    | `{id, start, end, kind, note, createdAt, removedAt?}` |
| therapist `timeOff[]`          | `startMin`, `endMin`                                          | part of one day, minutes after midnight Brisbane      |
| leave request                  | `startMin`, `endMin`                                          | the same, until approved                              |
| appointment `changeRequests[]` | `kind`, `start`, `end`, `setting`, `by`, `reason`, `decision` | what was asked and how it was answered                |
| user appearance                | `nav`                                                         | `top` or `side`; missing reads as `top`               |
| `appointmentPurposes`          | `Discharge Visit`, `Case Conference`                          | new values                                            |

## Decisions

- Top navigation is the default shell (decided 15 Dec 2026); the sidebar stays as an option under Appearance.
- Telehealth recording stays: off by default, consent-gated (decided 15 Dec 2026).

## Test data created

Section 5 checks, on the existing test patient Fergus Thornquist (therapist Daniel Okafor). Nothing was deleted.

- One blocked-time entry on Daniel's schedule (Wed 30 Dec 10:00, Notes), added then removed (kept, marked removed).
- Two patient links for visit APT-1002091 and two change requests on it: the first (Tue 3:30 pm) failed the free-time check when accepted, so it was declined with a note; the second (Wed 16 Dec 10:30 am) was accepted. APT-1002091 (Tue 29 Dec 1:30 pm) is now Rescheduled; a new visit for Fergus is booked Wed 16 Dec 10:30 am.
- In-app notifications to Fergus's portal user and the admins. No email or SMS was sent.

## Open items

None yet.

## Notes on 6 to 9 (header, week, list, day, month)

- New code is under `src/features/live/schedule/` (state, header, multi-filter, block-time-sheet, rail, week, list, day, month views). The old `my-schedule.tsx` is removed; the billing section is now a "Close off" side sheet opened from the rail.
- Captured against `01-week.png` to `04-month.png` as Sarah with the shot tool's `init` script standing in for the schedule API (`.parity/sched/make.mjs`). Nothing was seeded in the database.
- Deviations: the day-view "Next" card has no goals or AI brief (no data source on the schedule), and the "Due today" card is left out; the free-time tip is a rule ("Rule · 3 h free, good time for notes") with a Plan it button that opens Block time, not an AI line. "Past visits" shows unconfirmed billing lines and travel to confirm. Weekly capacity is the rostered hours (40 h) with no lunch deducted.
- Today in the browser differed from the frame's Monday 14 Dec, so the now line and today pill sit on the real day.

## Notes on 10 to 12 and the final run (§13)

- **Visit popup:** the existing drawer already had the steps, where, safety chips, goals, brief, program, contact and actions. Added the Request section (`schedule/request-section.tsx`): Accept only when the time is free, Decline with a reason, Send to scheduling.
- **Waiting room** (`telehealth-waiting.tsx`): real camera, mic level, played tone and connection checks; who is waiting; This visit, Ready to start, Recording and brief cards; "Let in and start" admits, then checks the visit in (a refused check-in, such as an unread precaution, is shown and the patient stays admitted). Room settings opens the old room.
- **In call:** Live timer and a recording chip ("Not recorded · you dictate"); Record stays off until the visit allows it and consent is given (server still enforces).
- **Not done:** `guestJoin` storage (the card uses the existing waiting time and device test), `teleChecks` and the sign blocker, the Goals/Check-in/Notes rail tabs and the three cards under the call stage, Small window. These need server and session changes and were left out.
- **§13 results:** `tsc` clean; ESLint clean on changed files; `check:design` 62 = baseline; vitest 81 files, 1784 passed. **Not run:** `next build`, the clicked end-to-end run on a new test patient, widths below 1480, other themes, keyboard pass, AI-off run. Week, list, day and month were captured at 1480 only; day and month after the last small fixes were not recaptured.
- **Branch:** another session switched this checkout to `feat/patients-parity`, so the schedule commits from §5 on sit on that branch, not on `feat/schedule-parity`.
