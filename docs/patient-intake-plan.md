# Patient intake and direct booking: functional and technical plan

> Partly superseded by `docs/unified-patient-intake-plan.md`: Add patient, Book visit and referral intake now share one form (`features/live/intake/add-patient-form.tsx`, `referral-intake.tsx`).

Sources: `docs/Medisense-Patient-Appointment-Workflow.docx` (the appointment spec) and `docs/Medisense-Occupational-Therapy-Workflow.docx` (the OT spec). Written 5 Dec 2026 against `feat/staff-apps-redesign` after merging `backup/env/staging` (810d6f2).

## 1. What we are building, in one paragraph

Reception adds a patient and books their first visit in one short form. The form always shows a small **core** (who the patient is, how to reach them, and the visit). Everything else (address, representative, funding, referral, clinical safety, communication needs, consents) sits in **optional sections behind toggles**. A section that is switched on expands, is filled in, and is validated and saved as complete. A section left off stays collapsed and is saved as a **pending intake item** on the patient, so intake staff can finish it later without blocking the booking. The same patient record, the same booking rules and the same confirmation step are used everywhere: the Book visit form, the Booking Agent, the Overview "New patient" action and the Schedule. Referrals keep their own entry point (the existing referral form), but they create or link the same patient record and the same visit.

Both documents ask for exactly this: "Record remaining intake items as pending when allowed. Keep the appointment linked to the same patient if staff complete intake later" (appointment spec §1), and "Show setting-dependent details only when needed" (OT spec §7).

## 2. Where the code is today

| Area                                            | What exists                                                                                                                                                                       | Gap against the documents                                                                                                                                                                                                                                              |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview **New patient**                        | Links to `/care/new`, the full referral form (`features/live/referral-form.tsx`, 1,853 lines).                                                                                    | The spec wants New patient to mean direct booking, and Add referral to stay a separate action.                                                                                                                                                                         |
| Overview **Book appointment**                   | Opens `features/schedule/book-visit.tsx`, the **static** demo sheet (`src/data`), existing patients only.                                                                         | No Find or add patient. Not connected to live records.                                                                                                                                                                                                                 |
| **Quick book** (assistant panel, Booking Agent) | `features/live/quick-book.tsx` + `server/quick-book.ts`. New patient = name + phone, which opens a `provisional` `ClientDoc` with an MRN and books the visit.                     | This is the right idea, but it has only two fields, no DOB/email, no purpose, no setting choice beyond telehealth, no reason, no duplicate check, no pending-item list, and no idempotency. Patient and visit are written in two separate inserts with no transaction. |
| **Booking wizard** (Schedule)                   | `features/live/booking-wizard.tsx`: accepted service request → clinician → series → confirm, with `purpose` and `site`.                                                           | Only reaches patients who came through a referral.                                                                                                                                                                                                                     |
| Patient model                                   | `ClientDoc` (`server/models.ts:359`): identity, `profile`, `contacts`, `consents`, `needs[]` (the service requests, effectively the course of care), `provisional`, `discharged`. | No per-section intake status. `provisional` is a single flag with a note.                                                                                                                                                                                              |
| Visit model                                     | `AppointmentDoc` (`models.ts:473`): `purpose` (5 values), `modality`, `site`, `note` (SOAP with status), `checkIn/Out`, `replaces`, `cancellation`, `noShow`.                     | Purpose mixes purpose and setting ("Telehealth Consultation"). No `reason` in the patient's words, no `referralId`/`planId` link, no closure choice, no record of the service actually delivered, no idempotency key.                                                  |
| Duplicates                                      | `findDuplicates` in `server/referrals.ts:91` (email, phone, name + DOB, surname + DOB). Referral path only.                                                                       | Needs to be shared with the direct path and the search box.                                                                                                                                                                                                            |
| Transactions                                    | Already used (`server/discharge.ts:49`, `withTransaction`).                                                                                                                       | We can use the same pattern for create-patient + book.                                                                                                                                                                                                                 |

## 3. Functional requirements

### 3.1 Entry points (appointment spec, "Support three entry points")

