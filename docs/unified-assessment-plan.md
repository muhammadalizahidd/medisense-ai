# One patient profile and one assessment flow

Plan for Claude Sonnet 5.5. Read the whole file before starting. Do one build step at a time, in order (section 9), and run `pnpm exec tsc --noEmit`, `pnpm exec eslint` on changed files and `pnpm exec vitest run src` at the end of each step. Commit once per step, no attribution trailer, lower-case Conventional Commit subject (CLAUDE.md).

## 1. What we are fixing

Today the product has **two assessment systems** and **four patient pages**, and a therapist has to know which one to open.

| Today                    | Where                                                                                                                                                                                                    | What it is                                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module 12 assessment     | `assess-workspace.tsx` (2,459 lines, 10 tabs), `assess-queue.tsx`, `server/assess.ts`, `lib/live/assess.ts`, routes `/care/assessments/[id]`, `/therapist/assessments/[id]`, API `/api/care/assessments` | Templates, domains, observations, measures and scores, evidence, visits, report, approval and sharing. Stored as an extension (`assessExt`) of the base `assessments` document. |
| Clinical assessment      | `assessment-editor.tsx` (724 lines), `server/clinical.ts`, `lib/live/clinical.ts` (`AssessmentDto`, `templateFor`, `assessmentGaps`), API `/api/clinical/assessments`                                    | Consent, per-section entries, activities, findings, limitations, recommendation. Same base `assessments` document.                                                              |
| Visit "Assessment" tab   | `session-workspace.tsx` (9 tabs), `intake/assessment-choice.tsx`                                                                                                                                         | Chooses brief / prior / formal / assessment-only. Starts nothing on its own.                                                                                                    |
| Therapist app visit flow | `therapist-app.tsx` (`brief` then `checkin`), `POST /api/visits/[id]/checkin`                                                                                                                            | Check-in with attendees and safety, mobile.                                                                                                                                     |

| Patient pages today    | File                                                                         | Used by                      |
| ---------------------- | ---------------------------------------------------------------------------- | ---------------------------- |
| Admin patient page     | `client-detail.tsx`, `/care/[clientId]`                                      | Office staff                 |
| Therapist patient page | `therapist-patient.tsx`, `/therapist/patients/[id]`                          | Therapists                   |
| Clinical record        | `record-page.tsx`, `/care/records/[id]`, `/therapist/records/[id]` (11 tabs) | Clinical                     |
| Booking snapshot       | `participant-profile.tsx`, `patient-brief.tsx`                               | Booking wizard, quick glance |

Both assessment systems already share one stored document. So this is mostly a **front-end and flow consolidation**, plus three new things: the guided flow, check-in tied to starting an assessment, and voice recording.

## 2. The target, in plain words

1. **One patient profile.** One component, `PatientProfile`, opened from every patient link in the product. What a person sees depends on their permissions, not on which page they came from. Funding is visible only to people who may see funding.
2. **One assessment flow.** Whenever a therapist starts an assessment, they land in a focused screen: a patient strip at the top, four numbered steps, a footer with "Save draft" and "Next: …". This replaces the 10-tab workspace and the clinical editor.
3. **Recording.** When the assessment starts, and only with consent, a voice recording runs and is saved to our database against the assessment.
4. **Notes and sign-off come after.** Findings, report, signature, then hand-off to the treatment plan and follow-up booking.

Reference: the OT Home Assessment prototype screenshot. Take only its **layout**: a header band with patient chips (name, funding, visit, risk), numbered underline tabs, one centred content column of cards, a sticky footer with a secondary and a primary button. Build it with our tokens and components (`PageHeader`, `Tabs`, `Group`, `Switch`, `Select`). Do not copy its dark colours or its tab names.

## 3. Rules that do not change

From CLAUDE.design.md section 12 and the permission files. Every build step must keep them.

