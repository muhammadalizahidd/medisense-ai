# Patients parity plan (therapist)

**Goal:** the therapist's Patients screen (`/therapist/patients`) looks and behaves like the "Screen 3 – Patients" frame (15 Dec 2026), with real data from the database, every filter, card, tab, tick box and action button working, and nothing that works today broken.
**Branch:** `feat/patients-parity`, made from `feat/schedule-parity` (it needs the top navigation shell and the Clinical Ink tokens). Don't work on `main`. Don't push.
**Size:** one page, one new read endpoint, one new write endpoint, one server guard. Aim for 5 commits.

Read first: `CLAUDE.md`, `CLAUDE.design.md` §5, §7, §8 and §13, and the "Shared database rules" in `docs/schedule-parity-plan.md` §0 (they apply here unchanged: optional fields only, no migrations or reseeds, tests on test patients only, never act on Harper Nguyen's record).

---

## 0. How to work

Follows the saved "screens first" rule: after each section run only `npx tsc --noEmit`, capture `/therapist/patients` with `node scripts/parity-shot.mjs` at 1480 and compare it with the frame once, fix anything off, commit (lower-case Conventional Commit, ≤ 72 chars, no trailers), and tell the user in one line. Tests, lint, build, themes and phone layouts run once, in section 7.

---

## 1. Decisions

| #   | Frame shows                                                   | Conflict                                                                                      | Do this                                                                                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | Frame figures (24 patients, Arslan, Ava…)                     | Live data differs.                                                                            | Match layout, wording and states, not figures. States the data lacks are shown in shots by standing in for the API response in the shot's `init` script, never by seeding.                                                                                                    |
| P2  | "Stage · OT" column header                                    | A therapist may be a physio or speech pathologist.                                            | Header reads `Stage · {discipline short name}` from the signed-in therapist.                                                                                                                                                                                                  |
| P3  | The "new patient requests" card that sits on this page today  | Not in the frame.                                                                             | Remove the card from Patients. Today already shows the requests (`RequestCard`). Keep a one-line link above the cards when any are waiting: "2 new patient requests · Review on Today".                                                                                       |
| P4  | "Need something" = notes, reviews, sign-offs                  | Today's count also includes overdue tasks and in-progress assessments.                        | Count by the spec: a late note, a plan review due, or something waiting for the therapist's signature (assessment, report, discharge report). Follow-ups still show as a Needs chip but do not count on their own.                                                            |
| P5  | Precautions "must be opened and read before the visit starts" | Today the read tick box lives only in the browser (`workspace-sheets.tsx`) and is not stored. | Store the read on the visit (`safetyRead`, section 2) and refuse check-in on the server without it. The existing tick box writes it.                                                                                                                                          |
| P6  | Tick boxes and actions on several patients                    | No bulk action exists.                                                                        | A bar appears when one or more rows are ticked: **Message** (one message to each ticked patient's existing conversation, sent through `/api/conversations/[id]`), **Book next** (opens the existing booking sheet for each, one after another), **Clear**. Nothing auto-acts. |
| P7  | Native-looking dropdowns                                      | §8: never a native `<select>`.                                                                | Therapy, Setting and Stage use `components/ui/select.tsx`.                                                                                                                                                                                                                    |
| P8  | MRN shown as `MRN-…0003`                                      | Full MRN is `MRN-DDMMYYYY-0001`.                                                              | Show the shortened form in `font-mono`; full MRN in the `title` and in search.                                                                                                                                                                                                |
| P9  | No finance                                                    | `WsClient` carries nothing financial, but `ClientDoc` has `fundingDetails`.                   | The new DTO carries the program name only. A test asserts no `funding`, `price`, `invoice` or `$` field reaches the response.                                                                                                                                                 |

---

## 2. Back end

### 2a. Shape (`src/lib/live/my-patients.ts`, pure, no DB)

```ts
type Stage = "Assessment" | "Sessions" | "Review due" | "Discharge";
type NeedKind =
  | "access-notes"
  | "falls-risk"
  | "precaution"
  | "consent"
  | "address"
  | "note-late"
  | "plan-review"
  | "change-request"
  | "assessment-sign"
  | "report-sign"
  | "discharge-report"
  | "follow-ups"
  | "ready";
type Action = "Prepare" | "Open" | "Book next" | "Finish" | "Start review" | "Write notes";

type MyPatientRow = {
  id;
  name;
  initials;
  mrn;
  mrnShort;
  age;
  suburb;
  program: Program;
  therapy: Support;
  setting: VisitSetting | null;
  stage: { kind: Stage; detail: string; done: number; total: number; tone: "healthy" | "watch" };
  next: { visitId; at; purpose; index: number | null; total: number | null; setting } | null;
  noVisitBooked: boolean; // active plan, no future visit
  goals: { label: string; tone: "healthy" | "watch" | "neutral" } | null; // "2 on track", "1 slow", "Not measured", "2 met", null = "After assessment"
  needs: { kind: NeedKind; label: string; tone: "over" | "watch" | "healthy"; count?: number }[];
  action: { label: Action; href: string; primary: boolean };
  group: "week" | "no-visit" | "other";
  safety: { precaution: string | null; readForNext: boolean };
};
type MyPatientsDto = {
  now;
  discipline;
  requests: number;
  rows: MyPatientRow[];
  counts: {
    all;
    week;
    weekAssessments;
    weekSessions;
    todo;
    noVisit;
    precautions;
    byProgram: Record<Program, number>;
  };
};
```

Rules, each a small exported function with a unit test (`my-patients.test.ts`):

- **Stage** (this therapist's need only): assessment in progress or not signed → Assessment ("First visit" / "Report to sign"); active plan with sessions → Sessions `n of m` (n = completed visits on the plan, m from the series total or the plan's frequency × duration); plan `reviewDate` passed or reached its last session → Review due ("Overdue 9 Dec" / "After session 4"); plan closed or patient discharging → Discharge ("Report to send"). Bar = 5 segments: filled dark for done, light for current, `watch` for review due.
- **Goals:** from the plan's goals and the GAS ratings on signed sessions. All Achieved → "n met"; latest rating ≤ −1 on a goal rated twice or more → "n slow" (`watch`); any rating → "n on track"; plan without ratings → "Not measured"; no plan yet → null ("After assessment"); assessment-only with no plan → "—".
- **Needs** (order: safety first, then late work, then sign-offs, then admin): precautions/alerts (falls risk keeps its own label), access notes, unconfirmed consent, address to check (from intake), unsigned notes older than 48 h ("n note late"), plan review, unresolved patient change request, assessment/report/discharge report to sign, open follow-ups. Nothing outstanding → "Ready" (`healthy`).
- **Action** (first match): discharge report waiting → Finish; assessment to sign → Finish; review due and no visit → Start review; notes late and no visit this week → Write notes; no visit booked → Book next; visit this week and readiness incomplete or a first visit → Prepare; otherwise Open. Hrefs reuse existing routes (`/therapist/patients/[id]`, `/review`, the visit drawer `?visit=`, the notes route, the booking sheet).
- **Groups:** next visit inside the current Mon–Sun week (Brisbane) → week; `noVisitBooked` → no-visit; rest → other. Sorted by next visit, then name.

### 2b. Read endpoint

- `src/server/my-patients.ts` → `myPatients(user)`: patients where one of `needs[].therapistId` is this therapist and status `assigned` (rule 1). Loads in parallel: clients, plans, assessments, appointments for those clients (past 120 days and all future, this therapist only), unsigned notes, follow-up tasks, consents. Calls the pure functions. Other therapists' plans and visits are never read into the row (rule 2).
- `GET /api/care/therapist/patients` (therapist only, same guard as `/api/care/therapist`). Add it to `route-permissions.test.ts`.
- Add a knowledge tool or extend the existing caseload tool in `src/lib/knowledge/` so Ask Medisense can answer "who has no visit booked" from the same function.

### 2c. Precaution read (P5)

- `AppointmentDoc.safetyRead?: { at: Date; byId: ObjectId; byName: string } | null` (optional, old visits read as unread).
- `POST /api/visits/[id]/safety-read`: visiting therapist only, writes the field and an audit entry.
- `checkIn()` in `server/clinical.ts`: if the patient has precautions or alerts and the visit has no `safetyRead`, throw `UserFacingError("Read the precaution before starting this visit.", 409)`. The tick box in `workspace-sheets.tsx` and the visit drawer's Safety block call the new route; the Start button stays disabled with that reason beside it (§9).

Commit: `feat(patients): my patients endpoint with stage, goals and needs`, then `feat(visits): store the precaution read and require it at check-in`.

---

## 3. Page frame, header and cards

Rewrite `src/features/live/patient-list.tsx` as `features/live/my-patients/` (`page.tsx` client leaf, `cards.tsx`, `filters.tsx`, `table.tsx`, `bulk-bar.tsx`), reading `/api/care/therapist/patients` with `useResource` (live reload on `care` events).

- Compact header: title "My patients", line "Patients where you are the treating therapist · clinical work editable for your therapy only", secondary button **My schedule** (`/therapist/schedule`). Live badge kept.
- Five `KpiCard`s (already match the frame): My patients `ink` ("NDIS 11 · Aged 8 · WC 3 · EC 2", programs with zero hidden), Seeing this week `healthy` ("2 assessments · 3 sessions"), Need something `over`, No visit booked `watch` ("active plan · book next"), Precautions `over` ("read before visiting"). Clicking sets the tab.

## 4. Filters

- Row 1: search (name, MRN, suburb) · "Program" label + `FilterChips` All / Early Childhood / NDIS / Workers Comp / Aged Care / Private (DVA, Other only if present, via `programChoices`) · right: Therapy, Setting, Stage selects (options built from the rows).
- Row 2: tab pills `All 24 · Seeing this week 5 · Need something 13 · No visit booked 6 · Precautions 1`, `bg-select` when chosen. Counts follow the program/search filters.
- State in the URL (`?tab&program&therapy&setting&stage&q&page`), so Back and refresh keep it.

## 5. Table

- `TableFrame` with sticky `bg-sunken` header: (tick) · Patient · Program · Stage · {discipline} · Next visit · Goals · Needs · (action).
- Group rows: "Seeing this week", "Active plan, no visit booked" (`bg-watch-bg`, warning icon), "Other patients", each with "n patients" right. Empty groups hidden.
- Row: avatar initials (`bg-avatar`), name, `font-mono` MRN · age · suburb; program `ProgramTag`; stage bar + label + detail; next visit as a date leaf (weekday, day, month) + time, "Session 3 of 8 · {setting icon}", setting word; or dashed "No visit booked"; or "No more visits" at discharge; goals tag; needs chips (wrap to two lines); action button (`primary` for Prepare, Book next, Finish, Start review; `secondary` for Open, Write notes). Whole row opens the profile; buttons and tick box stop the click.
- Footer: "Showing 10 of 24 · sorted by next visit" and page numbers from `usePaged(rows, 10)`. Groups are split across pages in order, and a group's header repeats on the page where it continues.
- Bulk bar (P6) slides in above the footer, reserving its space so rows don't move (§9). Header tick box selects the page.
- Under 1024 hide Goals; under 768 rows become cards (name, program, next visit, primary need, action).
- Skeleton matching the layout, empty state per tab ("Nobody has a visit this week." + "Show all"), error with Retry.

Commit: `feat(patients): rebuild the therapist patient list to match the frame`, then `feat(patients): pick several patients to message or book`.

## 6. Tidy

- Delete the old `patient-list.tsx` once nothing imports it; check `patients-hub.tsx` and mobile screens don't use it.
- Update `docs/screen-specs.md` (Patients) and the route table if wording changed.

## 7. Acceptance (once)

- `pnpm check`, `pnpm test`, `pnpm build`.
- Unit tests: stage, goals, needs, action, grouping, the finance-free DTO, the check-in guard (409 without a read, 200 after).
- Route test: a therapist sees only their assigned patients; another therapist's patient returns nothing; admin and client roles get 403.
- Browser, as the test therapist, on a new test patient: each card filters, each tab and chip and select narrows the list, search by MRN works, paging works, tick two rows and send a message (to test patients only), Book next opens booking, Start on a patient with a precaution is blocked until read, then allowed.
- Themes Clinical Ink and one other, 1480 / 1024 / 390. No layout shift when the bulk bar appears.
- Record what was created in `docs/patients-parity-progress.md`.

Commit: `docs: record the patients parity results`.
