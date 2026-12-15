# Schedule parity plan

**For:** Claude Sonnet 5.5, working alone in this repo.
**Goal:** the therapist's Schedule (`/therapist/schedule`), its visit popup and the telehealth room look and behave exactly like the frames in `design-reference/schedule/`, with real data and nothing that works today broken. The frames' top navigation becomes the default shell for every staff page, with the sidebar kept as an option (section 4).
**Branch:** `feat/schedule-parity`, made from `feat/clinical-ink-parity`, because this work builds on the Clinical Ink theme there. Don't work on `main`.

Read before starting:

1. `design-reference/schedule/README.md`: the spec, and the list of frames. Open every PNG.
2. `CLAUDE.md` and `CLAUDE.design.md`, §13 (Clinical Ink) above all. Where a frame conflicts with them, section 1 of this plan says which wins.
3. `docs/reference-ui-parity-progress.md`: decisions already made for the therapist side (visit drawer, Today, AI suggestions). Keep them.
4. The current code, listed in section 2.

---

## 0. How to work

- **One section at a time, in order.** After each one: run `npx tsc --noEmit`, capture the screen with `node scripts/parity-shot.mjs` and look at it beside its frame. Fix anything off, then commit with a lower-case Conventional Commit of at most 72 characters and no attribution trailers. Tick the section in `docs/schedule-parity-progress.md`, which you create in section 3. Tell the user in one line when each section is committed.
- **Run the full checks once, at the end** (section 13): tests, lint, build, phone layouts and themes.
- **Don't stop between sections.** Stop only if a step would delete or rewrite stored records, needs a credential you don't have, or reaches one of the decisions in section 1 that still has no answer.
- **Don't push.**

### Shared database rules (non-negotiable)

- `CONNECTION_STRING` points to a remote, shared database. Never write a migration, bulk update, reseed or delete. Every new field is **optional** and is read with a default, so old records keep working.
- Never seed the frame's visits into the database. Screens are compared by layout, not by data. To show a state the data doesn't have (a change request with a new time, leave in the afternoon), use the shot's `init` script to stand in for the API response in the browser, as the parity work did (see the `.parity/s15/*.json` shots).
- Write tests only on test patients (`src/lib/live/test-patients.ts`, accounts in `docs/MANUAL_TEST_GUIDE.md`). Signing is permanent, so use a new test patient for the full run in section 13 and list everything you create in the progress file.
- Don't send SMS or email to real addresses. Harper Nguyen's account email looks real: never accept or decline a request on her record.
- Don't print, commit or copy anything from `.env.local`.

---

## 1. Decisions

D1 and D2 were decided by the user on 15 Dec 2026. The others are defaults: use them and record them in the progress file.

| #   | Frame shows                                                                                           | Conflict                                                                                                                                              | Do this                                                                                                                                                                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | A **top navigation bar** (logo, Today … More ▾, next-visit pill, AI, messages, avatar) and no sidebar | Every screen uses the sidebar today, and CLAUDE.design §7 and §13 describe it.                                                                        | **Decided:** top navigation is the **default for the whole website**, every staff role and page. The sidebar stays as an option each person can switch to under Appearance. Built in section 4. Update CLAUDE.design §7 to say so.                                           |
| D2  | "Telehealth calls are not recorded; only the therapist's dictation is kept."                          | The app can record calls today (off by default, consent-gated, with a Recordings page). CLAUDE.design §12 keeps "recording off by default" as a rule. | **Decided:** keep recording as it works today: **off by default**, possible only after everyone present consents, the badge visible to everyone, reviews logged in Recordings. Dictation is kept as well. The spec's rule line is replaced by this (see sections 11 and 12). |
| D3  | Sparkle icons for AI (top bar, "AI brief", free-time tips)                                            | CLAUDE.design §6: no sparkles. AI uses the hollow-diamond mark.                                                                                       | Use `AiMark` / the diamond everywhere a sparkle appears.                                                                                                                                                                                                                     |
| D4  | Free-time tips ("Good time for notes…", "Isabella has no visit booked…") drawn as AI                  | They are counts and rules, not model output. CLAUDE.md: anything labelled AI must really call AI.                                                     | Label them **Rule** (`RuleMark`), same wording, no AI mark.                                                                                                                                                                                                                  |
| D5  | Blue "Let Ava in and start" button                                                                    | The accent (green) is the primary action's colour; blue is not a token for buttons.                                                                   | Primary button (`variant="primary"`), full width.                                                                                                                                                                                                                            |
| D6  | "Encrypted · Australian servers", "42 Mbps"                                                           | Video is simulated today ("Demo only · simulated video"). The app must not claim what isn't true.                                                     | Show "Encrypted · Australian servers" only if a config flag says the video provider is set up so; otherwise show the existing "Demo only" badge. Show Mbps only from `navigator.connection.downlink` when the browser gives it; otherwise "Connection checked".              |
| D7  | Striped leave, blocked and holiday cells                                                              | Striping needs `repeating-linear-gradient`; gradients are banned in components.                                                                       | Add two utilities in `globals.css`, `.hatch-away` (leave and blocked) and `.hatch-closed` (holidays), built only from tokens, with a value in every theme. Add them to the `check:design` allowlist with a comment. Components use the class names only.                     |
| D8  | "Not confirmed by client"                                                                             | Say "patient".                                                                                                                                        | "Not confirmed by patient".                                                                                                                                                                                                                                                  |
| D9  | Frame data (Arslan, Ava, the 6 h 45 week…)                                                            | Live data differs.                                                                                                                                    | Match layout, wording and states, not the figures.                                                                                                                                                                                                                           |
| D10 | Admin books; the therapist "can block time and accept or review requests"                             | Today therapists can only _ask_ scheduling to change a visit.                                                                                         | New: a therapist may **accept** a patient's change request on their own visit when the new time fits (section 6). Anything else still goes to scheduling.                                                                                                                    |
| D11 | Below the schedule today: `TherapistBilling` (delivery and travel to confirm)                         | Not in the frames; the List view's "Past visits · Close off" card covers it.                                                                          | Remove it from the page. **Close off** opens it in a side sheet (same component, no prices). Today's "Visits to close off" link opens the List view with Past 30 days and that sheet.                                                                                        |