- **AI never writes the clinical assessment.** It may flag what is missing, draft a note wording from what the therapist dictated, or transcribe. Anything AI produces carries `AiMark` ("AI draft, needs your approval") and needs a named human approval. Respect the organisation AI switch: call models only through `src/lib/ai/engine.ts`, catch `AiDisabled`, keep a manual path, hide AI-only parts with `<AiOnly>` or `data-ai-only`.
- **Recording is off by default** and starts only after a named person gives consent, recorded with who and when. Declined or not asked means no recording, and the flow continues without it.
- **Patients never see clinical notes, risks or recordings.** Nothing from this work goes to `/portal` or the patient app.
- **Signed records change only by amendment.** Keep the existing `sign`, `co-sign`, `amend` actions and their rules.
- **Only the assessing or treating therapist signs, amends, checks in and records a session** (`always-enforced.ts`).
- **A reported risk opens a Clinical Lead review.** Keep the `safety` domain behaviour and the existing clinical review flow.
- **No proprietary questions, norms or cut-offs.** Templates hold prompts only. Scores are typed in by the clinician with instrument metadata (header comment of `lib/live/assess.ts`).
- **Funding never shows to roles without the funding view permission.** Check what permission id is used for viewing (the catalogue has `funding.edit`; find the view one before coding) and gate with `can()`, never by role name. The role-name ratchet test (`src/lib/permissions/ratchet.test.ts`) forbids quoted role names in new or changed non-test files.
- Tokens only for colour. Australian English. "Patient", never "client", in anything read.

## 4. The patient profile

### 4.1 Shape

One component `src/features/live/profile/patient-profile.tsx`, props `{ clientId, base }` where `base` is `/care` or `/therapist` so each shell keeps its own navigation, exactly as `RecordPage` and `AssessWorkspace` already do with `base`. Same tabs, same content, different outer frame.

Canonical route: `/care/[clientId]` (office) and `/therapist/patients/[id]` (therapist shell). Both render `PatientProfile`. The old record routes become redirects with a tab:

- `/care/records/[id]` → `/care/[id]?tab=clinical`
- `/therapist/records/[id]` → `/therapist/patients/[id]?tab=clinical`

Keep `?tab=` in the URL (the shared `Tabs` and `useTab` already do this).

### 4.2 Tabs and who sees them

| Tab                   | Content (reuse, do not rewrite)                                                                                   | Visible to                                   |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Overview              | Header, intake status, next visit, open tasks, clinical review panel, quick actions (`PatientQuickActions`)       | everyone with patient view                   |
| Visits and notes      | `therapist-patient` visits list and note status, `visit-list`                                                     | clinical, office                             |
| Assessments           | List of this patient's assessments with status; **Start assessment** button                                       | clinical; office sees status only            |
| Plan                  | Treatment plans (`plan-list`, `plan-editor`)                                                                      | clinical, office read                        |
| Progress and reports  | `progress-hub` pieces for one patient                                                                             | clinical                                     |
| Clinical record       | `record-clinical` content: history, conditions and medicines, risks, entries, timeline, care team, reconciliation | clinical                                     |
| Consent and documents | Consent states, documents, app access                                                                             | office, clinical                             |
| Funding               | Funding plan, budget, agreement                                                                                   | only people with the funding view permission |
| History and access    | Audit and access log                                                                                              | people with the audit permission             |

Move each existing tab body into `src/features/live/profile/<tab>.tsx` by extracting, not copying: `client-detail.tsx` and `therapist-patient.tsx` already have most of these as inner functions. Delete duplicates once both pages render `PatientProfile`.

`ParticipantProfile` (booking wizard snapshot) and `PatientBrief` stay as small summary cards. They are not pages.

### 4.3 Header strip (also reused inside the assessment flow)

Component `PatientStrip`: avatar, name, MRN in `font-mono`, age, suburb, then chips: funding stream (only with funding view permission), setting and time of the current visit, **Risk flagged** (`bg-over-bg text-over`, text label, never colour alone). Used on the profile and at the top of the assessment flow so context never changes.

## 5. The assessment flow

### 5.1 Entry points (all go to one place)

- Patient profile, Assessments tab: **Start assessment**.
- Visit page `/care/sessions/[id]` and the therapist visit: the "Assessment" card (`AssessmentChoiceCard`). Choosing **formal** or **assessment-only** shows **Start assessment**, which creates the assessment (`createAssess`, already links client, need and visit) and navigates to the flow. Choosing brief or prior keeps today's behaviour (no flow).
- Therapist app, today list: "Start visit" for an assessment visit goes straight to Step 1.
- Assessment queue rows (`assess-queue.tsx`) open the same flow.

Route: `/care/assessments/[id]` and `/therapist/assessments/[id]`, both rendering `AssessmentFlow` with `base`. Optional `?step=` for deep links. Notifications and links that already point at these routes keep working.

