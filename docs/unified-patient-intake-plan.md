# One patient intake: plan

Status: plan, not built. Written 7 Dec 2026 from a scan of `feat/staff-apps-redesign` at `94fb1f3`.
Audience: the session that implements it. Read the whole document before starting, and read the
files it names. Nothing here changes the business rules in `CLAUDE.design.md` §12.

## 1. What we are doing

Medisense has two ways a person becomes a patient:

1. **Add patient / Book visit** (new). One form, `AddPatientForm` in
   `src/features/live/intake/add-patient-form.tsx`, opened from Quick add, Overview, Patients,
   the admin app, the Calendar and the patient record. It holds a short core, eight optional
   sections behind switches, and an optional first visit (the "Book a visit now" switch, on by
   default). Server: `src/server/intake.ts` (`addPatientAndBook`, `addPatientOnly`), routes
   `/api/care/patients/book` and `/api/care/patients/add`.
2. **Referral intake** (old). A referral arrives from the public form (`/refer`), the patient or
   family app, or staff (`/care/new`). An admin works it through a multi-step page,
   `src/features/live/referral-detail.tsx` (2,523 lines): intake review, duplicate check,
   request information, clinical triage, funding review, accept (per service), then
   `first-visit-flow.tsx` to match a therapist and send the welcome. Server:
   `src/server/referrals.ts` (`referralAction`, `accept`).

**Decision:** keep one workflow, the new form. Retire the old multi-step referral page. Bring into
the new form the parts of the old flow that a therapy practice needs (triage, funding and consent
checks, several services, documents, notifications, the request-information loop). A referral
becomes the same modal, pre-filled from the referral, in a **referral mode** that adds the
acceptance decisions.

Also:

- Make the modal **wider** and give it a right rail.
- Send **notifications** when a patient is created (none are sent today in the new flow).
- Open the same modal, in the right mode, from the patient record and the clinical record.

## 2. What each flow does today

### 2.1 New flow (keep)

| Step                 | Where                                                                                                                                                      | Notes                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Identity and contact | core: first and last name, DOB (skippable with a reason), phone **and** email (both required since 7 Dec), contact method, who's calling                   | `coreSchema`, `patientOnlyCoreSchema` in `src/lib/live/intake.ts`                 |
| Duplicate check      | live, `/api/care/patients/duplicates`; "Use this patient" or "different person" with a reason                                                              | `findPatientDuplicates`                                                           |
| Optional sections    | address, representative, funding, referral (who referred), clinical, communication, consents, emergency                                                    | `toggleSections`, `sectionSchemas`; left off = saved as a **pending intake item** |
| Rules                | `intakeRules()`: home visit forces address, under-18 or someone-else caller forces representative, clinic settings force referral or consent               | runs in browser and on server                                                     |
| Visit (optional)     | therapy type, purpose, setting, verified clinician, time (today onwards), length, reason                                                                   | `addPatientAndBook` in one transaction, idempotent                                |
| Record built         | `newPatientRecord`: profile, contacts, consents, intake status, one need (course of care) assigned to the clinician, precautions from the clinical section | richer than the old flow                                                          |
| Notifications        | therapist (new visit) and existing patient (visit booked) only                                                                                             | **no notification when a patient is created**                                     |

### 2.2 Old flow (retire the screens, keep the useful parts)

