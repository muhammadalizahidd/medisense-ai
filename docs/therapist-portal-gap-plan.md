# Therapist portal: remaining work plan

Source: `docs/Medisense-Therapist-Portal-Review.docx` (the QA review of the web therapist portal).
This plan covers what is still open after the schedule Calendar, Open visit, notification links, range and
past-date work. Each package lists the current state (checked against the code), the change, the files, tests,
and risks. Packages are independent unless a dependency is named.

## 0. Rules every package follows

- Tokens only (`src/app/globals.css`); no raw colours, gradients or new palettes. Reuse `FCard`, `Panel`,
  `Tag`, `EmptyNote`, `ErrorNote`, `Segmented`, `Button`, `ButtonLink`, `DateInput`.
- Australian English, "patient" never "client", dates `Tue, 10 Nov`, times `10:30 am`, Brisbane time.
- Anything labelled AI goes through `src/lib/ai/engine.ts` and respects the organisation AI switch
  (`<AiOnly>`, `data-ai-only`, `aiEnabledNow()`); AI output stays "AI draft, needs your approval".
- Every create, edit, sign and assign action writes an audit entry (`audit()` from `src/server/live.ts`).
- Server components by default; `"use client"` only on the leaf. No `any`, no `!`, no `@ts-ignore`.
- Role and ownership checks stay server side (`requireUser`, `assertMyPatient`, `mustCan`). A new endpoint never
  trusts an id from the client without the same ownership check its siblings use.
- Run `pnpm check && pnpm build` before calling a package done. Browser-check the changed screen as Sarah
  Thompson (therapist) and Neil Hensley (admin) where both can reach it.

## 1. Corrections to the earlier gap list

The research for this plan found three earlier statements were wrong or incomplete:

- **Messages already has an Unread filter** (`unreadOnly` toggle, `messages-page.tsx` ~L99, L234). Only the
  contextual link to the patient or visit is missing.
- **Assessments and Plans already have empty states** (`AssessmentsTab` in `client-detail.tsx` L556 shows
  `EmptyNote`; `PlansTab` is the same pattern). The "empty panel" in the review is the `Skeleton` that shows
  forever when either request fails: `usePatientWork` (`patient-actions.tsx` L36) returns
  `ready: Boolean(a.data && p.data)` and ignores `error`, so a failed load never becomes an error or an empty
  state.
- **Follow-ups at closure already exist** (`End` form in `session-workspace.tsx` L1755: `disposition`,
  `followUps[]`), as does a device check on the patient join page (`DeviceCheck` in `join-call.tsx`). What is
  missing is an explicit "No follow-up planned" answer, and the same device check plus join-window guidance
  for the clinician.

## 2. Work packages

### WP1. Patient work loads cleanly (Assessments, Plans) , S

**Current:** `usePatientWork` swallows errors; tabs render a skeleton until both lists load.

**Change**

- Extend `PatientWork` with `error: string | null` and `reload: () => void` (use `a.error ?? p.error`,
  `a.reload()` and `p.reload()`).
- In `therapist-patient.tsx` (L405, L417, L422) and any other `usePatientWork` consumer: if `error && !ready`
  show `<ErrorNote message onRetry>`; otherwise the existing tab. Keep the empty states as they are.
- Skeleton only while `loading`; never indefinitely.

**Files:** `src/features/live/patient-actions.tsx`, `therapist-patient.tsx`, `client-detail.tsx` (callers).

**Tests:** a vitest for `group()`/the hook's ready logic if practical; otherwise manual: block
`/api/care/plans` in devtools, open the Plan tab, expect the error note and a working Retry.

**Risk:** low. `useResource` already exposes `error` and `reload`.

### WP2. Messages: link to patient and visit , S

**Current:** `ConversationDto` has `clientId` (empty for direct chats) and `patientName`; no link in the pane.

**Change**

- In the conversation header (`messages-page.tsx`), when `kind === "care"` and `clientId` is set show
  "Open patient" to `/therapist/patients/${clientId}` (admin base: `/care/${clientId}`; pick by the `base`
  prop already passed to the page).
- Visit link: add optional `nextVisitId` to `ConversationDto` filled in `src/server/chat.ts` (the soonest
  booked appointment for that patient and therapist). Show "Open next visit" to
  `/therapist/sessions/${id}`. If none, omit.
- The therapist's `assertMyPatient` already gates the patient page, so a link never widens access.

**Files:** `src/lib/live/types.ts` (DTO), `src/server/chat.ts`, `messages-page.tsx`.

**Risk:** one extra indexed query per conversation list; batch it (one `appointments.find` for all client
ids, then map) to avoid N+1.

### WP3. Today: next visit date and ordering , S

**Current:** `NextVisit` (`today-page.tsx` L507) picks the first booked future visit from `data.visits` but the
card prints only the time; the empty state says "No more visits booked today."

**Change**

- Show the date when the visit is not today: `Wed 9 Dec · 4:00 pm` (use `shortDate` + `timeOfDay` from
  `@/lib/live/time`). Keep the time alone for today.