### 5.2 The four steps

Shrunk from 10 tabs. Template choice is automatic from discipline, support and setting (`templateFor`, `essentialDomains`, `contextDomains`); the template builder stays an admin setting, not part of the flow.

**Step 1. Check-in and consent** (required)

- Arrival check-in: time, who is present and in what role (`respondents`), identity confirmed, safe to proceed. This reuses `checkIn` in `server/clinical.ts` and the `identity` domain. Starting here moves the assessment Ready → In Progress.
- Consent, one block with three separate answers: assessment, information sharing, **voice recording**. Each is Obtained / Declined / Pending / Not applicable with who gave it and when (`consentStates`, existing `consent` domain).
- Safety screen: the existing `safety` domain. A concern opens the Clinical Lead review and shows the existing "reviewed before booking" wording.
- **Start assessment** button at the bottom of the step. Pressing it starts the recording if recording consent is Obtained (section 6), and moves to Step 2. If the visit is telehealth, the existing telehealth room is the audio source (section 6.5).

**Step 2. Assess** (required)

- Guided sections from the template, one card each, collapsing to a one-line summary once complete (the reference layout): participant goals and concerns (reported), function and activities (`ActivityRecord`: participation, assistance level, frequency, safety), environment (home access, school site or telehealth suitability by setting), measures and scores (instrument name, version, date, raw score, typed in), evidence (photos with sensitivity and consent, `evidenceTypes`).
- **Reported and observed are separate fields** everywhere (the existing `sources` and `evidenceQuality`).
- "Not assessed" needs a reason (`notAssessedReasons`).
- Autosave every field change as a draft (existing `observe`, `measure`, `score`, `evidence`, `domain` actions). Save draft button in the footer confirms.

**Step 3. Findings and recommendations** (required)

- Clinical findings, limitations, outcome (`outcomes`: report only, treatment recommendation, further assessment, referral, no service, pause, discharge) and recommendations, including equipment and home modification items.
- A "Still needed" panel built from `assessmentGaps` and the Module 12 review rules. It is the same panel the old Review tab was, now inline.
- No AI text in this step. AI may only appear as a quiet "what is missing" flag.

**Step 4. Notes, report and sign** (required to finish)

- Recording stops when the therapist presses **End assessment** (top of this step). Show the saved length and "Saved to the patient record".
- Visit notes: free text and dictation (reuse `use-dictation.ts`). Optional **AI draft of the report wording** from the therapist's own findings and notes, using the existing `ai-report` action, labelled `AiMark`, editable, accepted by name (`review-report`).
- Review, sign (`submit`, `sign`), co-sign when the template or risk needs it (`assessments.cosign`), release to the people allowed (`release`). Reuse `Approval`.
- After signing, show a **What next** card with three buttons: Create treatment plan (opens `plan-editor` pre-filled from the recommendations), Book follow-up (`AddPatientForm mode="book"` with the patient and discipline pre-set), Back to the patient.

### 5.3 Layout

`AssessmentFlow`:

```
PatientStrip (chips)
Stepper: 1 Check-in and consent · 2 Assess · 3 Findings · 4 Notes and sign
RecordingBar (sticky under the stepper, only while recording)
one centred column (max-w-4xl) of cards for the current step
Sticky footer: [Back] ........ [Save draft] [Next: <step name>]
```

Reuse the step navigation and "jump to the first missing field" behaviour from `AddPatientForm` (`goToFirstProblem`, `stepOf`, `stepTried` in `src/features/live/intake/add-patient-form.tsx`): pressing Next on a step with a missing required answer scrolls to and focuses the first missing field. Extract a small shared helper `useStepGuard` rather than copying.

Mobile (therapist app): one card at a time, footer buttons pinned, the recording bar as a compact pill. Do not build a second mobile-only flow; the same component is responsive (`@container`).

### 5.4 Old tabs to new steps

| Old Module 12 tab    | Goes to                                               |
| -------------------- | ----------------------------------------------------- |
| Overview             | Patient strip and step status                         |
| Plan and template    | Automatic; admin settings keep the builder            |
| Workspace            | Step 2                                                |
| Measures and scores  | Step 2                                                |
| Evidence             | Step 2                                                |
| Visits               | Step 2 (a small "this assessment across visits" list) |
| Review and missing   | Step 3 panel                                          |
| Report               | Step 4                                                |
| Approval and sharing | Step 4                                                |
| History              | Patient profile, History tab (and a link from Step 4) |

