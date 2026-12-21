# Admin portal – referrals and booking workflow (spec, 17 Dec 2026)

Source of truth for the admin portal rebuild. UI references: `design-reference/Admin/*.png` (26 screens; mapping in `docs/admin-portal-plan.md`).

## User instructions (19 Dec 2026)

Make the whole admin panel match the UI references where a UI is given, and make sure everything works and is integrated with every other part of the system (therapist and patient functionality included). Goal-based task: keep going until everything is done. Build everything correctly; run slow, major tasks (full `pnpm check`, `pnpm build`) at the end. After each section is coded, the change must show on the running localhost dev server so it can be viewed immediately. Work quickly.

---

## Overview

These 26 screens cover the admin workflow from a new referral to a booked, attended and closed-off visit, the Calendar where every visit is managed, and how admin oversees clinical work. Medisense has no physical clinic, so every referral arrives remotely and every visit is at Home, School, a Community place or by Telehealth. Finance, reporting and AI features are out of scope here.

### One pipeline for every patient

1. Referral received: website form, phone, email, fax, My Aged Care or from our own team.
2. Needs info / Needs review: checks run automatically; missing items keep it in Needs info.
3. Decision: accept, waitlist or decline, per service.
4. Ready to match: the person becomes a patient; admin chooses a therapist.
5. Offered to therapist → Accepted: the therapist has 1 business day to answer.
6. First visit booked → Active: all later bookings use the one Book a visit form.

Example data used across the screens. Today is Thu 17 Dec 2026. Admin is Jo Marsh. The main therapist is Sarah Thompson (OT, based in Aspley). The clinical lead is Neil Hensley. Liam Carter (NDIS) is the referral example, Isla Douglas (DVA) the booking example, and Harper, Isabella, Muhammad, Lily, Ava and Arslan appear as they do in the therapist portal.

## 1. Referrals inbox

Every new referral lands in one inbox, however it came in, and becomes a patient only after it is accepted. Referrals gets its own item in the admin menu with a count of open referrals.

- How referrals reach us: a strip shows every channel Medisense publishes: website form, referrals email, phone, fax and My Aged Care, plus the 30-day total.
- Stage cards: Needs review, Needs info, Ready to match, Waitlisted and Declined this month. Clicking a card filters the list. Ready to match equals "Need a therapist" on the Patients page.
- Filters: search by name or number, channel chips with counts, Program and Owner.
- Rows are grouped by stage and sorted oldest first. Each shows the person, program, channel and who sent it, received date and waiting time, check results as pills, owner, and one next action (Assign to me, Review, Check duplicate, Chase GP, Chase insurer).
- Red flags: no owner, possible duplicate, waiting too long, a missing required item.
- Buttons: Copy website form link; Add referral.
- Rule: every referral needs an owner within 1 business day.
- Change elsewhere: remove the "Referrals" filter from the Patients page, because referrals are no longer patients.

## 2. Add referral

Admin uses this page for referrals that come by phone, email, fax or My Aged Care. It asks exactly the same questions as the website referral form, which creates the same record automatically. Nine sections are listed on the left; a Checks panel on the right updates as fields are filled.

1. How it came in: channel (Website form, Phone call, Email, Fax, My Aged Care, From our team), received date and time, referrer type, name, organisation, email, phone. The original email and attachments are saved with the referral. The referrer confirms they have consent or legal authority to refer.
2. Participant: first and last name, date of birth (shows age), optional email (for the patient app) and phone, current address with QLD and postcode. A duplicate check runs on name, date of birth and address.
3. Funding: program chips. For NDIS: plan number, plan start, plan end, plan type (Plan managed, Self-managed, Agency managed), funding periods Yes/No with details, and plan manager company and email (shown only when plan managed). Other programs swap in their own fields: Aged Care referral code; DVA GP referral, DVA file number, expiry and 12 sessions; Workers Comp claim number, insurer and case manager; Private nothing extra.
4. Support coordinator: name, email, phone, with "Same as referrer".
5. Service agreement signatory: Participant, Guardian or nominee, CSO or OPG, or Support coordinator; role, name, email, phone. The service agreement is sent to this person after acceptance.
6. Booking contact: who books visits, contact method (call, text, email, other), best time, name, email, phone, with "Same as signatory".
7. Where visits happen: Home, School, Telehealth, Daycare, Day program or Other community place; more than one allowed. Each location asks only for its own details (address, place name, contact person).
8. Health and safety: accepted or primary diagnosis; behaviours of concern Yes/No with details; known risk to the therapist Yes/No with details; whether someone must be present and who (Parent, Support worker, Other).
9. Supports requested: all 17 services as checkboxes. A "how often" row appears for each ticked service: Assessment, Weekly, Fortnightly, Monthly, Other; Nursing uses Continence, AT assessment, Wound or catheter, Supports, Other. Then how soon, NDIS goals, comments and files (PDF, JPG, PNG, Word, up to 5 MB).

