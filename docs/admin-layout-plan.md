# Admin panel: new layout, one intake page, live data

Status: **approved and built** (30 Dec 2026). Sample records are still in the database until the owner approves the list.
Preview: `design-reference/admin-layout/index.html` (clickable; sample people).

## What was asked for

Clean up the admin menu but keep the left sidebar and the current look. Place things better without removing functions. Redesign the admin screens that still have the older look. One full page for patient intake (add, check, approve). Everything live from the database and passed on to the patient and therapist website and phone app. Test every part at the end.

## Menu: 34 links become 11

| New item          | Address              | Holds (tabs)                                                                                                   |
| ----------------- | -------------------- | -------------------------------------------------------------------------------------------------------------- |
| Dashboard         | `/admin/home`        | Today, Trends                                                                                                  |
| Work & approvals  | `/care/operations`   | Needs you, Change requests, Cancelled, Close off, Patient requests, Tasks (`/care/coordination`), Failed texts |
| Messages          | `/care/messages`     |                                                                                                                |
| Intake            | `/care/intake` (new) | To check, Waiting, Needs a therapist, Waitlist, Decided                                                        |
| Patients          | `/care`              | All, Family and access, Discharged                                                                             |
| Clinical          | `/care/oversight`    | Oversight, Records (assessments, plans, progress), Sessions and notes, Recordings, Audit log                   |
| Calendar          | `/care/schedule`     | Calendar, Rooms and leave, Reminders, Clashes                                                                  |
| Therapists        | `/care/therapists`   | Team, Leave and hours, Checks, Timesheets, Pay rates                                                           |
| Funding & billing | `/care/funding`      | Overview, Plans and agreements, To bill, Invoices and claims, Payments, Prices and rules                       |
| Reports           | `/care/reports`      | Overview, Library, Build and schedule, Audits (live check, system stats, compare dates, daily audit)           |
| Settings          | `/care/users`        | Users and roles, Policies, AI (oversight, work agent), Message templates, Intake rules                         |

- A tab shows only if the person's page permission allows it. An item shows if any of its tabs does. Old addresses redirect to the matching tab and keep their query.
- `src/lib/navigation.ts` stays the only menu list. The top bar and phone bar use it too.

## One intake page

List on the left, one form in the middle, checks and history on the right, decision buttons at the foot.

| Way in                                              | Form opens                            | Approval               |
| --------------------------------------------------- | ------------------------------------- | ---------------------- |
| Referral (website, email, fax, phone, My Aged Care) | Filled in                             | Admin                  |
| Signed up and asked for therapy                     | Filled in                             | Admin                  |
| Family member added from an account                 | Filled in, linked to the main patient | Admin                  |
| Added by an admin                                   | Blank                                 | Saving is the approval |

- Everything still goes through `src/server/acceptance.ts`. No second way to become a patient.
- Kept: Clinical Lead check first when a risk is reported, a reason to decline, a decision for each service, waitlist with a review date, the duplicate check on the server, the temporary password shown once, referrers seeing nothing afterwards.
- Choosing a therapist is optional and in the same form. A therapist's no puts the person in "Needs a therapist" with the reason.
- Two admins on one person: the second is told who decided and when; nothing is saved twice.

**Screens that retire** (their job moves into Intake, addresses redirect): Referrals inbox, Referral details, Accept and match, Add referral, Add patient (page and `/care?add=` pop-up), Email check, Duplicate check, first Match page, Pending intake tab. Also the older `live/referral-detail.tsx`, the older intake form behind Book a visit, the staff phone app and the assistant, and the AI reader sheet in `quick-add.tsx`. Referral messages opens beside the person; its templates and the automation rules go to Settings. The Patient requests tab moves to Work & approvals.

**No new questions** (decided 30 Dec 2026): the form asks only what it asked before. **No email or text service** is connected either, so people are told in the app and screens say "Not sent" where a text or email would go.
**New cases:** existing patient needing another service, discharged patient returning, an adult's own agreement when family add them, saved drafts. Turning 18 is a later step.

## Faults to fix along the way

