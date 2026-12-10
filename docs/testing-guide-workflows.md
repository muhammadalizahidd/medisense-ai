# Testing guide: appointment and OT workflows

Covers the acceptance scenarios in `Medisense-Patient-Appointment-Workflow.docx` (section 5) and `Medisense-Occupational-Therapy-Workflow.docx` (section 8).

Routes below come from reading `src/app`; a few screens may be labelled slightly differently. Where a step says "check", the spec expects it. If it is missing, that is a gap to log, not necessarily a test mistake.

## 0. Setup (once)

1. In the project folder run `pnpm install` then `pnpm dev`. Open http://localhost:3000.
2. `.env.local` needs `CONNECTION_STRING` and `MONGODB_DB` (the live screens use MongoDB; the database seeds itself on first connection). Add one AI key (for example `GROQ_API_KEY`) if you want AI drafts. Without a key the AI parts use prepared text.
3. Use two different browsers (or one normal and one private window) so two people can be signed in at once. Name them **Window A (reception)** and **Window B (therapist)**.
4. Sign in at `/login` using the one-click demo accounts:
   - **Reception:** Jo Marsh (intake, scheduling, finance) or Sam Rivera (intake and scheduling, no finance).
   - **Clinical lead:** Neil Hensley (super admin).
   - **Therapist:** Sarah Thompson (OT, leads the demo story) or Emma Clarke (OT, Brisbane North).
   - **Patient:** Harper Nguyen (has the seeded portal record).
5. Use fictional names only. Suggested new patients: **Sam Test** (phone 0400 000 001), **Priya Test**, **Alex Test**.

Screens you will use:

| Who       | Screen                       | Address                                                                                                           |
| --------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Reception | Add patient or book visit    | `+ New` menu in the top bar                                                                                       |
| Reception | Schedule                     | `/care/schedule`                                                                                                  |
| Reception | Patient record               | `/care/<patient id>`                                                                                              |
| Reception | Referrals                    | `/care/referrals`, new referral from Add referral on Patients (`/care?add=referral`; `/care/new` redirects there) |
| Reception | Documentation queue          | `/care/documentation`                                                                                             |
| Reception | Reports                      | `/care/reports`                                                                                                   |
| Therapist | Schedule / Today             | `/therapist/schedule`, `/therapist/today`                                                                         |
| Therapist | Visit and note               | `/therapist/sessions` then open a visit                                                                           |
| Therapist | Documentation queue          | `/therapist/documentation`                                                                                        |
| Therapist | Plans, assessments, progress | `/therapist/plans`, `/therapist/assessments`, `/therapist/progress`                                               |

---

## Part A: Appointment workflow (Patient Appointment document)

### A1. New direct booking

Window A (Jo Marsh):

1. Click **+ New**, then **Book visit**. Choose the **New to Medisense** tab.
2. Enter name "Sam Test", phone "0400 000 001". Pick a discipline (OT), pick a clinician (Sarah Thompson), pick a free time, choose Home visit, add a reason ("Dressing has become difficult").
3. Click **Book visit**.
4. **Check the success card (new design):** name, MRN, time, clinician, visit type, "Details to complete" tag, and two buttons.
5. Click **View on schedule**. **Check:** the modal closes and the schedule opens on the visit's day. Repeat the booking and click **Patient profile**. **Check:** the modal closes and the patient record opens.
6. Search the patient list for "Sam Test". **Check:** exactly one patient record, with one booking.

Window B (Sarah): 7. Open `/therapist/schedule`. **Check:** the booking appears with the reason. Open it and read the reason and intake status. 8. Open the visit note, write the note (or use the AI SOAP draft), sign it, choose **No follow-up planned**. 9. Open the patient's record. **Check:** the visit and signed note are in the history.

### A2. Existing patient match

1. Window A: **+ New**, **Book visit**, **Existing patient** tab. Search by name or MRN (for example "Harper"). **Check:** matches show name, MRN and suburb.
2. Pick the patient, their clinician, a time, then book.
3. **Check:** no new patient record was created (patient count unchanged) and the visit appears on the patient's record.

### A3. Walk-in and double booking

1. Book a same-day free slot. **Check:** confirmation shows a reference (for example APT-…).
2. Two-window race: in Window A and Window B (both signed in as admins, Jo and Sam) open the same clinician's free times, choose the same slot, click **Book visit** in both at about the same time.
3. **Check:** only one booking succeeds. The other shows "That didn't book. Try another time." and refreshes the free times.
4. Retry check (spec: a retry returns the original reference). Go offline in browser dev tools just after clicking Book, then reconnect and retry. **Check:** no duplicate booking. If you get two, log it.

### A4. Referral