---

## 2. What exists today, and the gap

| Area                         | Today                                                                                                                                                                                                                            | Gap                                                                                                                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page                         | `src/app/therapist/schedule/page.tsx` → `src/features/live/my-schedule.tsx` (554 lines): List or Calendar (a week grid), program chips, range chips, date input, `TherapistBilling` below.                                       | Four views (List, Day, Week, Month), a right panel for each, the new header, the dropdown filters and Block time.                                                                                    |
| Data                         | `GET /api/care/schedule/mine?ahead&back` → `mySchedule()` in `src/server/scheduling.ts`: events only (`ScheduleEventDto` in `src/lib/live/scheduling.ts`) plus a pending count.                                                  | Blocked time, part-day leave, holidays, weekly hours, structured requests and readiness, all in one response for a date range.                                                                       |
| Visit kinds                  | `appointmentPurposes`: Initial Assessment, Assessment Continuation, Treatment Session, Review, Telehealth Consultation. `visitKindOf()` in `components/ui/care-tags.tsx` maps them to session, assessment, review and meeting.   | **Discharge** and **Meeting** (case conference) need to be bookable and shown.                                                                                                                       |
| Settings                     | `visitSettings`: clinic, home, telehealth, community.                                                                                                                                                                            | School, Daycare and Day Program as their own values.                                                                                                                                                 |
| Blocked time                 | None stored. `flags.kind = "blocked"` means "can't deliver".                                                                                                                                                                     | A store, an API, and booking that respects it.                                                                                                                                                       |
| Leave                        | Whole days (`TimeOff {from, to}` on the therapist; leave requests in `server/leave.ts`).                                                                                                                                         | Part of a day ("Leave from 12 pm", "afternoon").                                                                                                                                                     |
| Holidays                     | `src/lib/live/holidays.ts` has QLD days, including "2026-12-28 Boxing Day holiday".                                                                                                                                              | Show on every view and in the Closed days list. Label visits moved off a holiday.                                                                                                                    |
| Requests                     | `changeRequests: {at, note, resolved}` on the appointment. Free text from the patient link (`publicAppointmentAction`) or the clinician (`clinicianChange`). Only admin resolves them.                                           | A requested time or setting, who asked, a "fits / clash" check, Accept and Review for the therapist, and the patient told automatically.                                                             |
| Travel                       | `travelPlan.bookedMinutes` → `travelMinutes` on the event.                                                                                                                                                                       | "Drive 22 min · leave 11:35" before home visits (computed from it).                                                                                                                                  |
| Visit popup                  | `src/features/live/visit-drawer.tsx` + `/api/visits/:id/drawer`, built in the parity work: steps, Where, Safety and consent, Goals, program block, Contact, Start, Reschedule, Make telehealth, Cancel, Open patient.            | Mostly done. Check it line by line against the spec in section 10.                                                                                                                                   |
| AI brief                     | `aiBrief` on the appointment, `/api/visits/:id/ai-briefing`, already used by Today.                                                                                                                                              | Reuse it in the Day view, the waiting room and the call.                                                                                                                                             |
| Due today, notes, follow-ups | `/api/care/workspace` and `/api/care/coordination`, used by Today.                                                                                                                                                               | Reuse them for the Day view's Due today.                                                                                                                                                             |
| Telehealth                   | `/telehealth/room/[visitId]` → `src/features/live/telehealth-room.tsx`, `src/server/telehealth.ts` (`hostSchema`: suitability, send-link, admit, add-participant, screen-share, recording, transcript, connection, safety, end). | New waiting-room and in-call layouts, device checks, guest device and link, admit that also checks the visit in, the Goals / Check-in / Done / Notes panel, and telehealth checks that gate signing. |

Files to read before section 5: `my-schedule.tsx`, `schedule-calendar.tsx`, `visit-drawer.tsx`, `visit-sheet.tsx`, `today/up-next.tsx`, `today/right-rail.tsx`, `today-page.tsx`, `components/care/visit-row.tsx`, `components/ui/care-tags.tsx`, `server/scheduling.ts` (`scheduleBoard`, `mySchedule`, `clinicianChange`, `publicAppointmentAction`, `addLeave`), `server/open-times.ts`, `server/leave.ts`, `server/visit-drawer.ts`, `server/telehealth.ts`, `lib/live/holidays.ts`, `features/live/unified/session-goals.tsx`.

---

## 3. Baseline

- Create the branch and `docs/schedule-parity-progress.md`, with sections 3–13 as checkboxes, a Decisions list, "Test data created: none yet" and Open items.
- Capture "before" images of `/therapist/schedule` (List and Calendar), one visit popup, `/telehealth/room/<a telehealth visit>`, `/therapist` (Today), `/mobile/therapist`, and every route in `navigation.ts` for the therapist, Jo, Neil and leadership at 1480 (for the shell change in section 4). Store them in `.parity/sched-before/`.
- Write a **feature inventory** of the current schedule, room and popup into the progress file: every button, saved action and API call. Section 13 checks that each one still works or says where it moved.
- Commit: `docs: start the schedule parity plan`.

---

## 4. Shell: top navigation for the whole website, sidebar as an option

Decided by the user (D1). This changes every staff page, so it gets its own commits and its own checks before the schedule work starts.

