# Admin portal rebuild: plan

Spec: `docs/admin-portal-spec.md` (the full brief, verbatim). References: `design-reference/Admin/*.png`.
Re-read both files after any autocompact. Tick phases off here as they land.

## Ground rules

- **Build on the live portal, don't fork it.** Admin pages run on MongoDB through `src/server/*` and `src/app/api/care/*`. Referrals (`intake.ts`, `referrals.ts`, `referral-accept.ts`), matching (`matching.ts`), held visits, close-off (`close-off.ts`), leave (`leave.ts`), scheduling (`scheduling.ts`, `schedule-view.ts`, `quick-book.ts`, `therapist-book.ts`), patient requests (`patient-requests`), records (`records.ts`) and audit already exist. Extend those modules and their UI in `src/features/live/*`. New Mongo fields go into the seeds so a fresh database shows the reference data.
- **Shell stays as it is.** Clinical Ink theme with the top bar by default, sidebar as an option (CLAUDE.md, 15 Dec). The references draw a sidebar; only the **menu items and badges** follow them.
- **Dates.** The brief's "today" is Thu 17 Dec 2026, and the reference data is written relative to that. Everything goes through `src/lib/clock.ts`: relative offsets from today in seeds, and `dt()`/`wd()` labels in static text, so the screens read correctly on any day.
- **Words.** "patient", "Did not attend", Australian English, no Clinic option, no funding or price on the therapist offer, admin never sees note text or drafts.
- **Speed.** Typecheck (`pnpm typecheck`) after each phase. `pnpm dev` runs in the background the whole time so each phase shows on localhost:3000 as soon as it's saved. Full `pnpm check && pnpm build` and the test suite run once, at the end.

## Image to screen map

| #   | Screen                                                | Reference  | Route (admin)                          |
| --- | ----------------------------------------------------- | ---------- | -------------------------------------- |
| 1   | Referrals inbox                                       | `654ca65a` | `/care/referrals`                      |
| 2a  | Add referral, sections 1–3                            | `fbdeaefa` | `/care/referrals/new` (or `/care/new`) |
| 2b  | Add referral, sections 4–7                            | `f228f48a` | same page                              |
| 2c  | Add referral, sections 8–9                            | `92e393e9` | same page                              |
| 3   | Referral detail and decision                          | `517806f2` | `/care/referrals/[id]`                 |
| 4a  | Match a therapist + offer panel                       | `a88af0f4` | `/care/referrals/[id]/match`           |
| 4b  | Therapist: new patient offer (sheet over My schedule) | `0520406f` | `/therapist/schedule`                  |
| 5   | Book a visit                                          | `2e2bbdb8` | `/care/schedule/book`                  |
| 6   | Change requests                                       | `8df0b856` | `/care/operations/changes`             |
| 7   | Cancelled and did not attend                          | `b34cd6a6` | `/care/operations/missed`              |
| 8   | Visits to close off                                   | `8897ac64` | `/care/operations/close-off`           |
| 9a  | Calendar, day, all therapists                         | `932d3573` | `/care/schedule`                       |
| 9b  | Calendar, day, filtered (Area: North)                 | `e79f79e6` | `/care/schedule?area=north`            |
| 9c  | Calendar, week, one therapist                         | `e98ac9c2` | `/care/schedule?view=week&t=…`         |
| 9d  | Visit popup                                           | `d3d92fb4` | dialog on the Calendar                 |
| 10a | Clinical oversight                                    | `ebf390bd` | `/care/oversight`                      |
| 10b | Clinical records, Assessments tab                     | `f050150d` | `/care/records`                        |
| 10c | Clinical records, Audit log tab                       | `2d2cb620` | `/care/records?tab=audit`              |
| 10d | Record view, Assessment tab                           | `27597638` | `/care/records/[id]`                   |
| 10e | Record view, Plan and goals tab                       | `9ed84d99` | `/care/records/[id]?tab=plan`          |
| 10f | Record view, Sessions tab                             | `dcc49a9c` | `/care/records/[id]?tab=sessions`      |
| 10g | Record view, Review and reports tab                   | `6a91470b` | `/care/records/[id]?tab=review`        |
| 11a | Work & approvals home                                 | `2e2cacd4` | `/care/operations`                     |
| 11b | Patient app requests                                  | `5b2b581a` | `/care/patient-requests`               |
| 11c | Failed texts                                          | `e71df972` | `/care/operations/failed-texts`        |
| 12  | Leave requests                                        | `227911df` | `/care/hr/leave`                       |

