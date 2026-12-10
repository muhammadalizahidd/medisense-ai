# Recording only in sessions, and sessions created at the end of assessment

Status: plan, not built. Written 10 Dec 2026 against `backup/env/staging` at a351ebc.

## 1. What you asked for

1. **No recording in assessments.** Voice recording happens only in treatment sessions.
2. **Sessions are created when the assessment ends.** When the assigned therapist signs an
   assessment that recommends treatment, they set the sessions (how many, how often, how long,
   from when) and those visits are booked with that therapist.
3. **The patient is followed up through those sessions.** Each session is tracked, missed ones
   are picked up, and the course ends in a review.

## 2. What is in place today

| Piece                                    | Today                                                                                                                                                                                                                                                                        | Gap                                                                                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Assessment recording                     | The four-step flow (`features/live/assessment/`) asks for recording consent at check-in, shows `RecordingBar` and records through `use-assessment-recorder.ts`, `server/assess-recording.ts` and `/api/care/assessments/[id]/recording`. The OT workspace never records. | Has to go (section 3).                                                                                                                 |
| Session recording                        | **Two systems.** Staging's (`session-recorder.tsx`, `server/session-recording.ts`: consent at check-in, playback in Progress, Clinical Lead delete) for every session; the OT one (`ot-session-recording.ts`, `/ot-recording`) in the OT Sessions tab.                    | Keep one (decision D2).                                                                                                                |
| Plan after assessment                    | Signing with "Treatment recommendation" creates a **draft** plan (`startPlan` in `server/clinical.ts`, called from `server/assess.ts`).                                                                                                                                     | Works.                                                                                                                                 |
| Sessions from the plan                   | Only in the OT workspace's Treatment plan tab: "Book the sessions" (`book-sessions` in `server/tplan.ts` → `bookPlanSessions` in `server/plan-sessions.ts`). It needs the plan **signed** first and the number of sessions and interval set on the plan.                  | Not at assessment end; not for non-OT assessments; nothing happens unless the therapist goes back and books.                          |
| Follow-up                                | OT Sessions and Progress tabs: sessions list, goal ratings, review at the end. Staging's progress dashboard (`/care/progress`).                                                                                                                                          | No rule catches a course with sessions left unbooked, or a missed session that wasn't rebooked.                                       |

So the pieces exist, but the session step is late (after a separate plan signature), manual, and
OT-only.

Your screenshot (ASM-00494 on `localhost:3000`) shows an OT assessment in the four-step flow
rather than the OT workspace. On current staging a new OT assessment opens the OT workspace, so
that server is probably running an older branch, or the assessment was set up before the OT
template applied. Restart from the latest `env/staging` to check.

## 3. Remove recording from assessments

- **Check-in step** (`check-in-step.tsx`): drop the recording consent row and the "Voice recording
  agreed / Not recording" tag. Two consents stay: assessment and sharing.
- **Flow** (`assessment-flow.tsx`): remove `RecordingBar`, `RecordingPanel` and
  `useAssessmentRecorder`, and the "end recording?" prompt on leaving.
- **Server**: `assess.ts` refuses recording actions; remove `/api/care/assessments/[id]/recording`
  and `server/assess-recording.ts` (and its test). `AssessRecording`, `recordedSeconds` and
  `recordingDto` move to a neutral `server/recording.ts`, because session recording uses them.
- **Telehealth assessments**: the video room doesn't record an assessment either. Recording
  controls in the room show only for treatment sessions.
- **Old assessment recordings** (decision D1).
- **Reports and data**: `reports.ts` and `workspace.ts` stop counting assessment recordings;
  `progress.ts` keeps session recordings only.
- **Wording**: guides, page help and Ask Medisense product topics say "Sessions can be recorded
  with consent. Assessments are not recorded."

## 4. Sessions created at the end of assessment

### 4.1 Where

In the last step of both assessment screens (OT workspace: Report; four-step flow: "Notes, report
and sign"), when the outcome is **Treatment recommendation**, a **Sessions** card appears before
Sign:

- Number of sessions (default from the recommendation, e.g. 6)
- How often: Weekly / Fortnightly / Monthly
- Length: 45 / 60 / 90 minutes
- Where: home visit, clinic (if a clinic site is set) or telehealth, defaulting to the
  assessment's visit type
- First session: date and time, with the therapist's free times offered (the same picker as
  the intake form)