### 4.1 The setting

- Add `nav: "top" | "side"` to `Appearance` in `src/app/theme-script.tsx`. **The default is `"top"`.** A saved appearance without `nav` reads as `"top"` too: the user wants top navigation as the default now, including for people who saved a theme earlier.
- Add `nav` to the `/api/me/appearance` schema as optional, so old saved appearances stay valid. It is saved and loaded like theme and density (`localStorage` plus the user's profile).
- The theme script sets `data-nav="top|side"` on `<html>` **before first paint**, the way `data-density` is set, so the page never jumps from one layout to the other. Embedded pages (`data-app-embed`) and the phone apps ignore it.
- **Switch:** a "Navigation · Top bar · Side bar" segmented control in the Appearance menu (`components/shell/theme-menu.tsx`) and on the Appearance settings page (`features/appearance/appearance-settings.tsx`). It applies at once, with a 260 ms transition (none under reduced motion), and is saved through `saveAppearance` and `persistAppearance`.
- Unit tests: the default, an old saved appearance with no `nav`, and the attribute the script sets.

### 4.2 The top navigation bar (`components/shell/top-nav.tsx`)

Frame `01-week.png`, top: one white bar, `bg-surface`, a hairline below, about 72px tall. Put that height in a token `--topnav-h` and set `--topbar-h` from it when `data-nav="top"`, so every sticky header under the bar (tabs, table headers, rails) stays in place. Grep for hard-coded offsets (`top-15`, `top-[…]`) and move them onto the token.

Left to right:

1. **Logo mark** (the M tile) and "Medisense" in bold sans. It links to the role's home (`roleHome`).
2. **Menu items** for the signed-in role, from the **same source as the sidebar**: `navigationFor(role, access, { liveOnly })` in `src/lib/navigation.ts`. Never keep a second list.
   - Each item: icon and label, with the count pill the sidebar shows (Notes 8, Follow-ups 2, Messages 3), from the same counts.
   - Active item: `bg-accent-tint`, accent text and a 3px accent bar along the bottom edge (frame: Schedule). Hover: `bg-sunken`.
   - **Which items sit in the bar:** the role's first section (for the therapist: Today, Schedule, Patients, Notes, Clinical, Follow-ups, Messages). Everything else goes under **More ▾**, a menu (`shadow-overlay`) with the sidebar's group headings and items, so nothing on the sidebar is lost. Admin, whose menu is long, gets its first section in the bar and its other groups in More. Office roles with "Sample" groups keep that label inside More.
   - **When the bar is too narrow:** measure with a `ResizeObserver` and move items from the right end into More one at a time. Never wrap to a second line and never scroll sideways.
   - Menu search: a "Search the menu" field at the top of More, with the same filtering the sidebar's search has.
3. **Next-visit pill** (therapists only): the next visit today, "12:00 Arslan" and a **Start →** button inside an accent-tint pill, from the data Today's up-next card uses. Start goes where Today's Start goes: telehealth to the room, otherwise the session page. Hidden when there is no visit left today. Under 1280px it drops the name.
4. **Ask Medisense:** an icon button with the hollow diamond (D3), `aria-label="Ask Medisense"`, opening the assistant panel. ⌘K still opens it.
5. **Notifications:** the existing notification centre with its unread badge, as an icon button. Keep the bell icon so it isn't confused with Messages, and note it in the progress file. The frame's speech bubble is the one intended difference.
6. **Account:** the avatar circle (`bg-avatar text-on-avatar`, initials or photo). Its menu holds the name and role, Appearance (with the new Navigation switch), Guide, Audit trail, "+ New" (quick add) and Sign out.
   - These are the parts of today's top bar that the frame doesn't show, so none is lost. The breadcrumb and Back go: every page keeps its own back link in its header.
   - The quick-add and audit keyboard shortcuts still work.

### 4.3 Layout in each mode

- **`data-nav="top"`:** no sidebar. The page uses the full width with the 40px desktop gutter (CLAUDE.design §7), and the content keeps its existing maximum width where it has one.
- **`data-nav="side"`:** exactly today's shell (sidebar plus top bar). Nothing changes for people who pick it.
- **Under 1024px, both modes** use today's drawer and bottom tab bar. The top bar shows only the logo, the next-visit pill (time only), Ask, notifications and the avatar, plus a menu button that opens the existing drawer.
- **Not affected:** `/login`, the patient portal (`/my`, `/patient/…`), the phone apps (`/mobile/…`), embedded pages and the video room's dark stage. `useStaffPage()` in `components/shell/chrome.tsx` already decides which pages get the shell: branch there.

### 4.4 Docs and rules

- Update `CLAUDE.design.md` §7 ("Shell") and §13: the top navigation is the default and the sidebar is an option. Add a decision line, "decided 15 Dec 2026". Update `CLAUDE.md`'s shell notes to match.
- The Clinical Ink rule "244px sidebar at 100%" applies only in side mode.

### 4.5 Check before moving on

The change touches every staff page, so check them all before section 5:

- Write a shot list of **every route in `navigation.ts`** for the therapist, admin (Jo, Neil) and leadership roles. Capture each at 1480 in **both** modes.
- No page error, no sideways scroll, and sticky headers sit flush under the bar.
- Open More on each role: every sidebar item is reachable.
- Switch modes from the Appearance menu and refresh: the choice holds, and there is no flash of the other layout.
- Keyboard: Tab through the bar; More opens with Enter, Arrow keys move inside it and Escape closes it with focus returned; the current page has `aria-current="page"`.
- Run the permission tests (`route-permissions.test.ts`): hidden pages stay hidden in More.

Commits: `feat(shell): top navigation with a side bar option`, then `docs: top navigation is the default shell`.

---

## 5. Data and back end

Pure helpers go in `src/lib/live/schedule-view.ts`, with unit tests in `schedule-view.test.ts`. Server code goes in `src/server/schedule-view.ts`. Add every new field to Appendix A of the progress file.

### 5.1 One response for a date range

`GET /api/care/schedule/mine?from=YYYY-MM-DD&to=YYYY-MM-DD` (keep `ahead` and `back` working for old callers; at most 400 days in all). It returns:

```ts
type MyScheduleDto = {
  from: string;
  to: string;
  events: ScheduleEventDto[]; // as now, plus the fields below
  blocks: {
    id: string;
    start: string;
    end: string;
    kind: "Notes" | "Travel" | "Meeting" | "Admin";
    note: string;
  }[];
  away: {
    from: string;
    to: string;
    startMin: number | null;
    endMin: number | null;
    label: string;
  }[]; // approved leave, part-day aware
  holidays: { day: string; name: string }[]; // QLD, inside the range
  hours: { weekday: number; start: number; end: number }[]; // the therapist's weekly hours (for "37 h 30")
  requests: ScheduleRequestDto[]; // open requests on this therapist's visits, any date
  pending: number; // new patient requests, as now
};
```

New fields on `ScheduleEventDto`, all computed and none stored:

- `kind`: `"assessment" | "session" | "review" | "discharge" | "meeting"`, from the purpose (5.2).
- `setting`: Home | Telehealth | Clinic | School | Daycare | Day Program | Community.
- `readiness`: `{ id: "consent" | "address" | "access" | "confirm" | "change" | "ready"; label: string }[]`. Reuse the rules Today uses for its readiness tiles (section 6 of the parity work), so both screens agree.
- `movedFrom`: `{ day: string; holiday: string | null } | null`, from `moved.from`.
- `done`: a completed visit (for the faded ✓ in Month).

**Finance:** the DTO carries no price, rate, payer, claim or invoice field. Add a test that walks the JSON and fails on keys matching `/price|rate|amount|fee|invoice|claim|payer/i`.

Keep `cached()`, but key it on `from` and `to`. Publish `care` events as now, so the page refreshes live.

### 5.2 Visit kinds and settings (additive)

- Add `"Discharge Visit"` and `"Case Conference"` to `appointmentPurposes`. Update `visitKindOf` so "discharge" maps to `discharge` and "conference" or "meeting" to `meeting`. Add `visitKinds.discharge` and a token `--color-visit-discharge` (a grey, valued in every theme; check contrast with the existing token test). Check every `switch` or `Record` over `AppointmentPurpose` still compiles and makes sense: booking forms, reports, the assistant.
- Add `"school"`, `"daycare"` and `"day-program"` to `visitSettings`, with labels School, Daycare and Day Program. Change `community` to read "Community" (it said "School or community"). Old records keep `community`. Add icons for the new settings in `care-tags.tsx` (`SettingTag`): School → `School`, Daycare → `Baby`, Day Program → `Users`, Community → `MapPin`.

### 5.3 Blocked time

- New collection `scheduleBlocks`: `{ _id, therapistId, start: Date, end: Date, kind, note, createdBy, createdAt, removedAt?: Date | null }`. Add it to `collections()` with an index on `{ therapistId: 1, start: 1 }`. A new collection is additive.
- `POST /api/me/blocks` `{start, end, kind, note}`: therapist only, own schedule. Rules: inside business hours, not on a holiday or leave, no overlap with a booked visit (say which one) or another block, at least 15 minutes, on one day. `DELETE /api/me/blocks/:id` sets `removedAt`, and audits it.
- Every place that offers or checks free time must treat a block as busy: `server/open-times.ts`, the clash checks in `server/scheduling.ts` and `server/booking-agent.ts`, and `server/matching.ts` if it counts free hours. Write one helper, `busyIntervals(therapistId, from, to)` (visits, blocks, part-day leave), and use it in all of them. Add a test: a block makes a booking at that time fail with a clear message.
- Audit each create and remove.

### 5.4 Part-day leave

- `TimeOff` and the leave request get optional `startMin` and `endMin` (minutes after midnight, Brisbane). Missing means the whole day. The leave request form (`my-leave.tsx`) gets "Whole day · Morning · Afternoon · Hours" (choice pills) for single-day leave.
- `busyIntervals` and the existing whole-day checks honour it.
- Shown as "Leave from 12 pm" (day header), "Leave · afternoon" (week block), "Leave · from 12 pm" (month) and "Your leave · pm" (Closed days).

### 5.5 Structured requests

Extend each `changeRequests` item with optional fields:

```ts
{ kind?: "time" | "setting" | "other"; start?: Date; end?: Date; setting?: VisitSetting;
  by?: string;                 // "Ava Lindqvist", "Linh (mother)", "Clinician"
  reason?: string;             // "Harper has a cold"
  decision?: { outcome: "Accepted" | "Declined" | "Sent to scheduling"; note: string; byName: string; at: Date } | null }
```

- **Where requests come from:** the patient link (`publicActionSchema` change) and the patient app's visit change, if it has its own path (find it: search `changeRequests` and the patient app's visit sheet). Both get optional "new time" and "setting" inputs in their forms. Free text still works.
- **Reading old ones:** a request with only `note` has `kind: "other"` and shows its note. No guessing a time out of the text.
- **`ScheduleRequestDto`**: `{ appointmentId, index, patient, by, kind, from: {start, end, setting}, to: {start?, end?, setting?}, reason, fit: "free" | "clash" | "closed" | "outside-hours" | null, clashWith: string | null, at }`.
- **`fit`**, a pure function in `schedule-view.ts`: the new time against business hours (Mon–Fri 9–5), holidays, part-day leave, blocks and other visits, ignoring the visit itself. Tests cover each result.
- **`POST /api/me/requests`** `{ appointmentId, index, decision: "accept" | "decline" | "to-scheduling", note }`. Therapist only, own visit, request open.
  - _accept, time_: only when `fit === "free"`. Move the visit with the same function the admin's reschedule uses, so `moved`, reminders, the series and the audit all behave the same, with the reason "Requested by …". Then tell the patient through the existing notify and reminder path (in-app; SMS only where it already sends, never to real numbers in tests). Mark the request decided.
  - _accept, setting_: reuse `/api/visits/:id/modality` logic. Home → Telehealth sends the join link when the visit is within 24 hours, as that endpoint already does.
  - _decline_ needs a note. The patient is told. _to-scheduling_ behaves like `clinicianChange` today.
  - Everything is audited.