Checks panel and saving: lists every required item as passed or missing, the owner, and where the referral will be saved. Any missing item sends it to Needs info; when all pass it goes to Needs review. On save, a consent link is texted to the signatory. Buttons: Cancel, Save draft, Save referral.

Jotform fields not on this page: Date of agreement, Select State (QLD, Remote, Very Remote) and the Services price list move to the service agreement step after acceptance (parked with finance). Country is removed (Australia only). The hidden "Should be empty" spam field stays on the website form only.

## 3. Referral detail and decision

Admin opens a referral to see everything about it and decide, service by service. The example is Liam Carter at midday: consent and funding have arrived since the morning, so the referral moved from Needs info to Needs review by itself.

- Header: name, program, status, reference number, referrer, channel, received time and owner. Buttons: Edit referral, Ask for more info, Decline (a reason is required).
- Progress bar: Received → Checks → Decision → Ready to match → First visit.
- Summary: key facts with a link to the full referral.
- Clinical check: required when behaviours of concern or a known risk is Yes. The clinical lead records the outcome and a note that follows the patient.
- Decision for each service: Accept, Waitlist or Decline. Accept shows what happens next (goes to Ready to match, how many therapists cover the area). Waitlist needs a reason and a review date, and creates a task for the owner on that date.
- Tell the family and referrer: a ready-made text to the booking contact with an email copy to the referrer, editable. Buttons: Save without sending, Confirm decision and send.
- Right side: Checks (all items with pass or missing), Activity with times, and Documents (referral email, plan, signed consent, funding confirmation).
- When accepted: the person becomes a patient record with status "Needs a therapist".

## 4. Match a therapist and the therapist's offer

Admin picks a therapist from a ranked shortlist and sends an offer; the therapist accepts it in their own portal, which books the first visit.

### Admin: find a therapist

- What the patient needs: service and frequency, locations, preferred times, specialty, who must be present. A note flags Queensland school holidays when school visits are requested.
- Must-haves: registered for the service, works with children (when the patient is a child), Blue Card current, covers the suburb, delivers the program, has room for a new client. Therapists who miss any are hidden; "Show why" lists who was hidden and the reason.
- Best matches: ranked cards with base suburb, travel time and distance, strengths, spare capacity and first free time that fits the family's preference.
- Offer panel: patient, service, first visit type and length, address, safety, three suggested first-visit times and a note to the therapist. The therapist has 1 business day to answer; if they decline or don't answer, the offer returns to admin. Button: Send offer.

### Therapist: new patient offer

- Opens as a panel over the therapist's schedule, with the answer-by time.
- Shows program, service, address and travel from base, later locations, diagnosis, booking contact, why they were chosen, the safety plan with the clinical check note, the first visit with a calendar check, and referral documents. No funding or price information is shown.
- Buttons: Accept and book, Suggest a time, Ask admin, Decline (with a reason).
- On accept: the first visit is booked, the patient appears in My patients, and the booking contact gets a text with the therapist's name and time.

## 5. Book a visit

One booking form replaces the three Book buttons in the live portal. It opens from the Calendar, a patient, a change request or a referral, and always runs the same checks.

- Who: patient (with program), service and therapist; the usual therapist is chosen first.
- What and where: visit type (Assessment, Session, Review, Discharge, Case conference) and location (Home, School, Community, Telehealth). There is no Clinic option. Address and access notes come from the patient record.
- When: date, start, length (shows the end time), repeats. Repeats are limited when the funding allows fewer visits.
- Tell people: text the patient or booking contact to confirm, reminder text the day before, notify the therapist, optionally email the GP; a note for the therapist.
- Therapist's day: a mini timeline with the new visit in place, travel time between visits and spare time. Pending offers show as hatched.
- Checks: therapist free, travel fits, inside working hours, no clash for the patient, consent on file, not Clinic.
- Funding warning (DVA example): shows session number of 12, a progress bar, the referral end date (12 sessions or the end date, whichever comes first) and a button to create a task asking the GP for a new referral.

## 6. Change requests