| Phase           | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Code                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Submit          | Public, family, patient or staff form (multi-step `referral-form.tsx`). Reference, MRN and tracking link. Completeness gaps and duplicates run at once. **Admins are notified.**                                                                                                                                                                                                                                                                                                                                                                              | `submitReferral`                                                                                 |
| Intake review   | Take ownership, set region, decide duplicates, request information (emails the referrer, who answers on the tracking page), AI referral check                                                                                                                                                                                                                                                                                                                                                                                                                 | `referralAction` `take-ownership`, `set-region`, `duplicate`, `request-info`; `aiReferralReview` |
| Clinical triage | Admin sends to triage (Clinical Leads and Super Admins notified). Only a user with `referrals.triage` decides: Accepted, Waitlisted, Declined, More information. A reported risk needs a risk action **and** a precaution before Accepted.                                                                                                                                                                                                                                                                                                                    | `to-triage`, `triage`                                                                            |
| Funding review  | Verified or exception (with reason), service agreement Signed / Sent / Not required, consent recorded                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `funding`                                                                                        |
| Accept          | Blocked by `acceptBlockers` (triage accepted, funding recorded, consent recorded, agreement not "Sent", region set, duplicate decided). Per support: accept, waitlist or decline with reason; choose discipline for "Other". Creates the patient (or adds services to the existing one), one **needs-therapist** service per accepted support, precautions from triage, funding details, notes (diagnosis, goals, comments). Documents and the funding plan draft follow the patient. Held visits are confirmed. Accepted email to the referrer. Family link. | `accept`, `needFor`, `planFromReferral`, `emailAccepted`, `linkReferredPatient`                  |
| After           | Match a therapist per service, book the first visit, send the welcome (MRN, app access)                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `first-visit-flow.tsx`, `sendWelcome`                                                            |
| Other           | Waitlist, resume, decline, withdraw, document review and replacement, start a waitlisted service later                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `referralAction`                                                                                 |

### 2.3 What the rest of the system reads from these

- **Patient record and profile:** `client-detail.tsx` shows "From clinical triage" precautions,
  links to the referral, intake pending items (`CompleteIntakeSheet` in `pending-intake.tsx`),
  documents. `participants.ts` (`ensureProfile` → `initialRecord`) backfills profile, contacts
  and consents from the first referral for referral-made patients; `participants.ts:324` reads
  `referral.triage` for "reviewed by".
- **Funding:** `funding.ts:2069` treats a patient with no referral as cleared; with a referral it
  needs `triage.decision === "Accepted"` ("Cleared at clinical triage"). `planFromReferral` makes
  the first funding plan draft.
- **Operations:** `operations-hub.ts:299-315` flags "Clinical review not complete" when a
  referral reports risk and has no triage; `ops-review` can fire `to-triage` / `triage`.
  `operations-engine.ts:463` records triage as a step.
- **Lists and boards:** `referral-queue.tsx` (Patients → Referrals tab), `care-board.tsx`
  (accepted referrals waiting for a therapist), `patient-brief.tsx`, `patient-history.tsx`,
  reports (`reports.ts`, `reports-analytics.tsx`, `report-catalogue.ts`).
- **Assistant knowledge:** `src/lib/knowledge/workflows.ts` and `product.ts` describe the
  referral steps; update them when the flow changes.

## 3. Gap analysis

"Keep" means the behaviour moves into the new modal. "Drop" means it goes with the old page.

