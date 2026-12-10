# Unified OT assessment, plan and sessions: implementation plan

Reference: the approved artifact "OT assessment to progress" (https://claude.ai/artifact/Ua6pE1AJV8donDTcdShd5s) and Arslan's review of it (9 Dec 2026). This plan brings that flow into the platform's unified assessment workspace.

**The flow in one sentence.** The therapist assesses the patient, signs an editable report, writes a treatment plan with the number of sessions they choose, and then runs and records those sessions from the same window. Progress and the review are built from the sessions.

**Recording rule (changed from the artifact).** Assessments are not recorded. Sessions are. The artifact's recording control moves from the assessment header to each session.

---

## 1. What the platform has today

| Area                      | Where                                                                                                                                                                       | What it does now                                                                                                                                                                                                           | Fit with the artifact                                                                                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assessment workspace      | `src/features/live/assess-workspace.tsx` (route `/therapist/assessments/[id]`)                                                                                              | PageHeader, profile card with lifecycle stepper, ten tabs (Overview, Plan & template, Workspace, Measures & scores, Evidence, Visits, Review & missing, Report, Approval & sharing, History), plus a guided four-step mode | Right shell. The tab set and the question model are different.                                                                                                                                    |
| Assessment model          | `src/lib/live/assess.ts`, `src/server/assess.ts` (AssessDto, `assessActionSchema`)                                                                                          | Template domains (`ot-fca`), observations, measurements, standardised scores, evidence, visits, AI report draft, outcome, sign, co-sign, release, amendments                                                               | Close for observations, scores, sign and amend. Missing: scenarios, a question bank with follow-ups, rule flags and recommendations, COPM rows, per-section report editing, remarks and comments. |
| Report PDF                | `src/app/api/care/assessments/[id]/pdf/route.ts`, `src/lib/pdf/documents/assessment.tsx` (`@react-pdf/renderer`)                                                            | Server-rendered PDF                                                                                                                                                                                                        | Better than the artifact, which produces an image PDF. Keep it and restyle it to the artifact's document.                                                                                         |
| Treatment plan            | `src/lib/live/tplan.ts`, `src/server/tplan.ts`, `plan-workspace.tsx` (route `/therapist/plans/[id]`)                                                                        | States Draft to Completed, goals (baseline, target, unit, instrument, measurement points), interventions (dose, home program), sign, review, revise, share, versions                                                       | Strong match. Missing: GAS levels per goal, a manual number of sessions, and links to the booked sessions. Lives on a separate screen.                                                            |
| Sessions                  | `src/lib/live/sessions.ts`, `src/server/sessions.ts`, `session-workspace.tsx` (route `/therapist/sessions/[id]`). A session is an `AppointmentDoc` with a `session` record. | Check-in, attendees, safety, interventions linked to goals, SOAP note, sign, closure, telehealth card                                                                                                                      | Good. Opened one at a time from the schedule, not from the plan.                                                                                                                                  |
| Booking a run of sessions | `bookSeries()` in `src/server/visits.ts`, `seriesPlan` in `src/lib/live/catalogue.ts`                                                                                       | Fixed runs: Weekly 8, Fortnightly 6, Monthly 4                                                                                                                                                                             | Needs a variable count, start date and interval taken from the plan.                                                                                                                              |
| Recording                 | `src/lib/live/telehealth.ts`, `telehealth-room.tsx`, recordings page                                                                                                        | Telehealth only: consent per attendee, Recording, Paused and Available states, retention, access log                                                                                                                       | No in-person session recording exists.                                                                                                                                                            |
| Progress and review       | `src/server/progress.ts`, `episode-workspace.tsx`                                                                                                                           | Outcomes, reassessment, progress reports, discharge                                                                                                                                                                        | Reuse it for the COPM re-score, the progress report and discharge.                                                                                                                                |

Two facts to keep in mind:

- **The scenario flow is not in the code.** The Check-in, Scenario, Assess, Findings, Sign workflow from `Medisense · Occupational therapy assessment.html` exists only as a design file. The platform assesses through template domains.
- **Assessments have two status layers.** `db.assessments` holds the legacy status ("Signed"), and the extension holds AssessStatus ("Finalised"). `createPlan13` looks for legacy "Signed". The new flow has to set both, or this mapping has to be fixed first.

## 2. Target experience

There is one route for the whole episode: `/therapist/assessments/[id]`. The layout matches the artifact:

1. **Page header.** Back link, title, `font-mono` reference, one primary status tag. No recording control here.
2. **Patient profile card.** Left four columns: patient, NDIS number, age, suburb, discipline and therapist. Right eight columns: the lifecycle stepper (Check-in, Assessing, Report signed, Plan signed, In treatment, Reviewed) and its tags (consent, escalation, precautions, report, plan, sessions done out of planned).
3. **Sticky underline tabs with count pills.** Check-in, Scenario, Assess, Findings, Report, Treatment plan, **Sessions**, Progress, Remarks and comments. The selected tab lives in the URL (`useTab`).
4. **Each tab has a main column and a sticky right rail.** The rail holds "Before signing", labelled Rule, with required items as links and optional items folded away, then the sign button, then Back and Next. On Assess it also lists the sections and their progress.

The old ten tabs stay reachable through the existing "All tabs" switch, so Evidence, Measures, Release and History aren't lost.

### The Sessions tab (new, same window)

- It appears once the plan is signed. Its rows come from the plan: the number of sessions, how often, the start date and the length.
- **Book sessions** creates the appointments through a generalised `bookSeries`, then lists them with date, attendance, the goals rated and the note state. Times that clash are shown as "needs a time", never dropped silently.
- **Start session** opens a session sheet inside the workspace: a side sheet on desktop, full screen on a tablet. It reuses the session actions in this order:
  1. Check-in: identity, attendees and their recording consent, safety (`check-in`, `attendee`, `safety`).
  2. **Recording**: Start, Pause, Resume and Stop with a timer. Consent is needed from everyone present, and the visible badge shows while recording.
  3. Goal ratings: GAS -2 to +2 for each plan goal worked on, saved as an `intervention` with `goalIds` and a `result`.
  4. SOAP note, with an AI draft from the recording's transcript only when the AI switch is on and transcription consent was given (`ai-note`, `note`).
  5. End, sign and closure (`end`, `closure`). "Did not attend" and Cancel use the existing actions.
- Each rating flows into the plan as a measurement point (plan action `measure`, source "Signed session note") once the session note is signed. That way the plan, the Progress charts and the progress report always agree.

## 3. Mapping the artifact to the platform

| Artifact                                                                                | Platform                                                                                                              | Change needed                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Check-in: present, visit type, doorstep checks, identity, consent, history, precautions | Assessment `respondent`, `configure` (mode), consent and risk fields, `essentialDomains` identity, consent and safety | Add `historyVerified` and doorstep checks to the extension. Precautions come from the patient.                                                                                                                      |
| Scenarios (falls, home safety and others)                                               | None                                                                                                                  | `scenarios: string[]` on the extension                                                                                                                                                                              |
| Question bank with follow-ups and scenario or activity filters                          | Template domains                                                                                                      | New `src/lib/live/ot-questions.ts`: the bank, `visible()`, `walk()` and `ruleResults()` as pure functions with unit tests. Answers are stored as `answers: Record<string, string \| string[] \| number>`.           |
| COPM rows (importance, performance, satisfaction)                                       | Instrument `copm` exists as a score only                                                                              | Store COPM per activity in `answers` (or `copm: {activity, i, p, s}[]`). The plan reads it.                                                                                                                         |
| Rule flags and recommendations, each agreed explicitly                                  | Nothing equivalent                                                                                                    | `ruleResults()` computes them, labelled Rule. Agreed ones go in `recsAgreed: string[]`. Escalation flags block signing until the Clinical Lead is told, which matches the Clinical Lead-only triage rule.           |
| Observed activities                                                                     | `observations` (ObservationDto)                                                                                       | Map activity to item, help to performance, source to source, where to context. No new model.                                                                                                                        |
| Standard tools (TUG, Barthel)                                                           | `scores` (ScoreDto) plus `instruments`                                                                                | Add TUG and Barthel to `instruments` if missing. Bands are clinician-entered, as the module says no proprietary cut-offs are held.                                                                                  |
| Interpretation (required), strengths, limits, next step                                 | `outcome`, `outcomeNote`, the report summary                                                                          | Add `interpretation`, `strengths`, `limits`, and `nextStep` with owner and due date                                                                                                                                 |
| Editable report: per section heading, text, include toggle, reset, custom sections      | `report.sections[]` and `review-report` (whole text)                                                                  | New actions `report-section {key, heading, body, included}`, `report-section-reset {key}`, `report-extra {id?, heading, body}`. The generated text is computed on the server, and an edit is stored as an override. |
| Professional A4 report and PDF                                                          | `AssessmentDocument`                                                                                                  | Rebuild to the artifact's layout: letterhead, Confidential, details table, numbered sections, COPM table, answers table, signature, footer. **No funding row.**                                                     |
| Amendments after signing                                                                | `amend`                                                                                                               | Nothing to add                                                                                                                                                                                                      |
| Remarks and comments tab                                                                | None                                                                                                                  | `remarks: string`, `comments: {id, text, by, at, inReport}[]`, and actions `remarks`, `comment`, `comment-include`, `comment-delete`. Comments that are in the report print under Final remarks.                    |
| Treatment plan goals (from COPM or written by hand), every field editable               | `GoalDto` and the `goal` action                                                                                       | Add `gas: {"-2"…"+2": string}` and `timeframe` to the goal. Import from COPM fills title, baseline, target and unit "/10", with instrument COPM. Reorder needs a `goal-order` action.                               |
| Manual number of sessions, length, how often, start, setting, delivered by              | Plan `frequency`, `duration`, `startDate` and `setting` (free text)                                                   | Add `sessionsPlanned: number`, `sessionMinutes`, `intervalDays` and `deliveredBy[]`. Nothing has a default value.                                                                                                   |
| Actions with owners, home program, plan notes                                           | `interventions` (with `home`), `rationale`                                                                            | Actions become interventions with an owner field, or a light `actions[]` list. The home program uses `intervention.home`.                                                                                           |
| Plan document and PDF                                                                   | None                                                                                                                  | New `src/lib/pdf/documents/plan.tsx` and `GET /api/care/plans/[id]/pdf`                                                                                                                                             |
| Funding card                                                                            | Removed in the artifact                                                                                               | Show no funding anywhere in this flow                                                                                                                                                                               |
| Session log and GAS charts                                                              | Sessions and plan `points`                                                                                            | Charts read the plan's measurement points (`TrendChart`, series tokens)                                                                                                                                             |
| COPM re-score, progress report, outcome (Continue, Revise, Discharge)                   | `progress.ts` episode reassessment, reports and discharge                                                             | Embed these in the Progress tab. Discharge needs a re-score for every goal and a signature (the existing rule).                                                                                                     |

## 4. Work packages

Sizes: S is about a day, M two to three days, L about a week.

**WP0. Groundwork (S)**

- Fix the assessment status mapping so that signing sets both layers, and `createPlan13` finds a finalised assessment.
- Write a fixture: Emily Carter's sample, matching the artifact's sample data, in `src/data`.

**WP1. Unified layout shell (M)**

- New tab set and a right rail in `assess-workspace.tsx`, split into `src/features/live/unified/*`: `profile-card.tsx`, `rail.tsx`, and one file per tab.
- Keep "All tabs" for the existing ten.
- Stepper states run through to Reviewed.
- Files: `assess-workspace.tsx`, `src/components/ui/tabs`.

**WP2. Scenario question bank and rules (M)**

- `src/lib/live/ot-questions.ts` holds the bank, visibility, `walk`, and the flags and recommendations, with Vitest tests.
- New actions: `scenarios`, `answer`, `rec-agree`, `history`, `doorstep`.
- Check-in, Scenario and Assess tabs.
- Nothing is selected by default.

**WP3. Findings, report editing and PDF (L)**

- Findings tab: observations, tools, COPM table, interpretation (required), strengths, limits, next step.
- Report tab: edit mode, section overrides and custom sections.
- Rebuild `AssessmentDocument` and keep the existing PDF route.
- Blockers computed on the server: identity, consent, interpretation, the escalation acknowledgement, the confirmation tick.

**WP4. Remarks and comments (S)**

- Tab, actions and audit entries.
- Final remarks and included comments go into the report.

**WP5. Treatment plan inside the workspace (L)**

- A Treatment plan tab that creates or opens the linked plan (`createPlan13` with the assessment as its source) and edits it through the existing `/api/care/plans/[id]` actions.
- New goal fields `gas` and `timeframe`, plan fields `sessionsPlanned`, `sessionMinutes`, `intervalDays`, `deliveredBy`, and the `goal-order` action.
- Plan PDF document and route.
- Sign needs at least one goal, the patient's agreement (`informed: "Agreed"`) and the confirmation tick.

**WP6. Sessions in the same window (L)**

- `bookSeries` takes `{visits, everyDays, start, minutes}` from the plan, and a `book-plan-sessions` action reports what it booked and skipped.
- Sessions tab: the list plus the session sheet, reusing `sessionAction`.
- Goal ratings are written as intervention results with `goalIds`. Signing the note pushes them to plan measurement points.

**WP7. Session recording, in person and telehealth (M to L; see the open question)**

- In person: a `MediaRecorder` audio capture in the session sheet, with consent from every attendee (`AttendeeRec.recordingConsent`).
- States: Off, Consent Pending, Recording, Paused, Processing, Available.
- A new attendee without consent pauses the recording (as telehealth does now).
- Stored with retention and an access log as a `RecordingDto` linked by `visitId`. Download stays off.
- Telehealth keeps using the video room.
- **The assessment loses its recording control.**

**WP8. Progress and review (M)**

- Progress tab: a GAS chart per goal from the plan's points, the session log, the COPM re-score (episode reassessment), the automation summary, labelled Rule, your comments, and the outcome.
- Discharge uses the episode discharge rules.
- The progress report uses the existing report flow and PDF.

**WP9. Guardrails, permissions and polish (M)**

- AI only where it already exists: the report draft and the session note draft. Both respect the organisation AI switch (`engine.ts`, `AiOnly`, `useAiText`) and carry "AI draft, needs your approval".
- Every action writes an audit entry.
- Wording: "patient", "Did not attend", "Watch".
- Skeleton, empty and error states for each tab.
- Ask Medisense knowledge tools gain the plan's session count and the progress outcome.

## 5. Order

1. WP0 and WP1 first, since everything sits in that shell.
2. WP2, WP3 and WP4 together: they make the assessment half complete.
3. WP5, then WP6, because sessions are booked from a signed plan.
4. WP7 in parallel with WP6 once the session sheet exists.
5. WP8, then WP9.

## 6. Acceptance tests

1. A new assessment opens blank: no chip, tick or number is preselected.
2. Choosing the falls scenario and the Showering activity shows only the core, falls and showering questions.
3. The report can't be signed without identity, consent, an interpretation and the confirmation tick. Optional items are listed but don't block.
4. Editing a report section by hand, adding a custom section and leaving one out all show up in the on-screen document and in the PDF. After signing, the only change allowed is an amendment.
5. A comment ticked "In report" prints under Final remarks. Funding appears nowhere.
6. On the plan, the therapist types 5 sessions, weekly, from a start date. The timeline shows 5 sessions and a review date. Goals come from the COPM or are written by hand, and every field, including the GAS levels, can be edited.
7. "Book sessions" creates 5 appointments and shows any that couldn't be placed.
8. "Start session" in the Sessions tab records only after everyone present consents. Adding an attendee without consent pauses the recording. The assessment has no recording control.
9. A signed session note with goal ratings updates the plan's points, the Progress chart and the sessions count in the profile card.
10. Discharge is blocked until every goal is re-scored and the progress report is signed.
11. With the AI switch off, no AI label or AI action shows, and the manual path still works.

## 7. Open questions for the product owner

1. **In-person audio storage.** Where do recordings live (MongoDB GridFS, Vercel Blob or your own storage), how long are they kept (the code has a proposed 90 days), and who may play them back?
2. **Transcription.** Is an AI transcript and note draft from a session recording wanted now, or only the recording?
3. **Booking.** Should "Book sessions" book directly, or send the run to Scheduling for confirmation? Intake currently owns most booking.
4. **The question bank.** Does it replace the `ot-fca` template for OT, or become a second OT template ("Home and daily living")?
5. **Co-sign.** Does the report or plan need a Clinical Lead co-signature for some therapists? The existing `coSign` supports it.