The clinical editor's consent, sections, activities, findings and recommendation fields all exist in the base document and in Module 12's extension, so nothing is lost.

## 6. Voice recording

### 6.1 Behaviour

- Starts only when recording consent is Obtained and the therapist presses **Start assessment**. A visible bar shows "Recording" with the timer, Pause and Stop. The patient strip also shows a recording dot, so it is never hidden (design rule: the recording badge is visible to everyone in the room).
- Pause and resume create segments. Ending the assessment stops it. Leaving the page while recording asks for confirmation.
- Declined, not asked or microphone blocked: the flow continues, the bar says "Not recording" and the reason is stored.
- Audio only (voice), not video. Browser `MediaRecorder` with `audio/webm;codecs=opus` (fall back to `audio/mp4` on Safari).

### 6.2 Storage

Follow the telehealth pattern (`server/telehealth.ts`: `recording.media`, `segments`, `retentionUntil`, `deleted`, `restricted`, `accessLog`) and the photo pattern (`server/photos.ts`: `Binary` in the database, size-checked).

- Add to `AssessExtDoc` in `server/assess.ts`: `recording: { status, consent: { given, by, at } | null, segments: {start, end}[], durationSec, chunkCount, byteSize, retentionUntil, restricted, deleted: {reason, byName, at} | null, accessLog: {byName, purpose, action, at}[] } | null`.
- New collection `assessAudio`: one document per chunk `{ assessmentId, seq, data: Binary, at }`, each chunk at most 1 MB. Index `{ assessmentId: 1, seq: 1 }`. Chunks keep us far under MongoDB's 16 MB document limit and let a long assessment survive a dropped connection.
- Browser sends a chunk every 10 seconds (`MediaRecorder.start(10000)`), with retry and an in-memory queue. If upload fails repeatedly, keep chunks in IndexedDB and flush on reconnect; show "Saving…" or "Some audio not saved yet" honestly.
- Retention: reuse the telehealth recording retention setting. Ask the client what the default should be (open question 1).

### 6.3 API

Under `src/app/api/care/assessments/[id]/recording/`, registered in `src/app/api/care/route-permissions.test.ts`:

- `POST` body `{ type: "start" | "pause" | "resume" | "stop" }`: updates `recording` status; start requires consent Obtained and the assessing therapist.
- `PUT` one chunk (binary body with `seq` header): appends to `assessAudio`; idempotent on `(assessmentId, seq)`.
- `GET` with a Range header: streams the joined audio for playback. Every play writes `accessLog`.
- `DELETE` with a reason: only a Clinical Lead, soft delete, audited, as in telehealth.

New permissions in `src/lib/permissions/catalogue.ts`: `assessments.record` (start and upload, the assessing therapist) and `assessments.recording.play` (playback and download). Add them to the golden and wiring tests the repo already has (`permissions-golden.test.ts`, `wiring.test.ts`); fix those tests deliberately, do not loosen them.

### 6.4 Playback and AI

- Playback sits in Step 4 and in the profile's Assessments tab, behind `assessments.recording.play`, with the access log under it.
- Optional transcript: a button "Transcribe (AI draft)" calls `generateJson` in `engine.ts`, results shown with `AiMark`, never merged into findings automatically. If AI is off, the button is hidden. Build this last (step 9, optional).

### 6.5 Telehealth visits

A telehealth assessment already has recording consent and audio media in the room (`telehealth-room.tsx`, `recording.media.audio`). Do not record twice: for telehealth, Step 1 shows the room's recording status and links the existing recording to the assessment. In-person and home visits use the new recorder.

## 7. Permissions summary

| Action                               | Needs                                                      |
| ------------------------------------ | ---------------------------------------------------------- |
| See the profile                      | existing patient view permission                           |
| Funding tab and chip                 | existing funding view permission                           |
| Start, check in, record, sign, amend | the assessing or treating therapist (`always-enforced.ts`) |
| Co-sign                              | `assessments.cosign`                                       |
| Review a reported risk               | `records.review-risks`                                     |
| Play a recording                     | `assessments.recording.play`                               |
| Delete a recording                   | Clinical Lead, with a reason                               |