## Phases

Each phase: read the reference image(s), extend the server module + API, build or restyle the screen, wire the cross-role effects, seed the reference data, typecheck, check it on localhost.

### Phase 0: groundwork (short)

- Start `pnpm dev` in the background; confirm the admin role loads.
- Admin menu in `src/lib/navigation.ts` (`navigationFor("Admin")`), in reference order: Dashboard, Messages, Work & approvals (badge = Needs you today), Referrals (badge = open referrals), Patients, Clinical oversight (badge = open incidents) with Clinical records under it, Therapists, Calendar, Funding & billing, Reports. Older entries (Clinical work, Exceptions, Reminders, To book) move into More or redirect.
- One shared **queue counts** server function (`src/server/admin-queues.ts`) that every count card, badge and Calendar card reads, so numbers always agree.
- Shared rules module (`src/lib/live/admin-rules.ts`): business days, Brisbane hours 9–5, public holidays (Fri 25 Dec, Mon 28 Dec, Fri 1 Jan), short notice (< 2 business days), close-off limits (2 / +1 / +3 / +5), repeat alert (2 in a row), DVA 12 sessions or end date. Unit tests for these.
- Seed the reference people: Jo Marsh, Sam Rivera, Morgan Blake (admin), Neil Hensley (clinical lead), the 26 therapists in the Calendar, and the patients named in the screens (Liam Carter, Isla Douglas, Harper Nguyen, Isabella Kowalski, Muhammad Mateen, Lily Fletcher, Ava Lindqvist, Arslan Zafar, Mia Russo, Evelyn Brooks, and the rest).

### Phase 1: referral pipeline (sections 1–3)