- Empty state: "Nothing more today. Next: {date, time, patient}" with Open visit, using the same `next`
  object (it already looks past today).
- Keep the action rules: Join video visit (telehealth), Continue visit (checked in), Start visit. Add
  "Opens at {time}" guidance from WP7 once that lands.
- Confirm overdue notes and follow-ups sit below the card (they are the `todos` list; check order with
  `rank`).

**Files:** `today-page.tsx`.

### WP4. Notes: To write / Draft / Signed , M

**Current:** `doc-queue.tsx` has status cards (Overdue, AI drafts, Warnings, Awaiting co-sign, Signed) and
filters; `DocRow` (`src/lib/live/docs.ts` L201) has `status`, `overdue`, `encounterAt`, but no source visit id.

**Change**

- Add `appointmentId: string | null` and `appointmentRef: string | null` to `DocRow`; fill them in
  `src/server/docs.ts` where rows are built (the note already links to its appointment).
- Add a `group` view above the filters: **To write** (visit completed, no note yet, from
  `workspace.notes`/`toWrite`), **Draft** (`Draft`, `AI Draft`, `Pending Signature`), **Signed**
  (`Signed`, `Addendum`). A `Segmented` with counts; default "To write" when non-empty, else "Draft".
  Existing filters apply inside the selected group.
- Row shows: patient, source visit ("Visit APT-1002027, Mon 7 Dec" linking to `/therapist/sessions/{id}`),
  save state ("Draft saved 2:48 pm"), and a missing-sign-off line computed from `warnings` plus the existing
  sign checks, with one clear action (Write note / Continue / Sign).
- "To write" rows come from completed visits with no note; the action opens the note on the visit page.

**Files:** `src/lib/live/docs.ts`, `src/server/docs.ts`, `src/features/live/doc-queue.tsx`.

**Risk:** the queue is shared with admins (`/care/documentation`). Group view must degrade: admins see all
three groups for their scope; no new permission.

### WP5. Tasks: Overdue, Today, Upcoming filters and source visit , S–M

**Current:** `tasks-page.tsx` groups into Overdue, Today and Waiting. Care tasks already carry
`sourceLink: {label, href}` (`coord.ts`, `coord-seed.ts`).

**Change**

- Add quick filter chips: Overdue, Today, Upcoming (due after today), All, with counts. Reuse
  the existing `view.overdue`, `view.dueToday`; add `view.upcoming`.
- Show reason, owner, due date and source on the row. When a task was created from a visit end
  (`End` form follow-ups), set `sourceLink` to `{ label: "Visit APT-…", href: "/therapist/sessions/{id}" }` at
  creation in the server code that handles `type: "end"` (find with `grep "followUps" src/server/sessions.ts`).
- Billing confirmations move here (review note): list them with a "Billing" kind chip; the existing schedule
  billing block (`TherapistBilling`) stays until Tasks shows them, then remove it from the schedule page.

**Files:** `tasks-page.tsx`, `src/server/sessions.ts` (task creation), `src/lib/live/coord.ts` if the DTO
needs a source id.

### WP6. Recordings tied to their visit and consent , S

**Current:** `RecordingDto` has `visitId`; the recordings page filters by `?visit=`. The visit page shows
consents (`session-workspace.tsx` L1685).

**Change**

- In the recordings list, each row links to `/therapist/sessions/{visitId}` and shows recording and
  transcription consent state (data is on `TelehealthDto.consents`; add the two flags to `RecordingDto` in
  `src/lib/live/telehealth.ts` and the server mapper).
- In the visit page's telehealth card add "Recording: {state}" with a link to
  `/telehealth/recordings?visit={id}` when a recording exists. Attendance and recording state stay separate
  fields.

**Files:** `src/lib/live/telehealth.ts`, the recordings server mapper (`src/server/telehealth.ts`), the
recordings page, `session-workspace.tsx`.

### WP7. Video visit preparation for the clinician , M

**Current:** clinician side (`telehealth-room.tsx` L36) previews only the camera (`audio:false`); the patient
side has `DeviceCheck` in `join-call.tsx`. No "joining opens at" guidance.

**Change**

- Extract `DeviceCheck` from `join-call.tsx` into `src/features/telehealth/device-check.tsx` (shared, no
  behaviour change) and use it in `telehealth-room.tsx` before "Join": camera, microphone, level meter
  (`AudioContext` analyser), and a plain result ("Camera ready, microphone ready"). Stop all tracks on
  unmount and after the test.
- Join window: add `JOIN_OPENS_MINUTES = 10` in `src/lib/live/telehealth.ts` (single constant, used on server
  and client). Server: `startCall` rejects earlier than `start - 10 min` with a clear message (extend the
  existing state check in `src/server/telehealth.ts`). Client: before the window show "Joining opens at
  9:50 am" and disable the button with that reason beside it (the design rules require the reason); after
  it, enable. Count down with `useNow()`.
- Reconnect: keep the existing behaviour; verify as part of QA, change nothing speculative.