- **Review** opens the visit popup on a "Request" section: the old and new time or setting, the fit, Accept (disabled with the reason when not free), Decline and Send to scheduling.

### 5.6 Small computed pieces (pure, tested)

- `dayTotals(events, blocks)`: visits, meetings and booked minutes, giving "2 visits · 2 h 15" and "1 visit, 1 meeting · 2 h 30".
- `weekHours(events, blocks, away, hours)`: visits, meetings, travel (booked travel minutes) and leave in the week's working time, against the weekly hours, giving "6 h 45 of 37 h 30". Blocks are counted under their kind (Meeting → meetings, Travel → travel); Notes and Admin are left out of "booked".
- `freeBlocks(day, events, blocks, away)`: free intervals inside 9–5, at least 30 minutes.
- `leaveBy(event)`: start minus travel minutes, giving "Drive 22 min · leave 11:35". Null when no travel is booked: never invent a drive time.
- `monthTotals(events)`: by kind and by program, giving the "December at a glance" bar and "By program".
- `closedDays(range, holidays, away)`, giving "Closed days".
- `movedLabel(event)`: "moved from Mon (holiday)".

Commit: `feat(schedule): schedule range api, blocks, part-day leave, requests`.

---

## 6. Page frame, header and filters (all views)

Rebuild `my-schedule.tsx` as a thin page holding `features/live/schedule/` components: `schedule-header.tsx`, `filters.tsx`, `list-view.tsx`, `day-view.tsx`, `week-view.tsx`, `month-view.tsx`, `rail/*.tsx`, `block-time-sheet.tsx`. Keep each file under about 400 lines.