| Action             | Where                                                      | Behaviour                                                                                                                                                                  |
| ------------------ | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Book visit**     | Overview, Schedule, `+ New`, patient record, Booking Agent | Opens the **Add patient and book** sheet with Find or add patient at the top. Existing patient → core identity is read-only and the sections show what is already on file. |
| **New patient**    | Overview, Patients list                                    | The same sheet with "New patient" pre-selected. It replaces the link to `/care/new`.                                                                                       |
| **Add referral**   | Referrals, `+ New`                                         | The existing referral form, unchanged in purpose. It creates or links the patient through the shared duplicate check (FR-3).                                               |
| **Book follow-up** | Therapist note sign-off, patient record                    | The same sheet with patient, discipline, clinician and care plan pre-filled and the purpose set to Follow-up.                                                              |

### 3.2 Find or add patient (FR-1 to FR-4)

- **FR-1 Search.** One field searches name, MRN, phone and date of birth. Results show name, DOB, MRN, suburb, phone (masked except the last 3 digits), active services and a "Pending intake" tag, which is enough to tell two people apart. Staff pick a row to confirm it.
- **FR-2 No match.** "Add as new patient" carries the typed text into the core fields.
- **FR-3 Duplicate guard.** On leaving the core identity fields, the server runs the shared duplicate check. A possible match shows an inline card ("Ruth Hallam, born 4 Mar 1951, same phone") with **Use this patient** and **They're a different person**. Choosing "different" requires a one-line reason and is audited. A person always decides; nothing is merged automatically.
- **FR-4 Existing patient with a new concern.** When the patient exists but the discipline has no open service, the booking opens a new service (course of care) instead of refusing, as the current `bookExisting` does.

### 3.3 The form: core always visible, sections behind toggles

**Core (always shown, always required for a booking):**

| Group   | Fields                                                                                                                                                    | Rule                                                                                                                                                       |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patient | First name, last name, date of birth                                                                                                                      | DOB may be skipped only with a reason ("Caller didn't know") **if** the clinic setting allows it. The skip itself becomes a pending item.                  |
| Contact | Phone **or** email (at least one), preferred method                                                                                                       | Phone is validated as an Australian number.                                                                                                                |
| Visit   | Discipline (e.g. OT), purpose (**First visit / Assessment / Follow-up**), setting (**Clinic / Home / Telehealth**), clinician, date, start time, duration | Purpose, discipline and setting are three separate controls, as both specs require. Duration defaults to the clinician's `sessionMinutes` for the purpose. |
| Reason  | "Reason in the patient's words", one line, 300 chars                                                                                                      | Required. It goes to the therapist's visit header.                                                                                                         |

The current form fits within one sheet without scrolling at 1440×900 (about 9 inputs).

**Optional sections (toggle + collapsible panel):**

| #   | Section                        | What it holds                                                                                                                              | Auto behaviour                                                                                                                                                                                   |
| --- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1  | Address and access             | Street, suburb, state, postcode, access notes, parking                                                                                     | **Forced on** (switch locked, reason shown) when setting = Home. For Clinic it shows the site picker instead; for Telehealth it shows the joining details (email/SMS link).                      |
| S2  | Authorised representative      | Name, relationship, phone, email, may book / may receive reports                                                                           | **Forced on** when the patient is under 18 by DOB, or when the caller is not the patient ("Who's calling?" = someone else).                                                                      |
| S3  | Funding                        | Stream (NDIS, Aged Care, Private, Workers Compensation, Other) and stream-specific fields (NDIS number, plan type, plan end, plan manager) | Off → saved as Private with "Funding to confirm" pending. Clinic setting can make it **required** for NDIS disciplines.                                                                          |
| S4  | Referral and source            | Referrer, organisation, contact, documents upload, outstanding prerequisites                                                               | On → creates a `ReferralDoc` linked to the patient and the visit, with `submittedBy: "staff"`, and runs the completeness check. Off → direct visit (only where the service allows it; see FR-9). |
| S5  | Clinical and safety            | Reported diagnosis, known risks, behaviours of concern, precautions, allergies or medicines that affect care                               | If anything is entered here, Clinical Lead triage applies **before** the visit is confirmed (business rule: "risk needs a plan and a precaution").                                               |
| S6  | Communication and access needs | Language, interpreter, accessibility needs, cultural preferences, preferred contact time                                                   | None.                                                                                                                                                                                            |
| S7  | Consents                       | Privacy, share with clinicians, recording (always **off** by default)                                                                      | Off → "Consent to confirm at first visit" pending item. The therapist header shows consent status.                                                                                               |
| S8  | Emergency contact              | Name, relationship, phone                                                                                                                  | None.                                                                                                                                                                                            |
| S9  | Link to existing care          | Referral or care plan to link (existing patient only)                                                                                      | Shown only when the patient has an open referral or plan for this discipline.                                                                                                                    |

