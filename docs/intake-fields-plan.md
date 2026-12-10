# One patient intake form: add referral, add patient, book visit

Written 10 Dec 2026. The plan is checked against `backup/env/staging` (d6cd412), which is ahead of this worktree. Build it on a new branch cut from staging (`feat/unified-intake`), after pulling `backup/development` and `backup/env/staging`.

## 1. The decision

The patient intake form will hold only the fields below, whichever way it is opened. Everything else the current form collects (representative, communication needs, contacts, goals, notes, NDIS plan details and so on) leaves the form. Those items are recorded as **pending intake items** and are finished later from **Complete intake** on the patient record, which already exists.

| #   | Section             | Fields                                                                                                                                                               |
| --- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Patient             | First name, Last name, Date of birth, Mobile (`04xx xxx xxx`), Email (optional)                                                                                      |
| 2   | Funding and contact | Funding (NDIS · Aged care · Private · DVA), Emergency contact name and mobile, Referrer name and practice                                                            |
| 3   | What they need      | Therapy (9 choices), Where (Home visit · Clinic · Telehealth), How soon (Routine · Within 2 weeks · Urgent), Reason (5 choices), Safety alerts (optional, 5 choices) |
| 4   | Address             | Street address, Suburb (six common suburbs as quick picks, plus a suburb field), Postcode                                                                            |
| 5   | Therapist           | "Pick the therapy first." Search therapists, Auto-match                                                                                                              |
| 6   | Time                | "Choose a therapist first." Free times for that therapist                                                                                                            |
| 7   | Consent             | Two ticks: agrees to care and a clinical record; agrees to share details with the therapist and funder                                                               |

In the list you sent, Patient is unnumbered and the other sections are numbered 3 to 8. The missing 1 and 2 are taken here to be the **New patient / Existing patient** choice and the patient details. This plan numbers its sections 1 to 7.

## 2. The three ways in, one form

All three already open the same component: `AddPatientForm` (`features/live/intake/add-patient-form.tsx`), through `BookVisitPanel` (`features/live/quick-book.tsx`). The plan keeps that one component and gives it three **presets**, so the wiring stays in one place.

| Entry point      | Opened from                                                                                                                               | Preset               | What differs                                                                                                                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Add referral** | `+ New` → Add referral, Overview "Add referral", Referrals queue, `/care?add=referral` (and `/care/new`, which redirects there)           | `intent: "referral"` | "Referrer name and practice" is **required** and comes first in section 2. Saving also creates a `ReferralDoc` linked to the patient (`referralFromBooking`, which already exists). Booking is optional. |
| **Add patient**  | `+ New` → Add patient, Overview "New patient", Patients hub, admin app, `/care?add=patient`                                               | `intent: "patient"`  | The referrer is optional. A **Book a visit now** switch sits above sections 5 and 6, **off by default**. When it is off, sections 5 and 6 are hidden and saving calls the patient-only path.             |
| **Book visit**   | `+ New` → Book a visit, Schedule free time, patient record, assistant panel, Booking Agent, visit closure "Book follow-up", therapist app | `intent: "book"`     | A **New patient / Existing patient** tab at the top. New = the full form with booking on and required. Existing = search, then only what a visit needs (§4.3).                                           |

All three save through the same server code (§5), so the duplicate check, the audit and the pending-item rules are applied the same way every time.

### 2.1 Booking is optional when adding a patient

- The switch reads **Book a visit now**, with the hint "You can book later from the patient's record or the Schedule".
- **Off:** the patient is saved with a **service request** (a `need`) built from section 3: therapy, where, how soon, reason. That puts them in the unassigned list for scheduling, with how soon as the priority. Sections 5 and 6 are hidden and the button says **Add patient**.
- **On:** sections 5 and 6 appear and are required, and the button says **Add patient and book**.
- After saving without a visit, the confirmation offers **Book a visit**. It opens the Book visit preset on the Existing tab, with this patient chosen and section 3 already filled.

## 3. How the form behaves

Follows `CLAUDE.design.md` §8 and §9.