- **Title** "My schedule" (`text-h1`, bold sans per §13). The List view adds a meta line under it: "Business hours Mon–Fri 9 am – 5 pm · Brisbane time · QLD public holidays shown" (frame 02).
- **View switch** List · Day · Week · Month: the `Segmented` control, with the selected item filled green as in the frames. It is saved per user in `localStorage` (`medisense.schedule.view`) and in the address (`?view=week&date=2026-12-14`). Old links still work: `view=calendar` → week, `range=past` → List with Past 30 days.
- **Date range** ‹ "14 – 18 Dec 2026" ›: Day "Monday 14 Dec 2026", Week "14 – 18 Dec 2026" (Mon–Fri), Month "December 2026". The arrows move one unit; they are icon buttons with `aria-label`s.
- **Today** button (secondary) and **+ Block time** (primary) → `block-time-sheet.tsx`: day, start, end, kind (choice pills: Notes, Travel, Meeting, Admin) and a note. It posts to `/api/me/blocks`; server errors show under the field.
- **Program chips** All · Early Childhood · NDIS · Workers Comp · Aged Care · Private: the existing `FilterChips` with program icons. "All" is ink-filled (§13 selection).
- **Dropdowns** Visit type ▾, Therapy ▾, Setting ▾: the custom listbox (never a native `<select>`), with multiple choice and a count in the label when narrowed. Setting lists all seven settings.
- Filters narrow events in every view and every rail count that is about visits (not holidays or leave). They are kept in the address.
- **Layout:** main column plus a 340px right rail (`@container`), as the parity screens do. Under 1280px the rail drops below the main column.
- Skeleton, empty and error states (CLAUDE.design §9).

Commit: `feat(schedule): header, view switch and filters`.

---

## 7. Week view (frame 01)

- **Grid:** a time gutter and five day columns (Mon–Fri), 9 am to 5 pm, with a line every hour. If a visit falls outside 9–5, stretch the range to include it rather than hide it. Weekends with visits get a note under the grid: "1 visit on Sat 19 Dec · open Day view".
- **Day header:** "Mon" and "14"; today's date sits in a green filled pill and its column is tinted. Under it: "1 visit · 1 h", "1 visit, 1 meeting · 2 h 30", "Leave from 12 pm" or the holiday name.
- **Now line:** red (`over-dot`), with the time in the gutter ("10:20"), across today's column only. It updates each minute (`useNow`).
- **Visit block,** positioned by start and end:
  - Tinted by kind (`visit-*` tokens), with a 4px bar on the left in the kind colour.
  - Time "9:00–9:45" in the kind colour, bold; a camera icon for telehealth.
  - Patient name, bold; then "Session 2 of 6" or "Initial assessment · OT" or "Case conference · teacher".
  - Program tag and setting (icon + word) when the block is tall enough; shorter blocks drop lines in that order.
  - **Request tag** at the top right: "Asks 11:00" (time request), "Change req." (other), "Address" (address to check). Small, watch tone.
  - The next visit today (or the selected one) gets a 2px ink outline (frame: Arslan).
  - Past visits are faded at 60% with a ✓.