- Matching offers only the first accepted service.
- An offer nobody answers never comes back to the admin.
- A clash is worked out but not shown.
- The first visit is always 90 minutes at home.
- Offers always say "From Jo Marsh, admin". Also fixed names in `visit-popup.tsx`, `follow-ups/options.ts`, `derive.ts` and `server/admin-flow.ts`.
- `admin-home-figures.tsx` reads week labels from the sample data folder.
- `REF-MRN-12112026-0002` is accepted but has no patient record.

## Made-up data found and removed

- Uploading an NDIS plan filled in an invented number, dates and budgets. It now only files the document; a person types the values in.
- "Import statement" invented bank lines. It now reads the bank's CSV export (`src/lib/live/bank-csv.ts`).
- Dictation on a clinical note inserted a prepared transcript. It now uses the browser's speech recognition.
- Automation messages and reminders were marked Sent, Delivered or Failed at random. They now say they weren't sent.
- Clinical records totals, one patient's written story and the oversight figures were fixed numbers. They now come from the real records (`src/server/clinical-live.ts`).
- Booking blocked times with invented "caseload" visits worked out from a formula. Only real visits, leave and blocked time count now.
- Each therapist's patient count and load score were fixed numbers. They are counted from the records: 60 (Watch) at three quarters full, 80 (At Risk) when full.
- Sample loaders added invented visits, invoices and tasks to real patients on a new database. They run only with `SAMPLE_DATA=on`.
- The admin workflow followed only two weeks of past visits, so late close-offs and the weekly chart were short. It follows 60 days now.
- "Fill sample data" on the referral form shows only while developing.
- Therapists were never told in the app about offers and visit changes from the admin workflow. They are now (`tellNotices` in `src/server/admin-flow.ts`).

## How a change travels

One event stream (`/api/events`), reloaded by `useResource`. Website and phone app read the same record.

| Event                          | Patient                | Therapist                | Admin                              |
| ------------------------------ | ---------------------- | ------------------------ | ---------------------------------- |
| Approved                       | Finding your therapist | Offer, if one was chosen | Leaves Waiting                     |
| Therapist says yes             | Name and first visit   | My patients, Schedule    | Calendar                           |
| Therapist says no              | No change              | Offer closes             | Needs a therapist, with the reason |
| Declined                       | Reason, Request again  | Nothing                  | Decided                            |
| Visit booked, moved, cancelled | Visits                 | Schedule                 | Calendar, counts                   |
| Change asked for               | Asked for              | Nothing until agreed     | Change request                     |
| Health details changed         | Waiting for approval   | Shown once approved      | Patient request                    |
| Message                        | Chat                   | Chat                     | Messages count                     |

## Sample data still in the live database

The exact list is in `docs/sample-records-to-remove.md`.

Nothing is removed without the owner's yes, a restorable backup and the exact list shown first. Pay rates stay until real ones are entered. Anything a real record points to stays and is reported.

## Order of work

1. **Safety.** Backup. Extend the end-to-end script to today's admin flows and record the results.
2. **Intake page**, then move the staff phone app, Book a visit and the assistant onto it, then the redirects.
3. **Menu and tabs**, permissions and redirects.
4. **Older screens** rebuilt with the `admin-flow/ui` parts: funding and billing, reports, audits, timesheets, pay rates, rooms, reminders, clashes, sessions, recordings, tasks, patients, messages, users, policies, AI, agreement builder, invoice, work agent.
5. **Live data**: remove approved sample records and fixed names.
6. **Test everything** together.

## Tests at the end

On the built app with a throwaway database, never the live one.

- Each way in, start to finish: website, email, phone, fax, own request, family with and without an email, added by admin with and without a therapist.
- Existing patient with a new service, returning patient, all three duplicate answers.
- Risk before and after the Clinical Lead's check; declined; more information; waitlisted; then approved.
- Therapist says no, matched again, says yes; an offer nobody answers; two admins approving at once.
- First visit booked, moved, cancelled, not attended, closed off and billed.
- Every row of "How a change travels", on the website and phone app, without a refresh.
- Each office role: what it opens and what it is refused, on the page and the API.
- Privacy: no clinical notes, risks, recordings or prices reach a patient; referrers see nothing.
- Every old address, every button on every admin screen, at desktop, tablet and phone width.
- `pnpm check`, all unit tests, production build.