- **One scrolling sheet with numbered sections.** The current Required, Extras and More details steps are removed. With so few fields, step navigation costs more than it saves. Section numbers show in a slim side index on desktop, which jumps to the section and marks it done.
- **Controls:**
  - Funding, Where, How soon and Reason are **choice pills** (`role="radiogroup"`).
  - Therapy is **choice pills** too (nine options; it wraps to two rows).
  - Safety alerts are **tick pills** (`aria-pressed`), because more than one can apply.
  - Suburb is six quick pills plus a free **Suburb** field. Picking a pill fills the postcode from the existing suburb list (`lib/live/referral.ts`), and the postcode can still be edited.
  - Consent is two **tick cards**.
- **Dependent sections explain why they're waiting:**
  - Therapist shows "Pick the therapy first." until a therapy is chosen.
  - Time shows "Choose a therapist first." until a therapist is chosen.
  - Changing the therapy clears the therapist and the time, with a toast saying so. Changing the therapist clears the time.
- **Address depends on Where:**
  - Home visit: the address is required.
  - Clinic or Telehealth: section 4 collapses to "Not needed for a clinic visit · Add anyway". If it is left empty, the address becomes a pending item.
- **Errors:** they appear under each field once Save has been tried, plus a summary above the button that links to each field. This is the current `shownErrorPaths` pattern, trimmed to the new fields.
- **Duplicate check:** unchanged. It runs once first name, last name and date of birth (or mobile) are filled, offering "Use this patient" or "They're a different person", where the second needs a reason that goes in the audit (`/api/care/patients/duplicates`).

## 4. Field by field: where each value goes

| Field                      | Stored as (existing model unless marked **new**)                                                                                                            | Rule                                                                                                                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First, last name           | `core.firstName`, `core.lastName`                                                                                                                           | Required.                                                                                                                                                                            |
| Date of birth              | `core.dateOfBirth`                                                                                                                                          | Required. The "skip with a reason" option leaves the form. `allowDobSkip` stays in settings for the Booking Agent's phone flow only.                                                 |
| Mobile                     | `core.phone`                                                                                                                                                | Required, Australian mobile format, placeholder `04xx xxx xxx`. `contactMethod` is no longer asked and is saved as `SMS`.                                                            |
| Email                      | `core.email`                                                                                                                                                | Optional. With no email, the patient app account uses the existing `placeholderEmail`.                                                                                               |
| Funding                    | `sections.funding.source`                                                                                                                                   | Required. **New stream `DVA`** in `fundingStreams` (see §7). Plan details (NDIS number, plan type, plan manager, end date) become the pending item "Funding details".                |
| Emergency contact          | `sections.emergency` {name, phone}                                                                                                                          | Optional as a pair: if one is filled, both are needed. `relationship` becomes optional in the schema. Left empty, it becomes a pending item.                                         |
| Referrer name and practice | `sections.referral` {name, organisation}                                                                                                                    | Two inputs side by side under one label ("Name", "Practice"). Required only for Add referral. `role` is saved as "Other referrer"; phone and email are optional.                     |
| Therapy                    | `core.discipline`                                                                                                                                           | Required. The nine options are listed in §7, decision D1.                                                                                                                            |
| Where                      | `core.setting`: `home` · `clinic` · `telehealth`                                                                                                            | Required. "School or community" leaves the form; `community` stays valid on the server for older visits.                                                                             |
| How soon                   | **new** `core.urgency`: `routine` · `two-weeks` · `urgent`, stored on the need (`need.urgency`) and the visit                                               | Required. It sorts the unassigned list, sorts free times in section 6, and warns when the chosen time is later than the urgency allows (§6.3).                                       |
| Reason                     | **new** `core.reasonCode`: `initial-assessment` · `follow-up` · `home-modifications` · `falls` · `equipment-review`. `core.reason` keeps the label as text. | Required. The visit purpose is derived from it (§4.1).                                                                                                                               |
| Safety alerts              | **new** `sections.clinical.alerts: ("falls-risk" \| "memory-loss" \| "lives-alone" \| "infection-control" \| "allergies")[]`                                | Optional. Shown on the patient header, the visit and the therapist's check-in, as `over` precaution callouts (design §11). Ticking Allergies opens a one-line "What allergy?" field. |
| Address                    | `sections.address` {street, suburb, postcode}; `state` is saved as `QLD`                                                                                    | Required for a home visit, otherwise optional. The suburb also sets the service region for matching (Brisbane North or South).                                                       |
| Therapist                  | `core.therapistId`                                                                                                                                          | Required when booking.                                                                                                                                                               |
| Time                       | `core.start`; `core.minutes` from the therapist's default for the purpose                                                                                   | Required when booking. The Length control leaves the form.                                                                                                                           |
| Consent                    | `sections.consents` {generalCare, privacyNotice: "Given"}; `respondent` = the patient's name                                                                | **Both ticks are required to save**, in every preset. No one is added without care consent.                                                                                          |