- **Drive:** a dashed vertical line and "Drive 22 min" in the gap before a home visit, when travel is booked.
- **Requested time:** a dashed box at the requested slot, "Requested 11:00–11:45 · you're free" (watch tone). On a clash it reads "· clashes with Leah Park" in `over`. Clicking it opens Review.
- **Leave and blocks:** `.hatch-away` over the interval, with "Leave · afternoon" or the block's kind and note centred. Holidays fill the whole column with `.hatch-closed` and the holiday name. Clicking a block offers **Remove** (confirm first).
- **Click a visit** → the visit popup (section 10); the URL keeps `?visit=`.
- **Footer:** "Business hours Mon–Fri 9 am – 5 pm · Brisbane time · QLD public holidays shown as closed" on the left, "Click a visit to open its details" on the right.
- **Rail:**
  1. A month calendar (Mon-first). The shown week's days are tinted, today is green filled, other-month days are muted, and holidays are marked. A note under it: "25, 28 Dec and 1 Jan are QLD public holidays" (the holidays in the shown month and the next week). Clicking a day moves the week; ‹ › change the month.
  2. **Requests** (count pill): one row each, with an icon by kind, "Change setting · Harper", "Wed 4 pm · Home → Telehealth", and **Review** (secondary), or **Accept** (primary) when the time is free.
  3. **This week:** "Booked 6 h 45 of 37 h 30", a stacked bar (visits, meetings, travel, leave) and a legend with hours.
  4. **Colours:** the kind legend, plus Telehealth (camera icon, accent text).

Commit: `feat(schedule): week view`.

---

## 8. List view (frame 02)

- **Range chips:** Today · Next 7 days · Next 30 days · Past 30 days (ink selected). On the right: "5 visits · 1 meeting · 6 h 45".
- **One card** with day groups. Each heading is caps: "MONDAY 14 DECEMBER · 1 VISIT · 1 H". A day with none: "No visits · leave in the afternoon", or the holiday name.
- **Row** (reuse and extend `VisitRow`), left kind bar, columns:
  1. Time "12:00 pm" (bold) and "60 min".
  2. Kind icon in the kind colour; "Session" (kind colour, bold); "3 of 8 · OT" or "First visit · OT" or "School team · OT".
  3. Patient (bold), program tag, **one status tag** from `readiness` (Awaiting confirmation, Consent to confirm, Address to check, Change request, Ready, Meeting). Under it one line: address, "Link sent by SMS", the request's reason, or "falls risk · 22 min travel".
  4. Setting pill: Home visit, Telehealth (available tone), School…
  5. **One action:** Prepare (opens the popup; primary), Review (when a request is open), Open (meetings and past visits). In Past 30 days: Close off when the visit isn't closed off.
- **Rail:**
  1. **Requests:** as in Week, plus "New patient requests · None waiting" or the count, linking to `/therapist/patients` where they live now.
  2. **Before this week's visits:** "Consent to confirm · Ava · Harper (telehealth)", "Address to check · Muhammad Mateen", "Access notes missing · Arslan Zafar". Grouped from `readiness` over this week's visits; each name opens its popup.
  3. **My availability:** Mon–Fri hours from `hours`, Leave (next approved), "This week · 6 h 45 of 37 h 30 booked", and **Edit**, which opens the existing availability editor (`availability-editor.tsx`) in a sheet.
  4. **Past visits:** "11 to close off", "+ 3 to confirm delivery", and **Close off** → the `TherapistBilling` sheet (D11) or Past 30 days.

Commit: `feat(schedule): list view`.

---

## 9. Day view (frame 03) and Month view (frame 04)

### Day

- **Week strip:** five cards with "14", "Mon" and "1 visit", "Leave from 12 pm" or a holiday. The selected one gets a green outline. Clicking a card changes the day.
- **Timeline** 9–5 with the now line.
- **Free blocks** (`freeBlocks`): a dashed card, "Free · 9:00 – 11:35", "No visits booked" or "Open for bookings · admin can book here". Inside it, one **Rule** tip at most:
  - "Good time for notes: 8 due, 2 late · about 1 h 40" with **Plan it**, which opens Block time filled with that free time and kind Notes. The estimate is 12 minutes a note, written as a named constant.
  - "Isabella Kowalski has no visit booked (session 6 of 10)" with **Suggest a time**, which sends the free slot to scheduling through `clinicianChange`, with the note filled in. From Today's `toBook` data.