| Capability                                                           | Old                                                            | New today                                                                              | Decision                                                                                                                            |
| -------------------------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Patient created with profile, contacts, consents, intake status      | partly (lazy backfill, no intake status, no emergency contact) | yes                                                                                    | New record builder for both                                                                                                         |
| Real email on the patient's app account                              | yes (checks it isn't taken)                                    | **no**: `pending-…@intake.medisense.invalid` placeholder, though email is now required | **Fix**: use the real email, with the same "already in use" check and a link-to-existing option                                     |
| Notification: patient created                                        | n/a                                                            | **none**                                                                               | **Add** (§5)                                                                                                                        |
| Notification: new referral                                           | yes, admins                                                    | n/a                                                                                    | Keep (unchanged, `submitReferral`)                                                                                                  |
| Duplicate check                                                      | yes, at submit, decided by admin                               | yes, live                                                                              | Keep the new live check. In referral mode, show the referral's stored duplicates too                                                |
| Completeness gaps                                                    | yes (`completenessGaps`)                                       | pending items only                                                                     | Keep. Show gaps in the right rail in referral mode                                                                                  |
| Request information from the referrer                                | yes (email plus tracking page answer)                          | no                                                                                     | **Keep** as a referral-mode action                                                                                                  |
| AI referral check                                                    | yes (`aiReferralReview`)                                       | no                                                                                     | Keep as an optional right-rail card (respects the AI switch: `<AiOnly>`)                                                            |
| Documents (NDIS plan, reports), review and replace                   | yes                                                            | no                                                                                     | **Keep**: a Documents section in referral mode, carried to the patient on accept. Upload in direct mode is phase 4 (optional)       |
| Several services requested, each with frequency                      | yes (`supports[]`)                                             | one discipline, tied to the visit                                                      | **Add** a "Services requested" section: a list of support plus frequency, with accept / waitlist / decline per row in referral mode |
| Goals and comments                                                   | yes                                                            | no (only the visit reason)                                                             | **Add** "Goals" and "Notes" text to the clinical or a new "Goals" section                                                           |
| Support coordinator, signatory, booking contact                      | yes                                                            | representative only                                                                    | **Add** contact rows (role: Signatory, Booking contact, Support coordinator) to the representative section, or a "Contacts" section |
| Service location (school, daycare, community) with on-site contact   | yes                                                            | setting plus place name and address                                                    | Keep the new setting; add the on-site contact fields for community                                                                  |
| Clinical triage (Clinical Lead only, risk needs plan and precaution) | yes                                                            | no; the clinical section only stores answers                                           | **Add** a "Clinical review" section (§4.4). Business rule unchanged                                                                 |
| Funding verification, service agreement, consent recorded            | yes                                                            | consents section records two consents; no verification or agreement                    | **Add** to the funding section in referral mode, and when funding is NDIS or Aged Care in direct mode (§4.5)                        |
| Region                                                               | admin sets it                                                  | from postcode, else "Brisbane North"                                                   | Keep automatic; show it in the rail with a change link                                                                              |
| Waitlist, resume, decline, withdraw                                  | yes                                                            | no                                                                                     | Keep as referral-mode actions                                                                                                       |
| Welcome message (MRN, app access)                                    | yes, after matching                                            | no                                                                                     | **Add** to both, sent after create (or offered as a button on the done screen)                                                      |
| Funding plan draft                                                   | yes (`planFromReferral`)                                       | no                                                                                     | **Add** for direct adds with a funding section                                                                                      |
| Held (tentative) visits confirmed on accept                          | yes                                                            | n/a                                                                                    | Keep                                                                                                                                |
| Family link for a family-sent referral                               | yes                                                            | n/a                                                                                    | Keep                                                                                                                                |
| Therapist allotment                                                  | separate step (care board)                                     | at booking (verified clinicians only)                                                  | Keep both: book now, or leave the service "needs therapist" for the care board                                                      |
| Multi-step referral page                                             | yes                                                            | n/a                                                                                    | **Drop**                                                                                                                            |
| Staff "Enter a referral" multi-step form at `/care/new`              | yes                                                            | n/a                                                                                    | **Drop** for staff: the modal with the Referral section on replaces it. The public, patient and family referral forms stay          |

## 4. Target design

### 4.1 One component, four modes

Keep `AddPatientForm` as the single component (rename the export to `PatientIntake` only if
it stays cheap; keep the file). Replace the loose props (`initialMode`, `modeTabs`,
`withVisit`, `visitOptional`, `scope`) with one `mode` prop plus context:

| Mode       | Opened from                                                   | Shows                                                                                                                         | Primary action         |
| ---------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `add`      | Add patient (Quick add, Overview, Patients, admin app)        | core, sections, "Book a visit now" switch (on)                                                                                | Add patient (and book) |
| `book`     | Book visit, Calendar, patient record, care board              | Existing / New tabs, visit required                                                                                           | Book visit             |
| `referral` | Referral notification, Referrals list, `/care/referrals/[id]` | everything pre-filled from the referral, plus Services requested, Clinical review, Funding check, Documents, referral actions | Accept referral (§4.3) |
| `complete` | Patient record "Complete intake", clinical record             | the patient's pending sections only, no visit                                                                                 | Save intake            |

`scope: "therapist"` stays as is for therapist booking (own patients, own routes).

`complete` replaces `CompleteIntakeSheet` in `pending-intake.tsx` (it uses the same section
bodies; check `completeIntake` in `intake.ts:1114` and reuse it as the server call).

### 4.2 Layout (wider modal with a right rail)

- Open it in `Sheet size="lg"` (`sm:max-w-295`, about 1180px) instead of the default `md`
  (`sm:max-w-3xl`). Every opener must pass `size="lg"`; list in §6. The admin app's `AppSheet`
  is inside the phone frame; leave it.