Pages stay registered in `src/lib/permissions/pages.ts`. Do not add page rules by role name.

## 8. What gets deleted when the flow is live

Do this only in the last step, after the new flow has been used end to end.

- `src/features/live/assess-workspace.tsx` and its tab components, `assessment-editor.tsx`, `/api/clinical/assessments` (confirm nothing else calls it first with a search), the clinical `Assessments` tab body in `clinical-hub.tsx` (the queue stays, it opens the flow).
- `client-detail.tsx` and `therapist-patient.tsx` page bodies once `PatientProfile` renders everything; keep exported helpers only if something else imports them.
- The `/care/records/[id]` and `/therapist/records/[id]` pages become redirects. Keep `record-clinical.tsx` as the Clinical record tab.
- Update `src/lib/knowledge/workflows.ts`, `product.ts` and `page-guides.ts` so Ask Medisense describes the new flow, and `docs/MANUAL_TEST_GUIDE.md`.

## 9. Build order

Each step ends in a working, committed product. Do not start the next step before tsc, eslint and the tests are clean.

1. **Audit and extract.** Search every importer of `AssessWorkspace`, `AssessmentEditor`, `/api/clinical/assessments`, `ClientDetail`, `TherapistPatient`, `RecordPage`. Write the list at the end of this file under "Audit results". Extract each profile tab body into `src/features/live/profile/*.tsx` with no behaviour change; both old pages render those pieces. Tests unchanged.
2. **PatientProfile.** Create `PatientProfile` and `PatientStrip`, tabs by permission (section 4.2), funding gated by `can()`. Point `/care/[clientId]` and `/therapist/patients/[id]` at it. Redirect the record routes. Verify in the browser as an office user, a therapist, and a user without funding access.
3. **AssessmentFlow shell.** Create `src/features/live/assessment/assessment-flow.tsx` with the strip, stepper, sticky footer, `?step=` and `useStepGuard`. Steps 1 to 4 initially wrap the existing Module 12 tab components so the flow already works end to end. Route both assessment pages to it.
4. **Step 1 for real.** Check-in and consent block, three consent answers, safety, **Start assessment** moving the status to In Progress. Wire the visit page and therapist app entry points. Tests for the status transition and for consent rules in `lib/live/assess.ts`.
5. **Steps 2 and 3 for real.** Rebuild as collapsing cards using the template, autosave, "Still needed" panel with jump-to-field. Remove the old tab wrappers as each is replaced.
6. **Recording.** `AssessExtDoc.recording`, `assessAudio`, the four routes, the recorder hook `use-assessment-recorder.ts`, `RecordingBar`, retry and IndexedDB queue, permissions and route-permission tests. Unit-test the chunk idempotency and the consent gate on the server.
7. **Step 4.** Notes with dictation, optional AI report wording behind `AiOnly`, sign, co-sign, release, playback with access log, and the **What next** card (plan prefill, follow-up booking).
8. **Telehealth link.** Reuse the room recording for telehealth assessments (section 6.5).
9. **Delete and document.** Section 8. Then, if time, the optional transcript.

## 10. Verify at the end of every step

- `pnpm exec tsc --noEmit`, eslint on changed files, `pnpm exec prettier --write` on changed files only, `pnpm exec vitest run src`.
- In the browser (dev server on port 3000, quick sign-in as office staff and as a therapist): open the profile, start an assessment, try Next with a required field empty (it must jump to the field), finish a step, reload and confirm the draft is kept.
- Recording: grant the microphone, record 30 seconds, stop, play it back, check the access log row. Deny the microphone and confirm the flow continues with "Not recording".

## 11. Open questions for the client (defaults in brackets)

1. How long are recordings kept? [same as the telehealth recording setting]
2. Voice only, or also allow video for home visits? [voice only]
3. Who may play recordings? [the assessing therapist and Clinical Leads]
4. Should the clinical editor's old assessments be migrated into the new flow's layout, or just stay readable? [stay readable; they share the base document]
5. Should an assessment-only visit be billed differently once the flow records its length? [out of scope here]

## 12. Out of scope

- Patient-facing access to anything from this work.
- Diagnosis, scoring algorithms, proprietary instruments.
- New mobile-only screens.
- Changing the funding, invoicing or intake rules.

## Audit results

Done in step 1 (8 Dec 2026). Facts only; later steps rely on them.