- **Drive line** "Drive 22 min · leave 11:35".
- **Visit:** a wide card in the kind tint, "12:00 – 1:00 pm · 60 min", patient, "Session 3 of 8 · OT", program, "Home · Kelvin Grove", and **Start visit →** (as Today's Start). The next visit gets the ink outline.
- **Footer:** "Monday · 1 visit · 1 h · drive 22 min · 6 h 35 free".
- **Rail:**
  1. **Next: Arslan Zafar** "in 1 h 40": Where, Safety chips (risk and missing access notes), Goals today ("Shower on his own · 12 → 20 min"), **AI brief** (the existing `aiBrief`, with the AI mark, "AI draft" wording and the AI switch respected; Draft brief when none), then Start visit →, Map (opens Google Maps for the address in a new tab), Call (`tel:`), Open patient. Telehealth visits show "Join" instead of Map. Reuse Today's up-next pieces.
  2. **Due today:** notes to write ("2 are late (over 2 business days)") → Open; follow-ups due today with **Done** (the coordination status action); "4 overdue follow-ups · oldest: Call GP · 2 days late" → View.
  3. **Requests** (short form).

### Month

- A Mon–Sun grid; Sat and Sun are narrow and read "Closed". Out-of-month days are muted. Today's number sits in a green pill.
- **Each day:** the number, "1 visit" or "2 visits" or "1 visit, 1 meeting" on the right, then chips: "12:00 Arslan · S3" plus a program icon and a camera icon. Kind tint and left bar; S = session number, "Assess.", "Review", "Disch.", "Meeting".
- **Done** visits are faded with ✓. **Leave:** "Leave · from 12 pm". **Holiday:** `.hatch-closed` plus a white flag card ("Christmas Day") and "QLD public holiday · closed". **Moved:** "Arslan moved from Mon (holiday)" in watch text.
- More than three chips → "+2 more" (opens Day).
- Clicking the day number or empty space → Day view; clicking a chip → popup.
- **Rail:** "December at a glance" (count, stacked bar and legend by kind), "By program" (icon, name, count), "Closed days" (holidays and own leave in the month and the first week after), and "Tips" (three static lines as in the frame).

Commit after each: `feat(schedule): day view`, then `feat(schedule): month view`.

---

## 10. Visit popup

Check `visit-drawer.tsx` line by line against the spec's "Visit popup" list and fix what is missing:

- It opens on the right, and the schedule stays visible and scrollable behind it.
- The six steps.
- Where: address, map link, drive time, access notes with Add.
- Safety and consent chips, including "No recording" and "Not confirmed by patient".
- Goals for today with last result and target.
- AI brief.
- Program details without prices.
- Contact with Message.
- Start visit · Reschedule · Make telehealth · Cancel · Open patient.

Add the **Request** section from 5.5. Reschedule, for a request the therapist can't accept, keeps sending to scheduling.

Commit: `feat(schedule): visit popup requests and checks`.

---

## 11. Telehealth waiting room (frame 05)

Route as now: `/telehealth/room/[visitId]`. Rebuild `telehealth-room.tsx` as `features/live/telehealth/waiting-room.tsx` and `in-call.tsx`, switched by `state`.

- **Header:** avatar, "Telehealth · ready to join", tags "Session 2 of 6" and program, "Tue 15 Dec · 11:00–11:45 am · plan TP-00191 v1". On the right: Patient (opens the profile) and Small window (pops the room into a smaller always-on-top window with `window.open`, sized 480×360; if blocked, explain).
- **Stage** (`bg-call-stage`, dark in every theme): the therapist's real camera through the existing `SelfView`. Chips: "Your camera", "Mic working", "Speaker tested", connection (D6), each from a real check:
  - camera and mic from `getUserMedia` and an audio level;
  - speaker from a "Play test sound" button that plays a short tone (Web Audio, no file);
  - connection from `navigator.connection` or a timed fetch of a small static file.
  - Under the stage: mic, camera and settings buttons (device pickers).
- **Waiting room** card: "Ava Lindqvist is waiting" (available tone), "joined 10:58 am from the SMS link · tablet · good connection", and the minutes waiting. Store optional `guestJoin: { at, via: "SMS link" | "Email link" | "App", device: "phone" | "tablet" | "computer", network: "good" | "poor" }` on the telehealth record, set by the guest join page from its user agent and connection, and never shown to the patient. Below: "Only you can let her in. Others join only if you add them." Use they/them when the pronoun is not on record.
- **Rail:**
  - **This visit:** Session, Time, "Moved from 9:00 · Ava asked" (from `moved`), "Link sent · SMS Mon 6 pm · opened" (from the link send event and the guest's first open).
  - **Ready to start** "4 of 4": camera, mic and speaker; address and phone on file; emergency contact; goals and AI brief loaded. Each is a real check, with a fix link when it fails. Then the line "Telehealth consent is asked in the first minute and ticked in the call."
  - **Recording** (D2): "Off · asked in the call", or "Patient agreed in advance" when the participant's recording consent is already Given. Nothing records from the waiting room.
  - **AI brief.**
- **Let Ava in and start** (primary, full width; D5) → `admit`, then visit check-in (start time recorded, attendance Attended) through the same call the session's Check in makes. Disabled with the reason until the patient is waiting. Under it: "Starts the visit timer and checks in the visit". Recording stays off when the call starts.
- The clinical suitability, join link and safety controls of today's room stay, under the ⋯ menu. Recording moves into the call controls (section 12).

Commit: `feat(telehealth): waiting room`.

---

## 12. Telehealth in call (frame 06)

- **Header:** "Telehealth · Ava Lindqvist" and the same tags.
- **Stage:** large remote tile (simulated until a provider exists) and a "You" tile.
  - Chips: "Live · 12:40" (`over`, the timer since admit), "Good connection", the **recording chip**, and the encryption chip (D6).
  - Bottom left: "Ava Lindqvist · home · Wooloowin".
  - Controls: mic, camera, share screen (`screen-share`), share a file (opens Share on screen), chat (a side chat to the patient through the existing conversation), add a person (`add-participant`), **Record**, and **End visit** (`call-danger`).
- **Recording (D2): keep today's rules unchanged.**
  - It is off when every call starts.
  - **Record** is an icon button with `aria-label` "Start recording". It is disabled, with the reason in its tooltip and beside the chip, until the therapist has allowed recording for this visit **and** every person present has consented (the existing `allow-recording` action and the consent checks in `server/telehealth.ts`). The server keeps refusing otherwise. Don't move this check to the client.
  - Pressing Record asks for confirmation ("Everyone present has agreed to recording. Start?"), then runs `record start`. While it runs, the control becomes Pause and Stop (`record pause|resume|stop`).
  - Chip text: "Not recorded · you dictate" when off (the frame), "Recording · 03:12" in `over` with the pulsing dot when on, "Recording paused" in `watch` when paused.
  - **The patient sees the same recording state** on their side of the call, as today (CLAUDE.design §11).
  - Consent is asked and recorded in the **Check-in** tab, as the session's check-in does now ("Yes, recording allowed" / "No"). Withdrawn consent stops the recording at once.
  - Recordings keep their retention and access log on the Recordings page.
  - The "Safety and consent" chips in the visit popup still say "No recording" when consent isn't given.
- **Below the stage**, three cards:
  1. **Share on screen:** the patient's shared documents and home program (existing documents API), "sent S1" when already sent, and "Share my screen".
  2. **If something goes wrong:** address, support person present, emergency ("000 · plan agreed" from the plan's safety section).
  3. **If the call drops:** "Rejoin link stays open 15 min · then phone 04xx xxx 731 · visit time keeps running". The number is masked; the full one comes from the contact.
- **Rail tabs** Check-in · Goals · Done · Notes, using the session step components (`unified/sessions-tab.tsx`, `session-goals.tsx`) on the same session, so results save to the session exactly as in person:
  - **Goals:** for each goal, "Baseline 3 of 6 · S1 4 of 6 · target 6 of 6" and **Today** as number buttons 0…N when the unit is "of N" with N ≤ 10, otherwise the number field. "next in the plan for today" marks a goal not yet started. Below: Activities chips (from the plan's interventions, "+ Other"), **Quick notes · dictated** (the dictation feature; the text is kept as a transcript line, speaker Clinician, and goes to the note), Dictate and + Follow-up.
  - **Check-in, Done, Notes:** the session's own steps.
- **Telehealth checks** "5 of 5": name and date of birth, where they are now, who is in the room, telehealth consent ("said yes · 11:02") and emergency plan. Each is a tick with its time and detail. Store them as optional `teleChecks` on the session. **The server refuses to sign the session note of a telehealth visit until all five are ticked**; add it to the sign blockers with a test.
- **AI brief** "from session 1".
- **End visit** → `end`, then go to `/therapist/sessions/:id` on step 4 with results and dictation already in the note draft.

Commit: `feat(telehealth): in-call panel and checks`.

---

## 13. Final acceptance

Do all of it, and write the results in the progress file, stating failures as failures.

1. `pnpm check:design` adds no new violations; lint, `tsc`, `pnpm test` and `pnpm build` pass. (`pnpm check` fails at format only on CRLF; use `npx prettier --check --end-of-line auto .`)
2. **Frames:** each of the six frames has a side-by-side capture that has been looked at; remaining differences are only data (D9) and section 1.
3. **One clicked run in the browser** on a new test patient: book visits as Jo (admin), including a telehealth and a home visit. Then, as the therapist: see them in all four views; Block time and remove it; a patient-link time request → shows "you're free" → Accept → the visit moves and the patient is notified; a clashing request can't be accepted; Make telehealth; open the waiting room; the guest joins with the join link in a second browser profile; Let in and start; enter goal results, dictate, do the five checks; try Record before consent (refused), record consent in Check-in, record for a minute and stop; End visit; sign the note; the visit shows done in Month.
4. **Rules:** a block stops admin booking that time; holidays and part-day leave can't be booked; a therapist sees only their own visits and can't accept a request on someone else's (API test); the schedule JSON has no finance keys. **Recording:** off at the start of every call; Record is refused (UI and API) without every consent; the patient's side shows the recording badge while it runs; stopping keeps the file on the Recordings page with its access log.
5. **Navigation:** top bar by default for a new browser and for an account whose saved appearance has no `nav`; switching to the side bar and back holds after a refresh and on another device (saved to the profile); every role's sidebar items are reachable from the top bar or More; no page scrolls sideways in either mode at 1480, 1280 and 1024; the phone layout is unchanged.
6. **Feature inventory** from section 3: every line still works or says where it moved.
7. **AI off:** no AI brief, AI mark or AI wording; the run in 3 still finishes. **AI failing:** the brief shows a message and the draft button retries.
8. **Widths** 1480, 1280, 1024, 768 and 390: no sideways scroll. At 768 and below, Week shows one day at a time with the week strip; Month becomes a list of days; the rail drops below; drawers become bottom sheets.
9. **Themes:** Clinical Ink, Navy rail, High Contrast and Premium Dark on all four views and the room.
10. **Keyboard:** the view switch, chips, dropdowns, visit blocks (focusable, Enter opens), popup (focus trapped, Escape closes, focus returns), Block time sheet, Accept and Review, the room's controls and goal buttons. A visible focus ring on everything.
11. **Regression:** Today, `/mobile/therapist`, the admin schedule (`/care/schedule`) and the patient's visit change flow still work and match their before images, apart from the intended changes.
12. **Clean-up:** no unused components left by the rebuild; no TODOs; no raw colours; no sample names in code.

Finish with a short summary for the user: what changed, the decisions, test data created, and anything that doesn't match a frame and why.

---

## Appendix A: stored data added (all optional, read with defaults)

| Record                             | Field                                                         | Section |
| ---------------------------------- | ------------------------------------------------------------- | ------- |
| New collection                     | `scheduleBlocks`                                              | 5.3     |
| Therapist `timeOff`, leave request | `startMin`, `endMin`                                          | 5.4     |
| Appointment `changeRequests[]`     | `kind`, `start`, `end`, `setting`, `by`, `reason`, `decision` | 5.5     |
| `appointmentPurposes` (enum)       | `Discharge Visit`, `Case Conference`                          | 5.2     |
| `visitSettings` (enum)             | `school`, `daycare`, `day-program`                            | 5.2     |
| Telehealth record                  | `guestJoin`                                                   | 11      |
| Session                            | `teleChecks`                                                  | 12      |
| User `appearance`                  | `nav` (`"top"` by default, or `"side"`)                       | 4       |

## Appendix B: frame to section

| Frame                       | Sections          |
| --------------------------- | ----------------- |
| `01-week.png`               | 4 (top bar), 6, 7 |
| `02-list.png`               | 6, 8              |
| `03-day.png`                | 6, 9              |
| `04-month.png`              | 6, 9              |
| Visit popup (text only)     | 10                |
| `05-telehealth-waiting.png` | 11                |
| `06-telehealth-call.png`    | 12                |