Admin owns every request to move, change or cancel a booked visit, from families, therapists and schools, in one list under Work & approvals.

- Rules strip: admin owns every request; answer within 1 business day; therapist and family are told automatically; therapists send their requests here too.
- Request types: time change, to telehealth, change location, change therapist, cancel.
- List: grouped as New (needs you) and Waiting on family. Each row shows the patient, program, service and therapist, the request, who asked and how (patient app, phone, email, therapist), when it arrived, and status. Requests older than 1 business day turn amber.
- Detail panel: the requester's own words, the booked visit next to what was asked for, and times that work for the therapist, already checked against their calendar and travel; tight options are flagged.
- Reply: offer selected times (the family picks in the patient app or by text), book one now, or decline. Call button for the contact.
- After it is done: the visit moves, the old time is freed, the therapist is notified.
- Cancellations: a family's cancel request appears here first; once confirmed it moves to Cancelled and did not attend.

## 7. Cancelled and did not attend

Therapists record what happened at a missed or cancelled visit; admin follows up with the family and rebooks from this list.

- Numbers: need you, did not attend this month, cancelled this month (with how many were short notice), rebooked this week.
- List groups: Needs you, and On hold (nothing to do until the review date).
- Each row: patient, what happened (cancelled or did not attend, which visit, who, short notice or not), next step, when, status.
- Alert: 2 cancellations or 2 missed visits in a row.
- Detail panel: history of each missed or cancelled visit (who told us, how, reason, notice given), a to-do list (therapist told is ticked automatically), and the outcome: Rebook, Put on hold (with a review date) or Close the referral. Suggested times follow the family's preferences recorded by the therapist.
- Short notice means less than 2 business days before the visit, worked out from the date and time.
- Workers Comp: a missed visit includes a step to tell the insurer case manager.
- No charges are shown on this screen.

## 8. Visits to close off

Admin sees every therapist's past visits that haven't been closed off (marked attended, did not attend or cancelled) and chases them; admin cannot close off a visit for a therapist.

- Time limit: a visit must be closed off within 2 business days.
- Escalation: 1 business day late, the therapist gets an automatic reminder; 3 days late, the row turns amber for admin; 5 days late, the clinical lead (Neil Hensley) is told.
- One row per therapist: open, late, started but not ended (visits stuck in progress), oldest visit with days late and the last reminder, and status.
- Detail panel: the therapist's late visits with days late, the reminder history, and buttons Send reminder and Book catch-up time.

## 9. Calendar

The admin Calendar shows every booked visit by therapist, with travel, leave and public holidays, and links to the lists that need action instead of keeping its own queues. Business hours are Mon–Fri 9 am – 5 pm, Brisbane time; public holidays (Fri 25 Dec, Mon 28 Dec, Fri 1 Jan) are blocked for booking.

### Day view, all therapists

- Count cards link to their lists and use the same numbers as those lists: Visits today (done, still to come, cancelled), Not closed off yet today, Change requests, Cancelled and did not attend, Visits to close off, Ready to match. These replace the live "To book" and "Exceptions" panels.
- Compact rows (one per therapist) grouped by service, with collapsible groups that show working count and visits. No paging.
- Not working today: one line at the bottom with the reason (day off, leave).
- Toolbar: Day, Week, Month; Today and arrows; Find a therapist; Group by Service or Area; Area; Free time only.
- Visits are coloured by type: Assessment, Session, Review, Discharge, Case conference. A tick means closed off; an amber pencil means not closed off yet. Cancelled visits show crossed out; leave and hours outside 9–5 are hatched. A red line marks the current time.

### Day view, filtered

- With a filter (here Area: North, 6 therapists) rows grow taller and show travel time between visits, free time blocks and where a cancelled visit moved to. Count cards show the filtered numbers.
- Clicking free time opens Book a visit with the therapist and time filled in. Clicking a visit opens the visit popup.

### Week view, one therapist

- Shows one therapist's Mon–Fri, chosen from the picker; each day shows visits and kilometres.
- Markings: offer waiting for the therapist (dashed purple, with the answer-by time), times held and offered to a family (dashed blue), change requested on a visit, public holiday (red hatching).
- Side panel: hours booked, visits, travel, free afternoons; items that need attention; upcoming public holidays.
- Dragging a visit moves it and runs the same checks as Book a visit.

### Visit popup