- A preview list of every date, showing any that clash and the nearest free time the rule
  picked instead (labelled **Rule**)

### 4.2 What signing does

One server action, in one transaction:

1. Signs the assessment (as today).
2. Creates the treatment plan with the session schedule on it (decision D3: draft or active).
3. Books every session with **the therapist assigned to the patient's service**. That is the
   assessing therapist by default. If the office has assigned someone else, they are named and
   the sessions go to them.
4. Writes one audit entry: "Signed assessment; plan TP-…; booked 6 sessions, 1 needs a time".
5. Sends the patient one message listing the dates (through the existing reminder template),
   and the usual reminder before each visit.

Nothing is booked unless the therapist presses Sign with the Sessions card filled in. The UI says
"Booking these sessions is part of signing", so it never looks automatic.

### 4.3 Rules

- Other outcomes (assessment only, further assessment, refer onward) show no Sessions card.
- Sessions that can't be placed are listed "Needs a time"; a task goes to the therapist.
- Unverified clinicians, leave and existing bookings are respected (same as `bookPlanSessions`).
- Funding: a session beyond what the plan's funding covers is flagged, not refused.
- The existing "Book the sessions" button on the plan stays for adding or rebooking later.

## 5. Following the patient through the sessions

- **Therapist**: sessions show on Today and Schedule, each linked to the plan, numbered
  "Session 2 of 6".
- **Patient record and patient app**: the plan's course shows every date and what's done.
- **Each session**: check-in (with the recording consent; recording only here), SOAP note, goal
  ratings, sign. The next session's prep shows the previous note.
- **Rules (labelled Automation, never AI)**:
  - A course with unbooked sessions after 2 days → task to the therapist.
  - A did-not-attend or cancelled session → task to rebook, offering the next free time.
  - Last session signed → plan goes to **Review**; the Progress tab asks for re-scoring and the
    next step (continue, new plan, discharge).
- **Office**: the Work and approvals inbox shows "courses needing attention" (unbooked, missed,
  overdue review).

## 6. Work packages

| WP  | What                                                                                 | Files (main)                                                                                            |
| --- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 1   | Move shared recording types; remove assessment recording (server, routes, UI, text)  | `server/assess.ts`, `assess-recording.ts`, `recording.ts` (new), `assessment/*`, `check-in-step.tsx`     |
| 2   | One session recorder (per D2) for every session, OT included                         | `session-recorder.tsx`, `unified/sessions-tab.tsx`, `session-recording.ts`, `ot-session-recording.ts`  |
| 3   | Session schedule on the sign step + preview of dates                                  | `unified/report-tabs.tsx`, `assessment/assessment-flow.tsx`, new `sessions-card.tsx`                    |
| 4   | Sign = assessment + plan + sessions in one action                                     | `server/assess.ts`, `server/clinical.ts` (`startPlan`), `server/plan-sessions.ts`, `server/tplan.ts`    |
| 5   | Follow-up rules and inbox entries                                                     | `server/operations-engine.ts`, `operations-hub.ts`, `ops-inbox.tsx`                                     |
| 6   | Patient message, patient app course view, Today "Session n of m"                       | messaging templates, patient app, therapist home                                                        |
| 7   | Tests, guides, Ask Medisense tool ("which patients have sessions left to book?")      | `*.test.ts`, `docs/`, `server/assistant-live.ts`                                                        |

Order: WP1 and WP2 first (they touch different files and can run in parallel), then WP3 and
WP4, then WP5 to WP7.

## 7. Decisions for you

- **D1. Old assessment recordings.** (a) Keep them playable, read-only, in the assessment
  history (recommended: nothing recorded is lost); (b) delete them.
- **D2. Which session recorder stays.** (a) Staging's: consent at check-in, playback in
  Progress, Clinical Lead delete, already used by every session; the OT Sessions tab switches to
  it (recommended: one system, and it has more of the controls). (b) The OT one, and staging's
  sessions switch to it.
- **D3. The plan at signing.** (a) The plan is created **active** with the sessions, because
  signing the assessment with a session schedule is the therapist's decision (recommended:
  fewer steps; goals can still be edited, as amendments); (b) the plan stays a **draft** and
  session 1 can't start until the plan is signed.
- **D4. Patient message.** (a) Send the dates when the sessions are booked (recommended);
  (b) the office sends it after a check.