- Inside, a 12-column grid (design rules §7: records are a main column plus a sticky right rail):
  - **Main (8 cols):** Patient, Services requested, Visit, More details (sections), and in
    referral mode Clinical review, Funding check, Documents.
  - **Right rail (4 cols, sticky):** "Before you accept" (or "Before booking") checklist built
    from the same rules the server uses, pending intake items, duplicate state, region, referral
    facts (reference, source, submitted by, date, status), the AI referral check (AI-only), and
    the primary action with blocked reasons underneath (design rules §9).
- Under 1024px the rail drops below the main column. Keep the sticky footer button on phones.
- Use tokens only. AI parts use `AiDraft`/`AiMark`; rules use `RuleMark`; the triage decision
  ends in a `Signature` (design rules §6).

### 4.3 Referral mode

**Open:** `GET /api/care/referrals/[id]` already returns `ReferralDetailDto`. Add a pure mapper
`referralToIntakeDraft(r: ReferralInput): IntakeDraftValues` in a new
`src/lib/live/referral-intake.ts` with unit tests. Mapping:

| Referral field                                           | Modal field                                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `participant.firstName/lastName/dateOfBirth/email/phone` | core                                                                                        |
| `participant.address`                                    | address section (on)                                                                        |
| `booking.method`                                         | core contact method                                                                         |
| submitter role relationship to patient                   | core "who's calling" (`someone-else` unless role is Participant)                            |
| `funding` (same `fundingSchema`)                         | funding section (on)                                                                        |
| `signatory`, `booking`, `supportCoordinator`             | contacts (§3: representative section gains contact rows)                                    |
| `location.type`, address, on-site contact                | visit setting, place, on-site contact                                                       |
| `clinical` (same `clinicalSchema`)                       | clinical section (on)                                                                       |
| `supports[]`                                             | Services requested list                                                                     |
| `goals`, `comments`                                      | Goals and notes                                                                             |
| `consent.privacy`, `shareWithClinicians`                 | consents section: privacy notice and general care marked "Given by referrer"; staff confirm |
| `submitter`                                              | referral section (on, read-only in referral mode)                                           |

Staff may correct any pre-filled field; the stored referral keeps what was sent (`data`), and the
patient record gets the corrected values. Audit records what changed.

**Actions in referral mode** (right rail and footer):

- **Accept referral**: enabled when the rail checklist is clear. One server call (below).
- **Request information**: the existing `request-info` action (sheet with gap picker and message).
- **Send to clinical review**: the existing `to-triage` action, for a user who can't triage.
- **Waitlist**, **Decline**, **Withdraw**: existing actions, each with a required reason and a
  deliberate confirmation (design rules §9).
- After any of these the modal closes, a toast shows the result, and the referral list refreshes.

**Accept server call:** add `POST /api/care/referrals/[id]/accept-intake` (permission
`referrals.process`), body `{ intake: AddPatientInput-like payload, services: decisions,
otherDisciplines, triage?, funding?, visit? }`. In `src/server/referrals.ts`, write
`acceptFromIntake()` that:

1. Loads the referral; refuses unless status is one that can reach Accepted.
2. Applies the triage block if present and allowed (same checks as the `triage` case:
   `referrals.triage` permission, risk needs `riskAction` and `precaution`).
3. Applies the funding block (same checks as the `funding` case).
4. Runs `acceptBlockers` (unchanged rules) against the updated referral; refuses with the list.
5. Builds the patient with the **new** record builder (`newPatientRecord`-style: profile,
   contacts, consents, intake status, emergency contact) from the edited intake values, with one
   need per accepted service (`needFor`), precautions joined with the triage precaution, notes from
   diagnosis, goals and comments. For an existing patient (duplicate decided), add services as
   `accept` does today.
6. Uses the real email for the user account (refuse if taken by someone else; offer the duplicate
   link instead).
7. If a visit was chosen, books it for the matching service with the verified clinician (reuse
   the booking part of `addPatientAndBook`; consider extracting `bookVisitInTx()`), and marks that
   need assigned. Other services stay `needs-therapist` for the care board.