**Toggle behaviour (FR-5 to FR-8):**

- **FR-5 On.** The switch expands its panel (220 ms, reduced motion = instant). Its fields become part of validation. On save the section is stored and marked **Complete** with who and when.
- **FR-6 Off.** The panel collapses. Its fields are **not** sent. On save the section is recorded as **Pending** on the patient (or **Not applicable** if staff choose that from the section's ⋯ menu, with a reason, e.g. S2 for an adult who manages their own care).
- **FR-7 Turning off a section that has data.** The values stay in memory for the session and the header reads "Not saved while off". Nothing is discarded silently, and switching it back on restores them.
- **FR-8 Locked sections.** When a rule forces a section on (S1 for Home, S2 for under 18, a clinic-required section), the switch is shown on and disabled, with the reason next to it ("Needed for a home visit"). This follows design rule §9, "Blocked actions explain why".

**Booking modes that fall out of the toggles:**

| All optional sections off                                                                                                                            | Some on                                                         | Referral (S4) on                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Quick add.** The patient is saved with intake status _Pending_ and the listed items; the visit is booked. Today's `provisional` path, made richer. | **Partial.** Saved sections are Complete, the rest are Pending. | **Referred booking.** The referral is created and linked; if the referral rules say it isn't ready, the visit is saved as **Tentative** (holds the slot, visible to the therapist as "Awaiting referral review") instead of Booked. |

### 3.4 Rules shown before confirmation (FR-9 to FR-11)

- **FR-9 Configured requirements.** A per-clinic, per-discipline setting lists what must be complete before a booking can be **confirmed** (as opposed to tentative), e.g. "NDIS OT: funding and consent required" or "Direct visits allowed: yes/no". This extends `server/settings.ts`. Missing items are listed above the Confirm button, each with a "Fix" link that expands and focuses the section.
- **FR-10 Confirmation summary.** It shows patient, discipline, purpose, setting with the address, site or joining details, clinician, date, time (Brisbane time, labelled), duration, the reason, the pending intake items and the linked referral or plan. The same component is used by the Booking Agent.
- **FR-11 Availability.** It is rechecked at confirm. If the slot has gone, show the next three free times for the same clinician and the next free time for any matching clinician in the region, plus **Add to waitlist** where it's configured.

### 3.5 After saving (FR-12 to FR-15)

- **FR-12** Show the appointment reference (`APT-000123`), the MRN, and links to the visit on the Calendar and to the patient record.
- **FR-13** The assigned therapist sees the booking in Schedule and Today with the reason, purpose, setting, intake status ("3 items pending: funding, consent, representative") and any linked referral. Notification as today.
- **FR-14** Reminder delivery is shown separately from booking status ("Booked · SMS reminder failed").
- **FR-15** A **Pending intake** queue (a tab on Referrals and intake) lists patients with open pending items, oldest visit first, so intake can finish them before the visit. The patient record shows an "Intake: 3 to complete" tag with **Complete intake**, which opens the same sections (same component) in edit mode.

### 3.6 Therapist side and closure (phase 2, the documents' second priority)

- Visit header: patient, clinician, purpose, setting, reason, consent status, communication needs, precautions, linked referral or assessment; for follow-ups, the last signed note, active goals, latest comparable measure and the previous next action.
- Assessment choice at the visit: **Brief findings / Use prior assessment / Formal assessment / Assessment-only**.
- Note prompts: the four plain-language prompts from OT spec §3 ("What changed? / What did you do? / How did the patient respond? / What happens next?"), stored alongside the existing SOAP fields so old notes still render.
- Sign-off closure choice: **No follow-up planned / Book follow-up / Assessment needed / Continue plan / Start care plan / Close episode**. Book follow-up opens the same booking sheet pre-filled; otherwise create a task with an owner and due date, linked to the visit.
- Record the **service delivered** (Therapy / Assessment / Screening / Other contact) on the visit so reports count by what actually happened.

### 3.7 States and reporting (appointment spec §4)

- **Appointment state** (display): Scheduled (`tentative`, `booked`), In progress (has `checkIn` and no `checkOut`), Completed, Cancelled (`cancelled`, `late-cancelled`), Did not attend (`no-show`), Rescheduled (`rescheduled`, linked by `replaces`). No new stored statuses are needed; this is a display mapping in `lib/live`.
- **Documentation state**: Due (completed with no note), Draft, Signed (`Final`), Amended. This is a mapping of the existing `SessionNote.status`.
- **Intake state** and **follow-up state** stay separate facts, so reports reconcile.

## 4. Technical design

### 4.1 Data model (`src/server/models.ts`)

```ts
// New: per-section intake status on the patient.
export const intakeSections = [
  "address",
  "representative",
  "funding",
  "referral",
  "clinical",
  "communication",
  "consents",
  "emergency",
  "dateOfBirth",
] as const;
export type IntakeSection = (typeof intakeSections)[number];
export type IntakeItemState = "complete" | "pending" | "not-applicable";

export interface IntakeStatus {
  /** Derived: "complete" once no section is pending. Stored for cheap queue queries. */
  state: "complete" | "pending";
  sections: Partial<
    Record<
      IntakeSection,
      {
        state: IntakeItemState;
        reason?: string; // required for not-applicable and for a skipped DOB
        byName: string;
        at: Date;
      }
    >
  >;
  /** How the patient first came in. */
  source: "direct" | "referral" | "booking-agent" | "migrated";
}

interface ClientDoc {
  // ...existing fields
  intake?: IntakeStatus; // replaces `provisional` (kept for one release, see 4.6)
}

interface ClientNeed {
  // ...existing fields; a need is the course of care
  concern?: string; // the reason that opened it, for "existing patient, new concern"
  source?: "direct" | "referral";
  openedAt?: Date;
  closedAt?: Date | null;
}

interface AppointmentDoc {
  // ...existing fields
  visitPurpose?: "first-visit" | "assessment" | "follow-up"; // new, separate from setting
  setting?: "clinic" | "home" | "telehealth"; // replaces modality + site.location for new bookings
  clinicSiteId?: string | null;
  reason?: string; // in the patient's words
  referralId?: ObjectId | null;
  planId?: ObjectId | null;
  assessmentId?: ObjectId | null;
  idempotencyKey?: string; // unique, see 4.3
  serviceDelivered?: "therapy" | "assessment" | "screening" | "other" | null;
  closure?: {
    choice:
      | "none"
      | "book-follow-up"
      | "assessment-needed"
      | "continue-plan"
      | "start-plan"
      | "close-episode";
    nextAppointmentId: ObjectId | null;
    taskId: ObjectId | null;
    byName: string;
    at: Date;
  } | null;
  reminder?: { state: "sent" | "failed" | "pending"; at: Date; detail: string } | null;
}
```

`purpose` (the 5-value enum) stays for existing records; a mapper in `lib/live/scheduling.ts` reads either field.

**Clinic sites.** "Clinic" isn't in `serviceLocations` today. Add a `clinicSites` setting (name, address, rooms) and a `"Clinic"` location value. Copy must stay generic, with no real addresses.

### 4.2 Shared schema (`src/lib/live/intake.ts`, new, client-safe)

One zod schema for the whole form, built from a core object plus one optional object per section:

```ts
export const coreSchema = z.object({ firstName, lastName, dateOfBirth: day.or(z.literal("")),
  dobSkipReason: text(120), phone, email: optionalEmail, contactMethod, /* visit */ discipline,
  visitPurpose, setting, therapistId, start: z.iso.datetime(), minutes, reason: required(300) });

export const sectionSchemas = { address: addressSchema, representative: contactSchema,
  funding: fundingSchema, referral: referralSourceSchema, clinical: clinicalSchema,
  communication, consents, emergency } satisfies Record<…, z.ZodType>;

export const addPatientSchema = z.object({
  mode: z.enum(["new", "existing"]),
  clientId: objectId.optional(),
  idempotencyKey: z.uuid(),
  core: coreSchema,
  sections: z.object(mapValues(sectionSchemas, (s) => s.optional())),  // absent = off
  notApplicable: z.record(z.enum(intakeSections), text(200)).default({}),
}).superRefine(intakeRules);   // forced-on sections, DOB skip, under-18, clinic requirements
```

`intakeRules(input, settings)` is a pure function in `lib/live/intake.ts` that returns `{ forced: Section[]; blockers: Issue[]; pending: Section[] }`. The **client uses it** to lock switches and list blockers, and the **server re-runs it** as the authority. It is unit-tested like `referralRules`.

The referral form keeps `referralSchema`, but its participant, address, funding, clinical and consent parts are refactored to import these section schemas, so the two forms can't drift.

### 4.3 Server (`src/server/intake.ts`, new)

```
searchPatients(user, q)            → PatientMatchDto[]      // name / MRN / phone / DOB, role-filtered
checkDuplicates(core)              → DuplicateDto[]         // shared with referrals.ts
addPatientAndBook(user, input)     → { ref, mrn, clientId, appointmentId, pending: Section[], state }
completeIntake(user, clientId, sections, notApplicable) → IntakeStatusDto
```

`addPatientAndBook`, in order:

1. `requirePermission(user, "patients.create")` and `"schedule.book"` (permissions.ts). Reception can't send S5 unless it has clinical-intake permission, and the field is hidden in the UI for those roles.
2. **Idempotency.** `appointments.findOne({ idempotencyKey })`. If found, return the original result (acceptance test "retry returns the original reference"). The client generates the key once per opened sheet.
3. Re-run `intakeRules` with the clinic settings; reject on blockers (409 with field paths).
4. `withTransaction`:
   - insert or update `clients` (new: MRN via `nextMrn`, `intake` built from the toggles; existing: patch only the sections sent),
   - insert the placeholder `users` row exactly as `quickBook` does today,
   - add or reuse the `ClientNeed` (FR-4),
   - if S4 is on, insert the `ReferralDoc` (reuse `createReferral` internals with `submittedBy: "staff"`),
   - **protect the slot**: the existing unique index on `appointments` `{therapistId, start}` (where `holdsSlot` is true) means two confirmations for the same slot can't both succeed; the loser's transaction aborts and gets a "just taken" answer. Overlapping visits with different start times are still caught by the availability recheck. (Built in phase 2 instead of a separate `slotClaims` collection, which would only add cover for overlapping starts.)
   - insert the `AppointmentDoc` (`status` "booked", or "tentative" when the referral isn't ready).
5. After commit: notify the therapist and patient, `audit` ("Added patient MRN-… and booked APT-… (direct, 3 intake items pending)"), `publish` care events, queue reminders, and record the reminder result separately.

The new indexes go in `db.ts`: `appointments.idempotencyKey` (unique where set), `clients.mrn` and `clients["intake.state"]`.

`quickBook` and the Booking Agent's `propose` for a new patient become thin callers of `addPatientAndBook`, so there is one set of booking rules (appointment spec: "reuse the same booking rules in the Booking Agent").

### 4.4 API routes (`src/app/api/care/…`)

| Route                            | Method  | Purpose                                |
| -------------------------------- | ------- | -------------------------------------- |
| `/api/care/patients/search?q=`   | GET     | FR-1                                   |
| `/api/care/patients/duplicates`  | POST    | FR-3 (core identity only)              |
| `/api/care/patients/book`        | POST    | `addPatientAndBook`                    |
| `/api/care/patients/[id]/intake` | PATCH   | `completeIntake`                       |
| `/api/care/intake/settings`      | GET/PUT | FR-9 clinic requirements (admin)       |
| `/api/care/schedule/quick`       | POST    | kept, delegates to `addPatientAndBook` |

Each route is added to the route-permission table so `route-permissions.test.ts` covers it.

### 4.5 UI (`src/features/live/intake/`, new folder)

| Component                  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `add-patient-sheet.tsx`    | Right-hand `Sheet` (focus trap, Escape, return focus). Sticky header with patient search; scrolling body; sticky footer with blockers + **Confirm booking** (one primary).                                                                                                                                                                                                                                                                              |
| `patient-finder.tsx`       | Search field + listbox (`role="combobox"`), keyboard navigation, "Add as new patient" row. Replaces the static picker in `features/schedule/book-visit.tsx`.                                                                                                                                                                                                                                                                                            |
| `core-fields.tsx`          | Identity, contact, visit and reason. Purpose, setting and duration use `<Segmented>` (≤ 6 options); clinician and discipline use the custom `<Select>`; slots come from `openSlots` as now.                                                                                                                                                                                                                                                             |
| `intake-section.tsx`       | **The toggle pattern.** Header row: title, one-line summary when collapsed ("Not added: will be listed as pending" / "Added: 12 Main St, Chermside"), `<Switch>` with `aria-controls` the panel and `aria-expanded` mirrored on the header. Body animates height with `--ease-out`; it is unmounted when off but its values are kept in the form state (FR-7). A locked state shows a `Lock` icon plus the reason. The ⋯ menu offers "Not applicable…". |
| `sections/*.tsx`           | One file per section, reusing the inputs already in `referral-form.tsx` (address, contact, funding, clinical) once those are extracted.                                                                                                                                                                                                                                                                                                                 |
| `booking-summary.tsx`      | FR-10. Shared with `booking-agent.tsx` and `booking-wizard.tsx`'s Confirm step.                                                                                                                                                                                                                                                                                                                                                                         |
| `pending-intake-queue.tsx` | FR-15, a tab on `/care/referrals`.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `intake-status-tag.tsx`    | "Intake: 3 to complete" (watch tone) / "Intake complete" (healthy), with the items in a popover.                                                                                                                                                                                                                                                                                                                                                        |

Form state lives in one `useReducer` (`core`, `sections: Record<Section, {on: boolean; values}>`, `notApplicable`). The client runs `intakeRules` on every change to lock switches and list blockers. Field errors sit under fields, with a summary at the top that links to each field (design §9).

Wiring:

- `overview-top.tsx`: **New patient** opens the sheet in new mode, and **Book appointment** opens it in find mode. Add **Add referral** as a third quick action pointing at `/care/new`.
- `components/shell/quick-add.tsx`: "Book visit" opens the new sheet.
- `assistant-panel.tsx` / `quick-book.tsx`: the "New to Medisense" tab becomes the sheet with every section off (the current quick path), and the response is unchanged.
- `schedule-board.tsx`: an empty-slot click opens the sheet with clinician and time pre-filled.
- Patient record (`client-detail.tsx`): the intake status tag + **Complete intake**.
- Therapist `my-schedule.tsx` / `therapist-home.tsx`: show reason, purpose, setting and the intake tag on the visit card.

Design constraints: tokens only, no shadows on resting panels, sentence-case labels, "patient" never "client" in UI copy, Australian English, dates as `Tue, 8 Dec`, and Brisbane time labelled. Switch usage fits design §8 ("on/off settings that apply immediately"). The effect here is immediate (the panel opens), so a Switch is right rather than a tick card.

### 4.6 Migration (`server/migrate.ts`)

- Each `ClientDoc` with `provisional` gets `intake = { state: "pending", source: "booking-agent", sections: { dateOfBirth, address, funding, consents: pending } }`.
- Patients from accepted referrals get `intake = { state: "complete", source: "referral", … }`, with sections marked complete where the referral holds the data.
- `provisional` stays readable for one release, then goes.
- No slot backfill is needed (see 4.3).
- Seed data (`seed.ts`, `reports-demo.ts`): add two pending-intake patients so the queue isn't empty in the demo.

### 4.7 AI

The intake form doesn't need AI. The existing "AI referral" extraction (`ai-referral.tsx`, through `engine.ts`) can later pre-fill S4 from an uploaded letter. If it does, it must use the `AiDraft` look, respect the organisation AI switch (`<AiOnly>`, `aiEnabledNow()`), and keep the manual path.

## 5. Delivery phases

Order follows both documents ("First deliver the direct visit path in standard booking and the handoff to therapist Schedule").

| Phase                                       | Scope                                                                                                                                                                                   | Main files                                                                                                                                    | Done when                                                            |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **1. Shared foundations**                   | `lib/live/intake.ts` (schemas, `intakeRules`, state mappers) + unit tests; extract section inputs from `referral-form.tsx`; shared `checkDuplicates`.                                   | `lib/live/intake.ts`, `intake.test.ts`, `referral-form.tsx`, `server/referrals.ts`                                                            | Referral form behaves exactly as before; rules are covered by tests. |
| **2. Add patient and book**                 | Model fields, `server/intake.ts`, routes, slot claims, idempotency, the sheet with core + toggled sections, Overview / quick-add / schedule wiring, quick-book delegation, migration.   | `models.ts`, `db.ts`, `migrate.ts`, `server/intake.ts`, `server/quick-book.ts`, `features/live/intake/*`, `overview-top.tsx`, `quick-add.tsx` | Acceptance tests A1–A3 pass.                                         |
| **3. Therapist handoff and pending intake** | Visit card and header fields, intake tag, Complete intake, Pending intake queue, clinic requirements setting.                                                                           | `therapist-home.tsx`, `my-schedule.tsx`, `session-workspace.tsx` header, `client-detail.tsx`, `referral-queue.tsx`, `settings.ts`             | A1's therapist half and A4 pass.                                     |
| **4. Closure and linked follow-up**         | Four-prompt note, closure choice, linked task / follow-up booking, `serviceDelivered`, state mappings for reporting.                                                                    | `session-workspace.tsx`, `server/sessions.ts`, `server/visits.ts`, `server/coord.ts`, reports                                                 | A5, A8 and A9 pass.                                                  |
| **5. Ongoing care**                         | Assessment choice at the visit, record-a-measure-once, review screen, goal versions, discharge fields (much of this exists in `plan-workspace.tsx` / `tplan.ts`; link it to the visit). | `assess-workspace.tsx`, `plan-workspace.tsx`, `server/tplan.ts`, `server/discharge.ts`                                                        | A6 and A7 pass.                                                      |

Recording, transcripts and Patient AI Review (OT spec §5) are not part of this plan. They need their own consent and retention work.

## 6. Acceptance tests (from both documents)

Phases 2 to 4 each add Vitest coverage for `intakeRules`, `addPatientAndBook` (in-memory Mongo, as the other `*.test.ts` files do) and route permissions.

| #   | Scenario                                                                                           | Checks                                                                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | **New direct booking, everything off.** Add a new patient inside Book visit, confirm one OT visit. | One `clients` row with intake _pending_ and the right items; one appointment on the therapist's schedule with the reason; therapist signs the note and chooses No follow-up; the visit and note appear in history.           |
| A2  | **Toggles on.** Same, with Address, Funding (NDIS) and Representative on.                          | Those sections are _complete_ and the rest _pending_; Home setting forces Address; a 15-year-old forces Representative.                                                                                                      |
| A3  | **Walk-in and capacity.** Book a same-day slot from two sessions at once; retry the winner.        | Exactly one booking succeeds and the other gets alternatives; the retry returns the same `APT-` reference.                                                                                                                   |
| A4  | **Existing patient match.** Type a phone that exists.                                              | The duplicate card appears; Use this patient reuses the record; a new concern opens a new service; a follow-up links to the intended plan.                                                                                   |
| A5  | **Referral.** S4 on with a missing document.                                                       | The referral is created and linked; the visit is Tentative with "Awaiting referral review"; once the document is supplied and reviewed, the visit becomes Booked and the referral link shows on the schedule and in history. |
| A6  | **Assessment needed / assessment-only.**                                                           | Linked appointments; the first encounter is counted by its `serviceDelivered`.                                                                                                                                               |
| A7  | **Ongoing therapy.**                                                                               | Two visits on one plan; the measure appears in the note and the goal; a revised goal keeps its earlier version after discharge.                                                                                              |
| A8  | **Cancel, did not attend, reschedule.**                                                            | Correct counts for each; the replacement is linked through `replaces`; the slot is free again.                                                                                                                               |
| A9  | **Documentation and permissions.**                                                                 | A draft note stays in the queue until signed by an authorised role; reception sees booking status but no clinical content or S5.                                                                                             |

## 7. Decisions needed

1. **Can a direct visit skip the referral for every discipline**, or only some (e.g. not NDIS)? This sets the defaults for FR-9.
2. **Which sections are mandatory before confirming** (rather than pending)? Suggested default: none for Private, Funding + Consents for NDIS and Aged Care.
3. **Is DOB skippable?** The spec says "date of birth when available". Suggested: yes, with a reason, kept as a pending item.
4. **Clinic sites.** Medisense has been home-visit and telehealth only in the demo. Do we add a clinic site, and under which generic name?
5. **Should New patient on Overview always mean direct booking,** with Add referral as a separate button (as the spec says), or should it ask "Booking or referral?" first?

## 8. Implementation status (5 Dec 2026)

Phases 1 to 4 are built, and Phase 5's link to the visit is built. Nothing below is committed yet. Checks: lint, typecheck, 1,519 tests and the production build pass.

### Built as planned

| Plan item                                  | Where                                                                                                                                                                                                                                    |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared schemas, rules, duplicate check     | `lib/live/form-schemas.ts`, `lib/live/intake.ts`, `lib/live/duplicates.ts`, `server/duplicates.ts`                                                                                                                                       |
| Add patient and book (FR-1 to FR-8, FR-10) | `features/live/intake/add-patient-form.tsx`, `intake-sections.tsx`, `server/intake.ts` `addPatientAndBook`, `POST /api/care/patients/book`. Turning a section off keeps its values and says "Not saved while off" (FR-7).                |
| Slot gone at confirm (FR-11)               | A taken time offers the clinician's next three free times and the next free time with up to two clinicians of the same discipline, nearest region first.                                                                                 |
| Clinic requirements (FR-9)                 | `server/settings.ts` intake settings, `GET/PUT /api/care/intake/settings` (changing them needs `referrals.triage`).                                                                                                                      |
| Pending intake queue and Complete intake   | Patients → Pending intake tab, the patient header's "Intake: n to complete", `POST /api/care/patients/[id]/intake`.                                                                                                                      |
| Therapist handoff (FR-13)                  | Calendar cards, My schedule and the session header show purpose, setting, reason, consent to care, communication needs, intake still pending, a referral in review, a held visit and, for a follow-up, the previous visit's next action. |
| Referral at booking (A5)                   | S4 creates a referral in admin review. If it is missing anything, the visit is held as **tentative**; accepting the referral confirms it (`referrals.ts` accept).                                                                        |
| One set of booking rules                   | `POST /api/care/schedule/quick` now builds the same input (`quickBookInput`) and calls `addPatientAndBook`. `nextAptRef` lives in `server/apt-ref.ts`, shared with the Booking Agent.                                                    |
| Entry points (§3.1)                        | `+ New` → Add patient (staff who can book only; therapists don't see it), Overview New patient / Book appointment / Add referral, Patients → Add patient, Calendar Day view: click free rostered time to book that clinician from then.  |
| Closure (Phase 4)                          | After signing: service delivered and next action. Open actions create a task with owner and due date; Book the follow-up opens the form pre-filled and stays linked (`followUpOf`). Four plain-language note prompts.                    |
| Reporting (§3.7)                           | Report metrics "Assessment visits" (counted by service delivered) and "Next actions still open". State mappings `visitStateOf` / `documentationStateOf`. The session list's next step names an open next action.                         |
| Assessment choice at the visit (Phase 5)   | Session → Assessment tab: Brief findings / Use a prior assessment / Formal assessment / Assessment only, saved on the visit with the linked assessment. Assessment choices make "Assessment" the default service delivered at sign-off.  |

### Different from the plan

- **Slot protection** uses the existing unique index on `{therapistId, start}` instead of a `slotClaims` collection (recorded in §4.3).
- **Tests** for `addPatientAndBook` are pure-function tests plus one live run against the shared database in Phase 2 (booking, retry, two-request race). No in-memory MongoDB package is installed in the project.
- **Booking Agent:** its BookVisit tool still books existing patients with their assigned clinician through its own path; only the reference counter is shared.
- **Migration:** older phone bookings are tagged pending. Patients from accepted referrals are not backfilled; a record without intake tracking is treated as complete.
- **Seed data:** no pending-intake patients were added to the seed, because the shared database already holds five.

### Not built

- FR-14 (reminder delivery shown apart from booking status) and the waitlist button in FR-11.
- Phase 5 beyond the visit link: measures, goal versions, review and discharge already exist in the care plan and assessment modules and were not changed.
- Decision 4 (a clinic site) is open, so the Clinic setting stays hidden.