1. Window A: `/care?add=referral` (Add referral opens the intake form). Fill the form, leave a required document out.
2. **Check:** the completeness check lists the missing item and who owns it.
3. Open `/care/referrals`, open the referral, supply the item, complete the review, then book the visit.
4. **Check:** the referral link shows on the schedule entry and in the patient history.

### A5. Assessment needed

1. Window B: finish a first visit note, choose **Assessment needed** at sign-off and create the linked appointment or task.
2. **Check:** both appointments are linked, and the first visit is counted by what was delivered.

### A6. Assessment only

1. Book an assessment visit, complete the assessment (`/therapist/assessments`), link the report.
2. **Check:** the case closes when the report is done, and reports count it as an assessment.

### A7. Ongoing therapy

1. Link two visits to one plan (`/therapist/plans`), record a progress measure, revise a goal at review, then discharge.
2. **Check:** the previous goal version and its results are still visible after discharge.

### A8. Cancel, no-show, reschedule

1. On the schedule, open three future visits. Cancel one, mark another as Did not attend, reschedule the third.
2. **Check:** each shows the right status, the replacement links to the original, and `/care/reports` counts them separately.

### A9. Documentation and permissions

1. Window B: complete a visit and leave the note as Draft. **Check:** it appears in `/therapist/documentation`.
2. Sign it. **Check:** the queue updates and the signature shows the author and time.
3. Sign in as Sam Rivera (reception). **Check:** the booking status is visible, but clinical note content is not.
4. Amend a signed note. **Check:** the original is kept and the amendment recorded.

---

## Part B: Occupational therapy workflow (OT document)

Use Sarah Thompson (Window B) for clinical steps and Jo Marsh (Window A) for booking.

### B1. One-off direct booking (example A, "Sam")

1. Book as in A1. Sarah opens the visit.
2. **Check the visit header:** patient, clinician, purpose, setting, reason, consent status, precautions, linked referral.
3. Confirm consent, add brief findings, set recording **off** (decline), write and sign the note, choose **No follow-up planned**.
4. **Check:** booking and signed note appear together in history. Issue the visit PDF if offered.

### B2. Formal assessment across visits (example B, "Priya")

1. Create a referral with documents, link it, book a home assessment.
2. Sarah opens the formal assessment (`/therapist/assessments`).
3. Fill: purpose, consent, attendees and source. Mark one activity **Unable to assess** with a reason. Record patient-reported and observed items separately.
4. Book a continuation. **Check:** both encounters link to the same assessment.
5. Sign the assessment and report. **Check:** the issued PDF matches the approved version and shows in the timeline.

### B3. First visit needs further assessment (example C)

Close with **Assessment needed**. **Check:** a linked appointment or task is created and the first visit keeps its real classification.

### B4. Follow-up measurement (example D, "Alex")

1. First visit: record baseline (4 verbal prompts), goal "no more than 1 prompt", review in 4 visits.
2. Second visit: open the last note and goal. Record "2 verbal prompts" once using **Record measure**.
3. **Check:** that single entry appears under the same goal, in the session note and in visit history, with its conditions.
4. Add a reported result from a different kitchen. **Check:** it is labelled as reported, shows its different setting, and is not counted as confirming the target.
5. Enter a result that is not comparable. **Check:** it is labelled incomparable and no improvement figure is shown.

### B5. Plan revision and discharge

1. Change a goal through an explicit action. **Check:** the earlier version and measures remain.
2. Review: decide continue, revise, achieved or close for each goal.
3. Discharge: closure reason, goal outcomes, handover, follow-up owner. Sign. **Check:** the signed closure summary exists and the record stays available.

### B6. Recording refused or interrupted

1. Recording must start **off**. Start a consented test recording. **Check:** the active indicator with pause and stop.
2. Decline recording on another visit. **Check:** manual notes and dictation still work.
3. Check consent state, transcript status, and that reception cannot open the transcript.

### B7. AI and release

1. Generate an AI SOAP draft from rough notes. **Check:** it is labelled "AI draft, needs your approval". Correct an inaccurate line, then sign and export.
2. Run Patient AI Review from Ask Medisense. **Check:** suggestions never change the plan until Sarah confirms a versioned update.
3. Turn the organisation AI switch off (Neil Hensley, `/care/ai-oversight`). **Check:** AI-only controls disappear and a manual path remains.

---

## Cross-checks after every scenario

- The patient timeline lists referral, visit, assessment, signed note, plan, review, report, discharge, each opening its source.
- `/care/reports` totals match what you booked, cancelled and missed.
- The audit trail shows who did each step.
- No console errors (F12, Console) and no layout shifts when new items arrive.

## Log failures

For each failure note: scenario number, signed-in person, what you clicked, what you expected from the document, what happened, and a screenshot.