**Files:** `device-check.tsx` (new), `join-call.tsx`, `telehealth-room.tsx`, `telehealth.ts` (lib and server),
`today-page.tsx` (button caption "Opens at …").

**Risk:** browser permission prompts. `getUserMedia` fails without HTTPS or a localhost origin; show the
failure state text, never a blank.

### WP8. "No follow-up planned" at closure , S

**Current:** `End` form: `disposition`, optional `followUps[]`; no explicit answer.

**Change**

- Add a required choice in `End`: **Follow-up needed** (existing toggles; at least one) or **No follow-up
  planned** (`noFollowUp: true`). "End session" stays disabled until one is chosen, with the reason shown
  under the button.
- Server (`src/server/sessions.ts` `type: "end"` handler, schema in `src/lib/live/sessions.ts`): accept
  `noFollowUp`, validate that exactly one of {followUps non-empty, noFollowUp} holds, store `closure:
{ followUp: "none" | "planned", at, by }` on the appointment, audit "Closed with no follow-up planned".
- Show the stored answer on the visit and in patient history; the "worklist clears" rule is satisfied
  because no task is created and the visit stops appearing in "needs closing".
- Planned follow-ups already create tasks; with WP5 they link back to the source visit.

**Files:** `src/features/live/session-workspace.tsx` (End), `src/lib/live/sessions.ts`, `src/server/sessions.ts`,
`src/server/models.ts` (appointment doc field).

**Risk:** existing completed visits have no `closure`. Treat missing as "not recorded", never as "none".

### WP9. Remaining notification links , S

**Current:** pre-visit check-in (`enhance-more.ts` ~L698) and clarification requests (~L585) still link to
`/mobile/therapist`; they are about a patient, not a visit.

**Change**

- Link them to the patient: `/therapist/patients/{clientId}` (check-in: tab `visits` via `?tab=`).
  Use a new `therapistPatientLink(clientId, tab?)` helper next to `therapistVisitLink` in
  `src/lib/live/time.ts`'s sibling (create `src/lib/live/links.ts` and move both there; keep the re-export so
  imports do not break).
- Make `/therapist/patients/[id]` read `?tab=` (it already persists tab in the URL per the design rules; verify).

### WP10. Housekeeping and performance , M

- **Schedule load time:** on the dev machine `/api/care/schedule/mine` takes tens of seconds. `scheduleBoard`
  reads whole collections for every call (clients, assignments, referrals, funding plans, therapists with
  `ensureStaff`). Plan: add a therapist-scoped path in `mySchedule` that
  (a) loads only this therapist's appointments, (b) loads only the clients, referrals and funding plans for
  `clientId`s in those appointments (`$in`), (c) skips `ensureStaff` for other therapists, and (d) replaces
  the `shown.find` clash scan with a per-day sort. Verify the output equals the old output for Sarah on a
  fixed day with a snapshot test. Do this before anything else if schedule speed matters to the demo.
- **Commit** the uncommitted work in logical commits on a `feat/` branch (patient access fix; Show all dates
  calendar; schedule redesign and ranges; Calendar view and notification links; past-date window), after
  merging with the dirty main checkout deliberately, not by overwrite. Conventional commits, lower case, no
  attribution trailers (project rule).
- **QA:** run the six acceptance tests in the review (below) once everything lands, and attach results.

## 3. Sequencing

1. WP1, WP3 (small, user visible, no schema).
2. WP10 performance (so every later check is fast), then commits.
3. WP4, WP5 (notes and tasks; share the "source visit" idea, so build WP4's `appointmentId` first).
4. WP8, then WP7 (closure and video prep).
5. WP2, WP6, WP9.
6. Full acceptance pass.

Rough effort: S ≈ 0.5 day, M ≈ 1–1.5 days. Total about 7–9 days of one developer including QA.

## 4. Acceptance tests (from the review) mapped to packages

| Review scenario                                                                                                        | Needs                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Booking and calendar: book a video visit, it appears for the therapist, jump to a future date, switch tabs, date stays | Done (Calendar view, `?date=`, session storage); verify in browser                           |
| Web notification and visit access: click the notification and the card, same appointment, therapist opens the patient  | Done for new, booked and moved visits; WP9 for the rest                                      |
| Schedule recovery: empty day and a failed load keep the selected date                                                  | Empty state done; add a Retry that keeps `date` (it does, state is local); verify, plus WP10 |
| Video session: early-join guidance, join with two participants, reconnect, end; attendance and recording separate      | WP7, WP6                                                                                     |
| OT note and closure: save findings and draft, reload, sign, choose No follow-up planned, history and worklist clear    | WP8, WP4                                                                                     |
| Ongoing OT and follow-up: measurement and follow-up link to the source visit and show in goal review or next visit     | WP5 (source link), existing plan and progress screens                                        |

## 5. Open questions for the product owner

1. Join window: 10 minutes before start for everyone, or per visit type?
2. Should "No follow-up planned" require a reason, or is the choice alone enough?
3. Should billing confirmations leave the schedule page now (WP5) or after Tasks shows them?
4. Is a reply or a new message in a patient chat expected to carry the visit link in its notification?
