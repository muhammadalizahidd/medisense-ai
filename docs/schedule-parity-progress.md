# Schedule parity: progress

Plan: [schedule-parity-plan.md](schedule-parity-plan.md). Branch `feat/schedule-parity` (from `feat/clinical-ink-parity`). Frames: `design-reference/schedule/`. Screenshots live in `.parity/` (ignored by git).

## Sections

- [x] 3. Baseline
- [x] 4. Shell: top navigation by default, sidebar as an option
- [ ] 5. Data and back end
- [ ] 6. Page frame, header and filters
- [ ] 7. Week view
- [ ] 8. List view
- [ ] 9. Day view and Month view
- [ ] 10. Visit popup
- [ ] 11. Telehealth waiting room
- [ ] 12. Telehealth in call
- [ ] 13. Final acceptance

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
- The next-visit pill hides when no visit is left today. It could not be shown live: every booked visit on Sarah's record today has already ended. It uses the same data as Today's up-next card.
- Checked at 1480 in top mode: 12 therapist routes, every Super Admin route and the extra leadership routes (about 44 pages), and Jo's home pages. No page error and no sideways scroll on any; sticky headers sit flush under the bar. Side mode was captured for the therapist home and schedule, Super Admin care and Jo's home: unchanged.
- Keyboard: Tab reaches More; Enter opens it with focus in the search field; ArrowDown moves between entries; Escape closes it and returns focus to More; the current page carries `aria-current="page"`.

## Decisions

- Top navigation is the default shell (decided 15 Dec 2026); the sidebar stays as an option under Appearance.
- Telehealth recording stays: off by default, consent-gated (decided 15 Dec 2026).

## Test data created

None yet.

## Open items

None yet.