- Details: time, therapist, address, travel, booking contact, access notes; status such as "Confirmed by family".
- Before this visit: referral accepted, consent signed, safety, service agreement, each passed or with an action (Resend).
- Messages to the family: what was sent, delivery status and the family's reply.
- History: offer accepted, who booked it.
- Actions: Move, Change therapist, Message the contact, Cancel visit, Open patient. Admin cannot close off a visit; only the therapist can, after it ends.

## 10. Clinical oversight and clinical records

Admin follows clinical work without doing it: admin sees each patient's progress, signed documents, dates and the audit trail, and can remind, book, send and export. Admin never sees note text, drafts, assessment working or video clips, and cannot edit or sign. The clinical lead (Neil Hensley) sees everything and reviews quality. These pages replace the live admin "Clinical work" page (Assessments, Sessions, Follow-ups tabs).

### Clinical oversight

- Cards: open incidents, reports overdue, plans due for review (next 14 days), late close-offs (same number as Visits to close off), therapists' overdue clinical tasks.
- Open incidents first: patient, what happened and when, who reported it, whether it is NDIS reportable (Yes, No, Unsure needs a decision), who holds it and how long it has been open. Some NDIS reportable incidents must be notified within 24 hours; confirm the exact time limits per incident type with the team.
- Therapist table: reports overdue, plans to review, late close-offs and overdue tasks per therapist, with a status (clinical lead told, reminded, on track).
- Therapist panel: the overdue items listed, with Reassign, Remind and Escalate. Escalations go to the clinical lead.
- Clean-up: falls and injuries are incident reports, not tasks; booking and referral tasks live in Work & approvals and the Referrals inbox.

### Clinical records list

- Tabs match the therapist portal: Assessments, Plans and goals, Sessions, Reviews, Discharges, Reports and letters, Audit log.
- Filters: Draft, Awaiting signature, Overdue, Signed; therapist, program, service, date.
- Each row: patient and program, record, therapist, visit date, status, who signed and co-signed, who it was shared with. Sorted by what needs attention first.
- Buttons: Export list; Audit sample (for an NDIS audit).

The other list tabs use the same layout as Assessments; only the columns and filters change:

| Tab                 | Columns                                                                                                              | Status filters                                                        |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Plans and goals     | Patient, plan and version, therapist, plan dates, sessions used of planned, goals met, next review, funding end date | Active, Ending in 30 days, Ends after funding, Review overdue, Closed |
| Sessions            | Patient, session number, date and length, therapist, location, attendance, note status (signed date or due date)     | Attended, Cancelled, Did not attend, Note not signed, Note late       |
| Reviews             | Patient, review type (goal review, NDIS reassessment), due, booked date, therapist, outcome                          | Due in 14 days, Overdue, Not booked, Done                             |
| Discharges          | Patient, therapy, therapist, reason, date, summary signed, sent to                                                   | Open, Summary to sign, Not sent, Done                                 |
| Reports and letters | Patient, document, therapist, signed date, due date, sent to (who and when)                                          | Draft, Awaiting signature, Overdue, Signed not sent, Sent             |

In every tab admin sees status and signed documents only; draft content and note text are never shown.

### Record view, Assessment tab

- Uses the same care page as the therapist, read only: the progress bar (Assessment → Treatment plan → Sessions → Review → Discharge) and the tabs Assessment, Plan and goals, Sessions, Review and reports.
- Assessment tab: the signed report and any addendum as documents, plus a short summary for admin (areas, recommendation, consent, who it was shared with). A note shows that the assessment working is for the therapist and clinical lead only.
- Admin actions card (only actions that apply now): Book the next step, Remind the therapist, Send a signed document (with what was already sent), Export for audit, and a one-line funding summary.
- Audit trail: draft, signed, plan created, reviewed by the clinical lead, shared, emailed, addendum, viewed and downloaded, each with who and when; and "Who can see what".

### Record view, Sessions tab

- Every session in the plan with number, date, type, length, location, attendance (attended, cancelled, did not attend) and note status (signed with date, or not signed with due date). Cancelled visits are not counted.
- Sessions used against the plan, and the plan end date.
- The same Admin actions card, with a short session audit below.

### Record view, Plan and goals tab

- The signed plan as a document, with plan dates, number of sessions, review point and home program.
- Each goal with baseline, latest result (with date), target and progress. Every goal target must fall inside the plan dates; a target after the plan end date is blocked at signing.
- Plan versions: v1 active; a new version is made by the therapist after a review and old versions are kept.
- Admin actions card and a short plan audit. How each goal was rated in each session stays with the therapist and clinical lead.

### Record view, Review and reports tab