### 4.1 Reason → visit purpose

| Reason             | `visitPurpose`                                          | Need note            |
| ------------------ | ------------------------------------------------------- | -------------------- |
| Initial assessment | `assessment` (a first visit if the patient is new)      | –                    |
| Follow-up          | `follow-up`                                             | –                    |
| Home modifications | `assessment`                                            | "Home modifications" |
| Falls              | `assessment`                                            | "Falls"              |
| Equipment review   | `follow-up` for a known patient, otherwise `assessment` | "Equipment review"   |

`legacyPurpose()` in `server/intake.ts` already maps `visitPurpose` to the appointment's purpose, so visits, reports and the therapist's Today view keep working.

### 4.2 What becomes a pending intake item

These are saved as pending through the existing `intakeStatusFrom()` / `IntakeStatus.sections`, so the Pending intake queue and **Complete intake** pick them up with no new screen:

- **Always pending:** Representative; Communication needs; Funding details (funding plan details).
- **Pending when left empty:** Emergency contact; Address (only for a clinic or telehealth visit, since a home visit requires it).
- **Under 18:** Representative is **pending and flagged**, not blocking. Today it locks the representative section on; that section is no longer in the form. The patient record shows "Representative needed: under 18".

### 4.3 Book visit, Existing patient

1. Search by name, MRN, mobile or date of birth (`/api/care/patients/search`, unchanged).
2. Picking a patient shows a read-only header: name, DOB, MRN, mobile, funding, safety alerts and pending items.
3. Then sections 3 (What they need), 5 (Therapist) and 6 (Time).
   - Section 4 (Address) appears only when Where is Home and no address is on file.
   - Section 7 (Consent) appears only when consent isn't on file.
4. If the patient has an open service request for that therapy, the visit is linked to it (`referralId` or `planId`). Otherwise a new need is opened. This is the current `existingPatientUpdate` behaviour.

## 5. Server

No new routes. The existing ones are reused with trimmed schemas.