**There is really one assessment workspace, not two.**

- The Module 12 `AssessWorkspace` is the only screen that ever opens an assessment. All four
  "start assessment" buttons end at `/therapist/assessments/[id]` (or `/care/assessments/[id]`), which
  renders it.
- `AssessmentEditor` (the clinical editor) had **no importer**. It was dead UI and has been deleted.
  Its server side is still there and now unused by any screen: `GET/PUT/POST
/api/clinical/assessments/[id]`, and `saveAssessment`, `signAssessment`, `amendAssessment`,
  `releaseAssessment`, `getAssessment`, `aiAssessmentCheck` and friends in `server/clinical.ts`
  (signing and amending now live in `assessAction` in `server/assess.ts`). Delete these in step 9
  after confirming `clinical.ts` helpers used elsewhere (`templateFor`, `assessmentGaps`) are kept.
- Two server paths created the base `assessments` document: `startAssessment` (`POST
/api/clinical/assessments`) and `createAssess` (`POST /api/care/assessments`). The first made no
  Module 12 extension, no `ASM-` reference and no history entry; the extension was made lazily on
  first open by `extFor`. **All UI creators now call `POST /api/care/assessments`** (clinical-panel x2,
  therapist-patient x2, workspace-hub). `startAssessment` and its route are unused; delete in step 9.
  One difference to keep in mind: `createAssess` does not require the service status to be
  `assigned` or `completed`, only that the service is assigned to this therapist.

**Entry points that start or open an assessment today** (all must keep working; step 3 points them at
`AssessmentFlow`): `clinical-panel.tsx` (admin and therapist patient pages), `therapist-patient.tsx`
(start, continue, reassess), `workspace-hub.tsx` (therapist workspace "continue assessment"),
`therapist-app.tsx` (mobile list at ~2492, start at ~2856, screen at ~3188), `session-workspace.tsx`
(link at ~1387 and the `AssessmentChoiceCard`), `patient-actions.tsx` and `patient-brief.tsx` (links
to `/care/assessments/[id]`), `assess-queue.tsx` (rows), `clinical-hub.tsx` (queue tab).

**A third surface: the therapist mobile app.** `app-assessment.tsx` (`AssessmentAppScreen`, views
visits, report, sign) is rendered by `therapist-app.tsx` and calls the same `/api/care/assessments/[id]`
actions. The responsive `AssessmentFlow` replaces it in step 3; do not keep a mobile-only copy.

**Patient pages and who links to them.**

| Page                                            | Component                                                                                                           | Linked from (files)                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `/care/[clientId]`                              | `ClientDetail` (tabs: services, profile, contacts, consent, visits, assessments, plans, clinical, details, history) | care board, patient lists, notifications and many more                          |
| `/therapist/patients/[id]`                      | `TherapistPatient` (tabs: overview, visits, assessments, plans, progress, clinical, details)                        | 20 files (schedule, messages, plan editor, assessment workspace, patient lists) |
| `/care/records/[id]`, `/therapist/records/[id]` | `RecordPage` (11 tabs)                                                                                              | 13 and 5 files                                                                  |
| embedded app view                               | `PatientBrief`, rendered by `ClientDetail` when inside the phone frame                                              | n/a                                                                             |

`ClientDetail` already reuses `ProfileTab`, `ContactsTab`, `ConsentTab` (from `participant-profile.tsx`),
`PatientHistory`, `ClinicalPanel`, `PlansTab`/`PatientQuickActions`/`usePatientWork`
(`patient-actions.tsx`), `VisitList`, `AssessmentsTab`. `TherapistPatient` reuses `ClinicalPanel`,
`PlansTab` and its own visits and overview code. So the shared-tab extraction in step 2 is mostly
re-composition, not rewriting.

**Recording today.** Only telehealth records: `models.ts` `recording` (status, segments, `media.audio`
and `media.video`, retention, deletion, access log) and `server/telehealth.ts`. No in-person audio
exists. `evidenceTypes` already lists "Audio with consent" as a manual evidence type.

**Check-in today.** `POST /api/visits/[id]/checkin` (`checkIn` in `server/clinical.ts`) stores
`{ at, attendees, safe, notes, byName }` on the visit. The therapist app asks it after a brief;
`session-workspace.tsx` has a "Check-in and safety" tab. Step 4 reuses it.