- Reviews: goal reviews and funding reassessments with due point and booking status, and a Book button when not booked.
- Reports and letters: each document with status (signed, not started, planned), due date and who it was sent to and when, with Send or Remind.
- Discharge: the discharge summary and who it was sent to, once the therapist discharges the patient.
- Draft reports are hidden from admin until signed.

### Audit log

- Every action on any clinical record: when, who (with role), action, record, patient and details. Includes family actions from the patient app.
- Cards: events in the period, signed or co-signed, shared or sent, viewed by admin, unusual activity.
- Unusual activity is highlighted, for example a bulk export outside the usual working pattern.
- Filters by period, person, action, record type and unusual only; Export log. Events cannot be edited or deleted and are kept for as long as the clinical record.

## 11. Work & approvals home, patient app requests and failed texts

### Work & approvals home

- Admin's starting point. Needs you today lists items from every queue that are due today, overdue or have no owner, most urgent first, each with one action. Its count is the menu badge. A Mine / Team switch filters to your own items.
- All queues: one card per queue with its count and a link (Referrals, Change requests, Cancelled and did not attend, Visits to close off, Clinical oversight, Offers waiting, Patient app requests, Failed texts, Leave requests). Counts are the same as on each queue's own screen.
- Side: today's visits and therapists working, items done today, oldest open item, items per admin and items with no owner.
- Items are finished in their own screen and leave this list by themselves.

### Patient app requests

- Changes families send from the patient app. Nothing changes in the record until admin approves.
- Types and rules: contact details (admin approves); address (admin approves and checks the bookings it affects); health information (admin checks it is complete and for the right patient, then the treating therapist must read it before the next visit).
- Detail: the family's own words, what is on file now and what it will be after approval, and where it goes. Health information is marked "reported by family" and shows on the therapist's next visit as "New health info". Admin does not judge medical content.
- Actions: Decline (with reason), Ask the family, Approve (and send to the therapist for health information).

### Failed texts

- Texts that did not reach the family, grouped as Number needs fixing (too short, not in service, landline) and Nothing to fix (phone off, retried once automatically; replied STOP, call instead and never text).
- Detail: the message, who it was for, and what it held up (for example a change request still waiting on the family).
- Fix: type the correct number and who confirmed it; resend the message; update the person everywhere they are a contact.
- New numbers are checked when typed (a mobile has 10 digits; landlines cannot receive texts).

## 12. Leave requests

Leave is approved only after every booked visit in that time has a plan.

- Requests strip: pending and approved leave, each showing how many visits clash (or "No clashes").
- Request detail: therapist, leave type, dates, working days, when and where it was asked, and how many clashing visits have a plan.
- Each clashing visit has a plan: move to another time with the same therapist, or cover by another therapist of the same service (with free time and travel shown). Unplanned visits show "Choose what to do" in red.
- Rules: reviews and first assessments stay with the treating therapist where possible; families are asked before a new therapist visits a child; Approve is disabled until every visit has a plan.
- On approval: visits move or change therapist, families get a text, cover therapists are told, and the therapist's calendar is blocked.
- Side: the same-service team's spare capacity that week, other leave, public holidays, and the therapist's tasks and reports due in that time (moved to the cover therapist).

## Rules, assumptions and parked items

| Rule                           | Value                                              |
| ------------------------------ | -------------------------------------------------- |
| Owner on a new referral        | Within 1 business day                              |
| Therapist answers an offer     | Within 1 business day, then it returns to admin    |
| Admin answers a change request | Within 1 business day                              |
| Close off a visit              | Within 2 business days                             |
| Short-notice cancellation      | Less than 2 business days before the visit         |
| Repeat alert                   | 2 cancellations or 2 missed visits in a row        |
| DVA referral                   | 12 sessions or the end date, whichever comes first |
| Booking hours                  | Mon–Fri 9 am – 5 pm; public holidays blocked       |
| Service agreement              | Signed before the second visit                     |

Assumptions to confirm with the team:

- [ ] The clinical check is done by a clinical lead, and only when behaviours of concern or a known risk is Yes.
- [ ] Decisions are made per service (one can be accepted while another is waitlisted).
- [ ] The time limits and escalation steps in the table above.
- [ ] Workers Comp referrals need a claim number and insurer approval before acceptance.
- [ ] The first assessment can go ahead before the service agreement is signed; it must be signed before the second visit.

Parked: service agreement fields and price list, short-notice charges, reports, AI features, mobile version, patient app.