8. Moves documents, makes the funding plan draft, confirms held visits, emails the referrer, links
   family: everything the current `accept()` does after the insert.
9. Writes audit entries and the notifications in §5.
10. Runs in one MongoDB transaction where the current code inserts (users, clients, appointments,
    referral status). Email and notifications go after the commit and never undo it.

Refactor: keep `accept()` working for the operations hub until §6 step 7 removes its last caller,
then make `accept()` a thin wrapper over `acceptFromIntake()` or delete it.

**Statuses:** keep the `ReferralStatus` machine and history as they are. The public tracking page,
reports and operations read them. The modal moves a referral through the same statuses in one
sitting; for example an accept with triage and funding in the same call writes history entries
Clinical Triage → Funding Review → Accepted.

### 4.4 Clinical review section

- Shown in referral mode always, and in add or book mode when the clinical section reports
  `knownRisk` or `behaviours` other than "No" (use `needsRiskReview`).
- Fields: decision (Accepted, Waitlisted, Declined, More information), review notes (required),
  risk management action and precaution (both required when risk is reported and the decision is
  Accepted). Ends with a `Signature` block for the reviewer.
- Editable only by users with `referrals.triage` (today `isClinical` in `referrals.ts:557`). Others
  see it read-only with "Waiting for a Clinical Lead" and the **Send to clinical review** button,
  which notifies Clinical Leads and Super Admins (same as `to-triage`).
- Direct add with reported risk: the patient is created, but the record carries an open clinical
  review: store a `clinicalReview` item on the patient (new field on `ClientDoc.intake`, state
  `pending`), show it in the rail, block assignment and booking until a Clinical Lead completes it
  (business rule: no assignment if risk checks fail). Add an operations item like
  `operations-hub.ts:315` for patients, not only referrals.
- The precaution becomes the patient's precaution callout (`precautions`), as today.

### 4.5 Funding check

- In referral mode and whenever the funding source is NDIS or Aged Care: verification (Verified /
  Exception with reason), service agreement (Signed / Sent / Not required), consent recorded.
- Same rules as `acceptBlockers`: agreement "Sent" or consent not recorded blocks acceptance;
  in direct mode it leaves an intake item pending instead of blocking (direct bookings stay quick).
- `funding.ts:2069` decides "cleared" from the referral's triage. Extend it to read the patient's
  own clinical review for patients without a referral, so direct adds with risk aren't shown as
  cleared.

## 5. Notifications

Use `notify()` and `publish()` from `src/server/live.ts`. No clinical details in any notification
(rule from `referrals.ts` triage: "No clinical details in the notification itself").

| Event                                                                | Who                                                                                    | Title                                      | Link                                                                     |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------ |
| Patient added (direct, `addPatientOnly` and `addPatientAndBook` new) | admins with `schedule.manage` or `referrals.process`, except the person who added them | `New patient: {name} ({MRN})`              | `/care/{clientId}`                                                       |
| Patient added with reported risk                                     | Clinical Leads and Super Admins                                                        | `Clinical review needed: {MRN}`            | `/care/{clientId}?intake=review` (opens the modal)                       |
| Referral received                                                    | admins (exists)                                                                        | unchanged                                  | change href to open the modal: `/care/referrals/{id}` keeps working (§6) |
| Sent to clinical review                                              | Clinical Leads and Super Admins (exists)                                               | unchanged                                  | same                                                                     |
| Referral accepted                                                    | admins; the assigned therapist if a visit was booked; the patient (app)                | `Referral {ref} accepted` / `New visit: …` | `/care/{clientId}`                                                       |
| Visit booked                                                         | therapist and patient (exists)                                                         | unchanged                                  | unchanged                                                                |
| Welcome                                                              | patient (email or text, through `queueMessage`)                                        | existing WELCOME template                  | n/a                                                                      |

Add a test that each create path calls `notify` with the expected recipients (mock `./live`).

## 6. Entry points and routes