| Route                                | Used by                                                       | Change                                                                                                                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/care/patients/book`       | Book visit, and Add patient / Add referral with the switch on | Accepts `intakeFormSchema` (§5.1), maps it to the current `AddPatientInput` in one function (`fromIntakeForm`), then calls `addPatientAndBook` as now: one transaction, idempotency key, duplicate check, audit. |
| `POST /api/care/patients/add`        | Add patient / Add referral with the switch off                | The same mapping, then `addPatientOnly`. **New:** it also creates the need from section 3 (`extraNeeds` already builds needs; it is given a single need with urgency and reason).                                |
| `GET /api/care/patients/book?…`      | Section 5                                                     | Adds `discipline`, `region` and `urgency` query parameters so the clinician list is filtered and ranked on the server (§6).                                                                                      |
| `POST /api/me/book`                  | Therapist app, Book visit                                     | The same schema through `therapist-book.ts`, limited to the therapist's own patients and diary, as now.                                                                                                          |
| `POST /api/care/patients/duplicates` | Section 1                                                     | Unchanged.                                                                                                                                                                                                       |

### 5.1 One schema for the form

In `lib/live/intake.ts`:

```ts
export const intakeFormSchema = z.object({
  intent: z.enum(["referral", "patient", "book"]),
  mode: z.enum(["new", "existing"]),
  clientId: objectId.optional(),
  idempotencyKey: z.uuid(),
  patient: z.object({
    firstName,
    lastName,
    dateOfBirth: day,
    mobile: auMobile,
    email: optionalEmail,
  }),
  funding: z.enum(fundingStreams),
  emergency: z.object({ name: text(120), mobile: auMobileOrBlank }),
  referrer: z.object({ name: text(120), practice: text(120) }),
  need: z.object({
    discipline: z.enum(offeredDisciplines),
    setting: z.enum(["home", "clinic", "telehealth"]),
    urgency: z.enum(urgencies),
    reason: z.enum(reasonCodes),
    alerts: z.array(z.enum(safetyAlerts)).max(5),
    allergyNote: text(120),
  }),
  address: z.object({ street: text(200), suburb: text(60), postcode: postcodeOrBlank }),
  booking: z.object({ therapistId: objectId, start: z.iso.datetime() }).optional(),
  consent: z.object({ care: z.literal(true), share: z.literal(true) }),
  duplicateNote: text(200).default(""),
});
```

The cross-field rules go in one `intakeFormRules()`, which the client and server share as now:

- a referrer is required for `referral`;
- a booking is required for `book`;
- an address is required for `home`;
- the emergency contact must be both name and mobile, or neither;
- for `existing`, the patient fields are not sent.

`fromIntakeForm()` is a pure function and is unit tested. It lets the old `AddPatientInput`, `addPatientAndBook` and `addPatientOnly` stay as they are, so the Booking Agent and the AI referral reader, which still send the long shape, keep working.

### 5.2 Model additions (`server/models.ts`)

- `ClientNeed.urgency?: Urgency` and `AppointmentDoc.urgency?: Urgency`. Optional, so existing records read as `routine`.
- `AppointmentDoc.reasonCode?: ReasonCode`.
- `ClientDoc.profile.alerts?: SafetyAlert[]` and `allergyNote?`.
- `FundingStream` gains `"DVA"` (§7).

There is no migration. Older documents stay valid because every new field is optional.

## 6. Therapist and time

### 6.1 Search and Auto-match

- **Search therapists** filters the list from `GET /api/care/patients/book` by name. The list holds only clinicians who deliver the chosen therapy, are verified, and accept new patients (or extra visits for an existing patient). These are the `79cac61` rules, unchanged.
- **Auto-match** ranks that list with the existing matching rules (`server/matching.ts`, the ones `MatchPicker` uses): same service region as the suburb, caseload headroom (complexity-weighted), continuity (has seen this patient before) and the earliest free time within the urgency window. Each card shows its reasons as `RuleMark` chips ("Same region", "Has seen Leah before", "Free Thu 10:30 am").
  - It is labelled **Rule**, not AI. The top match is **suggested, not chosen**: the person still clicks it. This follows the guardrail "Recommendations are never applied automatically".
- With no therapy chosen, the section shows "Choose the therapy above and the matching therapists appear here."

### 6.2 Time

- The existing `AllTimes` component, for the chosen therapist, over the next 120 days, starting at today's free times.

### 6.3 How soon

- **Urgent:** times within 2 working days come first. The match list ranks the soonest first. A time beyond that asks for a one-line reason, which goes in the audit.
- **Within 2 weeks:** the same, with a window of 14 days.
- **Routine:** no window.
- Without a booking, the need carries the urgency, and the unassigned list sorts by it.

## 7. Decisions to confirm before building

| #   | Question                                                                                                                                           | Proposed answer                                                                                                                                                                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Your therapy list adds **Social work**, includes **Dietetics** (retired in the catalogue today) and leaves out **Trauma therapy** (offered today). | Use your list exactly: add `Social Work` to `disciplines`, bring Dietetics back into `offeredDisciplines`, and hide Trauma Therapy from new bookings only (older records keep it). |
| D2  | **DVA** is a new funding stream; Workers Compensation and Other leave the form.                                                                    | Add `DVA` to `fundingStreams`. Keep the other two valid for existing patients and billing, but don't offer them on the form.                                                       |
| D3  | **Clinic** visits are currently hidden ("waits for a clinic site to be set up").                                                                   | Offer Clinic, booked at the default clinic site from settings. If no site is set, the pill is disabled with that reason.                                                           |
| D4  | Do safety alerts start a Clinical Lead review, as a reported risk does today?                                                                      | No. They are alerts for the visiting therapist. Clinical Lead triage stays with the referral review. Falls risk and Lives alone also add a check-in prompt.                        |
| D5  | Does the **public** referral form (`referral-form.tsx`, for referrers outside the clinic) also shrink to this list?                                | Not in this change. It is a separate form for people outside the clinic, and NDIS referrers send more. It can follow once the staff form is settled.                               |
| D6  | Representative, communication needs and NDIS plan details are no longer asked.                                                                     | Saved as pending items and finished from Complete intake, so nothing is lost and the patient is still added in one short form.                                                     |

## 8. Work packages

| #   | Package                | Files                                                                                                                                                                                                                   | Done when                                                                                                                                                          |
| --- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| W1  | Catalogue and model    | `lib/live/catalogue.ts` (Social Work, DVA, `urgencies`, `reasonCodes`, `safetyAlerts`, quick suburbs), `server/models.ts`, seed data, `src/data` and the dataset doc if any figure changes                              | Types compile; organisation tests still pin 20 clinicians and 293 patients.                                                                                        |
| W2  | Schema, rules, mapping | `lib/live/intake.ts` (`intakeFormSchema`, `intakeFormRules`, `fromIntakeForm`, pending items per §4.2)                                                                                                                  | Unit tests for every rule in §5.1 and every reason in §4.1.                                                                                                        |
| W3  | Server                 | `server/intake.ts` (need with urgency on patient-only, alerts into profile, urgency and reason on the visit), the three routes in §5, `therapist-book.ts`, clinician filter and rank in `bookingOptions`                | `server/intake.test.ts` covers: add referral with and without booking, add patient with and without booking, book new, book existing, duplicate, idempotent retry. |
| W4  | Form                   | Rewrite the body of `add-patient-form.tsx` around the seven sections; new `intake/sections/*.tsx` small parts; `intake-fields.tsx` gets `ChoicePills`, `TickPills`, `SuburbPicker` if they don't exist                  | The file drops from about 1,870 lines to under 700. No `Required/Extras/More` steps remain.                                                                        |
| W5  | Therapist and time     | `intake/therapist-section.tsx` (search, Auto-match, rule chips), reusing `AllTimes`                                                                                                                                     | Changing the therapy clears the therapist; Auto-match never selects by itself.                                                                                     |
| W6  | Entry points           | `quick-book.tsx` (`intent` prop), `quick-add.tsx`, `patients-hub.tsx`, `overview-top.tsx`, `referral-queue.tsx`, `schedule-board.tsx`, `visit-closure.tsx`, `what-next.tsx`, `therapist-app.tsx`, `assistant-panel.tsx` | Each opens the right preset and sheet title: "Add a referral", "Add a patient", "Book a visit".                                                                    |
| W7  | Showing the new data   | Patient header and profile (alerts, how soon), therapist visit header and check-in (alerts), unassigned list (urgency sort), Pending intake queue (new pending items)                                                   | An alert ticked on the form is visible on the therapist's visit.                                                                                                   |
| W8  | Assistant              | `lib/knowledge/` tools: answer "who is urgent and unbooked", "which patients have a falls alert"                                                                                                                        | Ask Medisense answers both, live and offline.                                                                                                                      |
| W9  | Checks                 | `pnpm check && pnpm build`; browser run of all three entry points at 1440×900 and phone width                                                                                                                           | §9 passes.                                                                                                                                                         |

W1 and W2 come first. W3 and W4 can then go in parallel, followed by W5, W6, W7, W8, and W9 last.

## 9. Acceptance checks

1. **Add referral, no visit.** The patient, a referral (referrer name and practice) and a need (therapy, urgency, reason) are saved. The patient appears in Referrals and in the unassigned list. The pending items are representative, communication and funding details.
2. **Add patient, booking off.** The button reads "Add patient". The saved confirmation offers "Book a visit", which opens Existing with the patient and section 3 filled.
3. **Add patient, booking on.** The therapist and time are required. One transaction saves the patient, the need and the visit, and a retry with the same key returns the same visit.
4. **Book visit, New.** The same as 3, opened from `+ New → Book a visit`.
5. **Book visit, Existing.** No patient fields appear. Address appears only for a home visit with no address on file, and Consent only if it isn't on file.
6. **Home visit without an address** is blocked, with the reason by the field. A **clinic visit without an address** saves, with Address pending.
7. **Under 18:** saves, with Representative pending and flagged.
8. **Urgent with a time 10 days away:** the form asks for a reason, and it goes in the audit.
9. **Auto-match:** lists only verified clinicians of that therapy who accept patients, shows its rule chips, and selects nothing by itself.
10. **Safety alerts** show on the patient header and the therapist's check-in.
11. **No consent tick:** cannot save, in any preset.
12. **The duplicate card** appears for a matching name and DOB, and "different person" needs a reason.
13. Every save writes an audit entry, and the screens use tokens only (`scripts/check-design.mjs` passes).