- Referrals inbox: channel strip, stage cards that filter, search, channel chips with counts, Program and Owner filters, rows grouped by stage oldest first, check pills, red flags, one next action per row (Assign to me, Review, Check duplicate, Chase GP, Chase insurer), Copy website form link, Add referral.
- Add referral: nine sections with the left index, program-specific funding fields, same-as toggles, locations with their own fields, 17 services with "how often" rows (Nursing's own choices), live Checks panel, owner, Needs info vs Needs review on save, consent link texted. **The public website form writes the same record** (reuse the existing referral form fields).
- Referral detail: header, five-step progress bar, summary, clinical check (clinical lead only, when behaviours or risk is Yes), decision per service (Accept / Waitlist with reason + review date and a task / Decline with reason), editable message to family + referrer, Checks, Activity, Documents. Accept creates the patient with "Needs a therapist".
- Remove the "Referrals" filter from the Patients page; Ready to match = "Need a therapist" there.

### Phase 2: matching and the therapist offer (section 4)

- Match page: what the patient needs, school-holiday note, must-haves with "Show why" for hidden therapists, ranked cards (travel, strengths, room, first free time), offer panel with three suggested times, note, Send offer.
- **Therapist side:** offer sheet over My schedule with answer-by time, no funding or price; Accept and book / Suggest a time / Ask admin / Decline with reason. Accept books the first visit, adds the patient to My patients, texts the booking contact; decline or 1 business day without an answer returns it to admin (Offers waiting queue).

### Phase 3: Book a visit (section 5)

- One form, reached from Calendar, patient, change request, referral and free time. Who / What and where (no Clinic) / When with end time and limited repeats / Tell people / note. Therapist's day mini timeline with travel, spare time and hatched pending offers. Live checks. DVA funding warning with "Create task: new GP referral".
- Replace the three live Book buttons with this form.

### Phase 4: Calendar (section 9)

- Day view all therapists: count cards linking to their queues, groups by service (collapsible), compact rows, visits coloured by type, tick / amber pencil, cancelled crossed out, hatched leave and out-of-hours, current-time line, not-working line, legend. Toolbar: Day/Week/Month, Today and arrows, Find a therapist, Group by Service or Area, Area, Free time only. Remove the old "To book" and "Exceptions" panels.
- Filtered day: taller rows with travel chips, free-time blocks (click → Book a visit prefilled), cancelled-moved-to.
- Week view, one therapist: kilometres per day, offer waiting (dashed), held times (dashed), change requested, public holiday hatching, side panel (this week, needs attention, coming up). Drag to move runs the Book a visit checks.
- Month view: simple counts per day per therapist group.
- Visit popup: details, Before this visit (Resend), messages to the family, history, actions (Move, Change therapist, Message, Cancel visit, Open patient); no close-off for admin.

### Phase 5: Work & approvals queues (sections 6, 7, 8, 11)

- Work & approvals home: Needs you today (Mine / Team), all-queue cards, side panels. Counts from Phase 0's shared function.
- Change requests: rules strip, New / Waiting on family groups, amber after 1 business day, detail with requester's words, booked vs asked, checked times (Best / Tight), Offer times / Book one now / Decline, Call. **Patient app and therapist portal both create requests here**; after it's done the visit moves, the therapist is notified, the family sees the new time. A confirmed cancel moves to Cancelled and did not attend.
- Cancelled and did not attend: number cards, Needs you / On hold, short-notice calculation, 2-in-a-row alert, detail with history, to-do (therapist told auto-ticked), Rebook / Put on hold / Close the referral, Workers Comp case-manager step. Fed by the therapist's close-off and by cancellations.
- Visits to close off: escalation cards, one row per therapist, detail with late visits and reminder history, Send reminder (lands in the therapist's Tasks/notifications), Book catch-up time. Admin can't close off.
- Patient app requests: contact / address / health info, on file vs after approval, where it goes; health info shows on the therapist's next visit as "New health info". Decline / Ask the family / Approve.
- Failed texts: two groups, detail with what it held up, number check (10-digit mobile, no landline), Save and resend, update everywhere.

### Phase 6: Leave requests (section 12)

- Requests strip, detail table with a plan per clashing visit (move same therapist / cover by same-service therapist with free time and travel), "Choose what to do" in red, Approve disabled until all planned, side panels. Approval moves visits, texts families, tells cover therapists, blocks the calendar. Therapist leave requests from their portal land here.

### Phase 7: Clinical oversight and records (section 10)

- Clinical oversight: five cards, open incidents with NDIS reportable decision, therapist table, therapist panel with Reassign / Remind / Escalate (to Neil), clean-up notes.
- Clinical records list: seven tabs with counts, status chips, Therapist / Program / Service / Date filters, per-tab columns from the spec table, Export list, Audit sample.
- Audit log tab: cards, unusual activity highlighted, filters, Export log, read-only.
- Record view (read-only admin): progress bar, four tabs (Assessment, Plan and goals, Sessions, Review and reports), Admin actions card, audit, "Who can see what", lock notes. Every view and download writes an audit event. Admin never gets note text or drafts from the API (enforced server side, with a test).
- Replace the live "Clinical work" page; old routes redirect.

### Phase 8: finish

- Cross-role walk-through: website referral → inbox → decision → match → therapist accepts → Calendar shows the visit → family change request → admin offers times → patient app picks → close-off → oversight counts.
- Every count agrees across Work & approvals, Calendar cards, menu badges and the queue screens.
- Ask Medisense knowledge tools: add tools for referrals, queues, leave and close-off.
- `pnpm check && pnpm build`, the test suite, fix everything, then a final screen-by-screen comparison with the references.

## Order and why

Phase 0 first (counts, rules, seed, menu), because every later screen reads them. Then the referral → match → book chain (1–3), since it creates the data the Calendar and queues show. Calendar (4) next, then the queues (5–6) that it links to, then the read-only clinical side (7). Heavy checks only in Phase 8.

## Open questions (defaults chosen, change if wrong)

1. Shell: keep the top bar as default and match the reference menu items (not switch the admin to the sidebar).
2. Dates: the reference data moves with today, so "today" is the real date rather than fixed at Thu 17 Dec.
3. Assumptions in the spec's checklist are built as written (clinical check only when behaviours or risk is Yes, decisions per service, the time limits, Workers Comp insurer approval before accept, agreement before the second visit).

## Status (20 Dec 2026)

All phases built. Every screen in the image map has a route, and the shared workflow state (`/api/care/flow`) connects admin, therapist and family.

- Admin: Referrals inbox, Add referral, Referral detail, Match, Book a visit, Calendar, Work & approvals, Change requests, Cancelled and did not attend, Visits to close off, Patient app requests, Failed texts, Leave requests, Clinical oversight, Clinical records (7 tabs with Audit log) and the read-only record (4 tabs).
- Therapist: offer banner and sheet on Today, Schedule and Patients; "New health info" banner (`health.read`); leave from Profile also creates a workflow leave request.
- Family (patient portal): Appointments asks for changes and picks offered times; Care sends health, phone and address updates for approval.
- Ask Medisense: `get_admin_work` tool (`src/lib/knowledge/admin-work.ts`).
- Tests: `src/lib/admin-flow/rules.test.ts` (business days, close-off, leave, failed texts, health info, cancellations, counts).