| Entry point                                                            | Today                                     | After                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quick add → New patient (`components/shell/quick-add.tsx:103`)         | `BookVisitPanel initial="new"` in `Sheet` | `mode="add"`, `size="lg"`                                                                                                                                                                                                                |
| Quick add → Add referral (`quick-add.tsx:78`)                          | `router.push("/care/new")`                | opens `mode="add"` with the Referral section switched on                                                                                                                                                                                 |
| Overview tiles (`overview-top.tsx:255, 293, 311`)                      | `/care/new`, `BookVisitPanel`             | same as above, `size="lg"`                                                                                                                                                                                                               |
| Patients hub (`patients-hub.tsx:150-158`)                              | `BookVisitPanel initial="new"`            | `mode="add"`, `size="lg"`                                                                                                                                                                                                                |
| Referrals tab (`referral-queue.tsx`)                                   | rows link to `/care/referrals/[id]`       | rows open the modal in `mode="referral"`                                                                                                                                                                                                 |
| `/care/referrals/[id]` page                                            | `ReferralDetail` multi-step               | a slim page: referral facts, status history, audit trail, documents, plus an **Open intake** button that opens the modal (and opens it on load). Notification links keep working                                                         |
| `/care/new`                                                            | `ReferralForm mode="staff"`               | redirect to `/care?add=referral` (the Patients hub, `src/app/care/page.tsx`; opens the modal). Keep the AI extraction banner by moving `AiReferralBanner` into the modal's Referral section as "Fill from a referral document" (AI-only) |
| Patient record (`client-detail.tsx:201, 217`)                          | `CompleteIntakeSheet`, `BookVisitPanel`   | `mode="complete"` and `mode="book"`, `size="lg"`; add **Add a service** (`mode="book"` with the Services section)                                                                                                                        |
| Clinical record pages (`record-page.tsx`, `clinical-hub.tsx`)          | none                                      | add the same **Complete intake** and **Clinical review** buttons when items are pending                                                                                                                                                  |
| Care board (`care-board.tsx:475`), Calendar (`schedule-board.tsx:295`) | `BookVisitPanel`                          | `mode="book"`, `size="lg"`                                                                                                                                                                                                               |
| Session follow-up (`visit-closure.tsx`) and therapist app              | `scope="therapist"`                       | unchanged                                                                                                                                                                                                                                |
| Admin app (`admin-app.tsx:209`)                                        | `AppSheet`                                | `mode="add"`; keep `AppSheet`                                                                                                                                                                                                            |
| Operations hub actions (`ops-review`, `operations-hub.ts:784-788`)     | fire `to-triage` / `triage`               | link to the modal in referral mode instead of acting inline                                                                                                                                                                              |

Add the new query handling (`?add=referral`, `?intake=review`) to one small client hook so every
page opens the modal the same way. Register new routes in
`src/app/api/care/route-permissions.test.ts` and `src/lib/permissions/pages.ts` where needed.

## 7. What to delete

After the modal covers everything above and the tests pass:

- `src/features/live/referral-detail.tsx`: `IntakeReview`, `ClinicalTriage`, `FundingReview`,
  `NextStep`, `ServiceOutcomes`, `RegionPicker`, `RequestInfoSheet` (move this one into the modal),
  `ReasonSheet` (move). Keep `ReferralContent` / `InfoCard` only if the slim page uses them.
- `src/features/live/first-visit-flow.tsx`.
- `ReferralForm mode="staff"` and its staff-only branches. Keep the public, patient and family
  modes and `referral-form.tsx` itself.
- `BookVisitPanel` wrapper in `quick-book.tsx` once every opener passes `mode`.
- `CompleteIntakeSheet` once `mode="complete"` replaces it.
- Unused `referralAction` cases only when nothing calls them (keep `request-info`, `to-triage`,
  `waitlist`, `resume`, `decline`, `withdraw`, `document-review`, `start-service`, `welcome`).
- Update `src/lib/knowledge/workflows.ts`, `product.ts`, `page-guides.ts`, `docs/patient-intake-plan.md`
  and `docs/MANUAL_TEST_GUIDE.md` to describe one workflow.

## 8. Build order

Each step ends with `pnpm check` (lint, typecheck, prettier), `pnpm test`, and a commit. Steps 1 to 3 change
nothing visible except the fixes.

1. **Record and notification fixes (small, safe).**
   - Real email on the account in `addPatientAndBook` (new mode) and `addPatientOnly`, with the
     "already in use" check.
   - Notifications from §5 for direct adds.
   - Tests in `src/server/intake.test.ts`.
2. **Pure pieces with tests.** `referralToIntakeDraft` mapper; services-requested schema
   (`supports` list with frequency) added to the intake schemas; contact rows; goals and notes;
   clinical review schema and rules (reuse `needsRiskReview`, the triage rules and
   `acceptBlockers`). Tests in `src/lib/live/*.test.ts`.
3. **Server `acceptFromIntake`** and the route, plus extracting `bookVisitInTx` from
   `addPatientAndBook`. Unit tests for the pure record building. Route permission test.
4. **Modal refactor:** the `mode` prop, the wide layout with the right rail, Services requested,
   Goals and notes, contact rows. All existing openers move to `mode` and `size="lg"`. No
   referral mode yet. Check every opener in the browser at 1440×900 and at 390px.
5. **Referral mode** in the modal: pre-fill, Documents, Clinical review, Funding check, rail
   checklist, referral actions, Accept. The Referrals tab and `/care/referrals/[id]` open it.
6. **Direct-add clinical review** (§4.4): the pending clinical review item, the Clinical Lead
   notification, booking and assignment blocked until done, funding clearance read from it.
7. **Entry points** (§6): `/care/new` redirect, Quick add and Overview "Add referral", patient
   record and clinical record buttons, operations hub links.
8. **Delete** the old screens (§7) and update the knowledge base and docs.

## 9. Acceptance checks

Run these by hand at the end, signed in through the quick sign-in on `/login`:

1. Send a referral from `/refer` with NDIS funding, two supports and a reported risk. Admins get
   a notification; it opens the modal in referral mode with everything pre-filled.
2. As an admin who isn't a Clinical Lead, the Clinical review is read-only; **Send to clinical
   review** notifies Clinical Leads. **Accept** is disabled, with the reasons listed under it.
3. As a Clinical Lead, accept with a risk action and a precaution; record funding Verified,
   agreement Signed, consent recorded; accept one support and waitlist the other with a reason;
   switch on "Book a visit now" and book with a verified clinician today.
4. The patient record shows profile, contacts (signatory, booking, coordinator), consents, the
   precaution callout, documents, funding plan draft, one assigned service and one waitlisted,
   and the visit. The referrer receives the accepted email; the tracking page says Accepted.
5. Request information from the modal; answer from the tracking page; the referral comes back to
   review and the modal shows the answer.
6. Add a patient directly with no visit: admins are notified; the patient's app account uses
   their real email. Add one with reported risk: Clinical Leads are notified and booking is
   blocked until the review is done.
7. Book visit, Calendar, care board and the therapist follow-up still work as before.
8. `/care/new` lands in the modal; no screen links to the old multi-step page.

## 10. Risks and open questions

- **Rules that must not change** (`CLAUDE.design.md` §12): Clinical Lead-only triage; risk needs a
  plan and a precaution; no assignment when credentials, scope or risk fail; patients never see
  clinical notes or risks. The modal must enforce them on the server, not only hide buttons.
- **Referrals mid-way** (Clinical Triage, Funding Review, Needs Information, Waitlisted) when this
  ships: referral mode must open any status and show what is already recorded (`triage`,
  `fundingReview`, `infoRequests`) read-only, with only the next allowed actions.
- **Existing patients without intake status** (made by the old accept): `mode="complete"` must
  treat a missing `intake` as all sections pending, or build it from `initialRecord`.
- **Large component:** `add-patient-form.tsx` is about 1,450 lines. Split it while refactoring:
  `patient-intake/` with `core.tsx`, `services.tsx`, `visit.tsx`, `clinical-review.tsx`,
  `funding-check.tsx`, `rail.tsx`, `referral-actions.tsx`, and one state hook. Keep
  `"use client"` on the leaves.
- **Open question for the product owner:** should a direct add with NDIS or Aged Care funding
  require the funding check before booking, or only leave it pending? This plan leaves it pending.
- **Open question:** should the waitlist and decline per service stay (old accept has it), or is
  "accept the referral, add services later" enough? This plan keeps per-service decisions.
