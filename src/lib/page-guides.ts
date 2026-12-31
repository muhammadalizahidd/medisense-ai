/**
 * Page guides: what each screen is for, what you can do there, how to use it and what you get.
 *
 * Every route under `src/app` must have an entry here, keyed by its route pattern exactly as the
 * folder path reads (`/care/plans/[id]`). `page-guides.test.ts` fails the build when a page has no
 * guide, so adding a page means adding its guide in the same change. Routes that only redirect are
 * listed in `redirectOnly` instead.
 */

export type PageGuide = {
  title: string;
  /** What is this page, and why would someone open it? */
  purpose: string;
  /** The main things you can do here. */
  can: string[];
  /** The intended order of work. */
  steps: string[];
  /** What you have once you're done. */
  outcome: string;
};

const g = (
  title: string,
  purpose: string,
  can: string[],
  steps: string[],
  outcome: string,
): PageGuide => ({
  title,
  purpose,
  can,
  steps,
  outcome,
});

/** Pages that never show: they forward to another screen. */
export const redirectOnly = [
  // Role homes moved: "/" to /admin/home, /my to /patient/…, /therapist/today to /therapist/home.
  "/",
  "/my",
  "/patient",
  "/therapist/today",
  // Leave requests are a tab of People and HR.
  "/care/hr/leave",
  "/care/therapists/leave",
  "/admin-operations",
  "/automations",
  "/tasks",
  "/design-preview",
  "/design-preview/admin-queue",
  "/design-preview/my-day",
  "/design-preview/note",
  "/design-preview/overview",
  "/design-preview/phone",
  "/design-preview/prepared",
  "/design-preview/presenter",
  "/design-preview/roadmap",
  "/design-preview/supervision",
  "/design-preview/time-skip",
];

export const guides: Record<string, PageGuide> = {
  /* ------------------------------------------------------------------ leadership story */
  "/admin/home": g(
    "Dashboard",
    "The whole practice today on one screen: visits, therapies, programs, referrals, room for new patients, the team and what needs action.",
    [
      "See whether today is on track and what needs you first",
      "Filter every chart by period, region, therapy, program, setting and therapist",
      "Open the list behind any number, chart or row",
      "Give a task an owner, or cover the visits of someone who is unwell",
    ],
    [
      "Read the dark line at the top, then press See what needs you.",
      "Work down Needs attention: Act today first, then Late.",
      "Choose a filter to look at one region, therapy or therapist. Reset shows everything again.",
      "Click a chart to see its records with the same filters set.",
    ],
    "You know what needs action today, and every number leads to the records behind it.",
  ),
  "/admin/home/list": g(
    "Dashboard list",
    "The records behind a Dashboard number or chart, with the same filters already set.",
    [
      "Read the visits, tasks, therapists, patients or referrals that make up a number",
      "Open a visit to move it, change its therapist or message the family",
      "Give a task an owner or mark it done",
      "Message a therapist whose visit has not started",
    ],
    [
      "Open it from any number, chart or row on the Dashboard.",
      "Change a filter or choose a chip to narrow the list.",
      "Open a record and act on it.",
      "Press Dashboard at the top to go back with the same filters.",
    ],
    "The number on the Dashboard is explained, and the work behind it is done.",
  ),
  "/caseloads/sarah-thompson": g(
    "Clinician caseload",
    "Why a clinician's caseload health score is where it is, broken into its six weighted factors.",
    [
      "Read the score and each contributing factor",
      "See the patients behind the load",
      "Compare the twelve-week trend",
    ],
    [
      "Start with the score and its status.",
      "Read the factors from largest to smallest.",
      "Open a patient or the capacity suggestion to act.",
    ],
    "You know what is driving the workload and what would reduce it.",
  ),
  "/my-day": g(
    "My day",
    "A clinician's day at a glance: visits, notes to write, tasks and messages.",
    [
      "See today's visits in order with travel time",
      "Open a visit to prepare or write the note",
      "Clear tasks and read family messages",
    ],
    [
      "Check the first visit and its preparation.",
      "After each visit, open the note from the list.",
      "Finish the day by clearing outstanding notes and tasks.",
    ],
    "Every visit prepared and documented, with nothing left for tomorrow.",
  ),
  "/sessions/oliver-grant": g(
    "AI session note",
    "Write a session note quickly: type or dictate, and let AI draft it for you to review and approve.",
    [
      "Type or dictate what happened",
      "Ask AI for a SOAP draft",
      "Accept, edit or regenerate each part",
      "Check missing information before approving",
    ],
    [
      "Capture your observations.",
      "Generate the AI draft.",
      "Review every section; edit anything that isn't right.",
      "Approve the note with your name.",
    ],
    "An approved session note in minutes, with an audit entry for every AI and human step.",
  ),
  "/sessions/oliver-grant/prepared": g(
    "What AI prepared",
    "Everything AI prepared after the session: the note draft, follow-ups and tasks, for you to approve.",
    ["Review each prepared item", "Approve, edit or dismiss it", "See which items still need you"],
    [
      "Read each prepared item.",
      "Approve what's right and edit the rest.",
      "Dismiss anything you don't want.",
    ],
    "Follow-up work created only where you approved it.",
  ),
  "/admin-queue": g(
    "Work queue",
    "The admin team's list of service gaps and tasks that need someone to act.",
    [
      "Sort by priority: High, Medium or Review",
      "Assign an item to a person",
      "Open the patient or visit behind it",
    ],
    [
      "Start with High priority items.",
      "Assign or complete each one.",
      "Check Review items at the end of the day.",
    ],
    "Service gaps closed and every item owned by a named person.",
  ),
  "/since-yesterday": g(
    "Since yesterday",
    "What changed overnight across caseloads, notes and the queue, so the day starts informed.",
    [
      "Read the changes since your last visit",
      "Open any changed item",
      "See what is newly At Risk",
    ],
    [
      "Skim the summary.",
      "Open anything that needs your decision.",
      "Move on to the supervision brief or overview.",
    ],
    "You start the day knowing exactly what moved.",
  ),
  "/supervision/sarah-thompson": g(
    "Supervision brief",
    "An AI-prepared brief for a supervision meeting, drawn from the clinician's caseload, notes and wellbeing indicators.",
    [
      "Read the brief and its sources",
      "See what changed since it was prepared",
      "Approve or edit talking points",
    ],
    [
      "Read the brief before the meeting.",
      "Check the sources behind each point.",
      "Approve the brief or adjust it.",
    ],
    "A focused supervision conversation backed by evidence, not memory.",
  ),
  "/team-capacity": g(
    "Team capacity",
    "Who can take more patients, and suggested rebalancing that protects continuity of care.",
    [
      "See capacity by clinician, weighted by complexity",
      "Review a rebalancing suggestion",
      "Approve or decline it; nothing moves automatically",
    ],
    [
      "Find clinicians near or over capacity.",
      "Open the suggestion and its reasoning.",
      "Approve it to create the handover tasks, or decline.",
    ],
    "Workload spread fairly without breaking a patient's continuity.",
  ),
  "/patients-requiring-attention": g(
    "Patients to review",
    "Patients flagged by configured operational indicators, such as missed visits or overdue reviews.",
    ["Filter by reason and priority", "Open a patient to see the indicators", "Assign a follow-up"],
    [
      "Sort by priority.",
      "Open each patient and read why they were flagged.",
      "Assign or record the follow-up.",
    ],
    "Every flagged patient reviewed by a person. Flags are operational, never a diagnosis.",
  ),
  "/before-after": g(
    "Before and after",
    "A side-by-side of the clinician's day before and with Medisense, as a projection for the pitch.",
    ["Compare time spent on admin and documentation", "See the projected hours returned to care"],
    [
      "Read the before column.",
      "Compare with the after column.",
      "Note the projection label: these are not pilot results.",
    ],
    "A clear picture of the expected benefit.",
  ),
  "/roadmap": g(
    "Platform roadmap",
    "Every module, what is built and what connects to live systems next.",
    ["See each module's status", "Open a module's working screen"],
    ["Scan the modules by phase.", "Open any built module to try it."],
    "You know what is ready to demonstrate and what comes next.",
  ),

  /* ------------------------------------------------------------------ sample admin, clinical and business */
  "/intake": g(
    "Referrals and intake (sample)",
    "The sample referral inbox where AI reads incoming referrals and suggests the details for intake.",
    [
      "Open a referral and its AI-extracted details",
      "Correct anything AI got wrong",
      "Accept the referral into intake",
    ],
    [
      "Open the newest referral.",
      "Check every extracted field against the source.",
      "Accept or request more information.",
    ],
    "Referrals entered accurately without retyping.",
  ),
  "/forms": g(
    "Smart forms (sample)",
    "Forms that AI pre-fills from the record, for staff to check and send.",
    ["Choose a form", "Review the pre-filled answers", "Send it for signature"],
    ["Pick the form you need.", "Check each pre-filled field.", "Send or save it."],
    "Forms completed in a fraction of the time, checked by a person.",
  ),
  "/patients": g(
    "Patients (sample)",
    "The sample patient list with status, funding and clinician for each patient.",
    ["Search and filter patients", "Open a patient profile"],
    ["Search or filter the list.", "Open a patient to see their record."],
    "Quick access to any patient's sample record.",
  ),
  "/patients/[clientId]": g(
    "Patient profile (sample)",
    "One patient's sample profile: visits, notes, goals, funding and family messages.",
    ["Read the summary and recent activity", "Open notes, reports and messages"],
    ["Start with the summary.", "Open the tab you need."],
    "Everything about the patient in one place.",
  ),
  "/schedule": g(
    "Schedule (sample)",
    "The sample team schedule with home visits and travel time.",
    ["See visits by clinician and day", "Spot gaps and clashes"],
    ["Choose the day or week.", "Scan for clashes or long travel.", "Open a visit to change it."],
    "A clear view of the team's week.",
  ),
  "/reports": g(
    "AI reports (sample)",
    "AI-drafted progress reports for clinicians to review and approve.",
    ["Open a report draft", "Review each section against the evidence", "Approve with your name"],
    ["Open the report.", "Check every section.", "Approve or send it back."],
    "Reports finished faster, approved by the clinician.",
  ),
  "/progress-reports/emily-carter": g(
    "Progress report (sample)",
    "An AI-drafted progress report for one patient, with its evidence.",
    ["Read each section and its sources", "Edit or regenerate a section", "Approve the report"],
    ["Read from the top.", "Check each claim against its source.", "Approve when it's right."],
    "An accurate, approved progress report.",
  ),
  "/case-notes/[caseId]": g(
    "Case notes (sample)",
    "The sample case-note queue with an AI draft for the selected case.",
    ["Choose a case from the queue", "Review the AI draft", "Approve or edit the note"],
    ["Pick the next case.", "Review the draft.", "Approve it."],
    "Case notes cleared with a person approving each one.",
  ),
  "/analytics": g(
    "Analytics (sample)",
    "Trends across referrals, utilisation, documentation and outcomes.",
    ["Filter by period, team and discipline", "Compare trends"],
    ["Set the period and filters.", "Read each chart.", "Drill into an outlier."],
    "Evidence for planning and reporting.",
  ),
  "/admin-insights": g(
    "Admin insights (sample)",
    "Where clinicians' non-clinical time goes: travel, documentation, reports and internal admin.",
    ["See time by category", "Compare six and twelve weeks"],
    ["Read the category split.", "Check the trend.", "Pick the category to reduce first."],
    "A target for giving time back to patient care.",
  ),
  "/billing": g(
    "Billing and claims (sample)",
    "The sample billing view of invoices and claims.",
    ["See invoices and claim status", "Open an invoice"],
    ["Filter by status.", "Open the item to act on it."],
    "A view of what is billed and owed.",
  ),
  "/erp": g(
    "ERP (sample)",
    "Revenue, costs, margin and money owed across six months.",
    ["Read revenue and costs", "See money owed by age"],
    ["Check the headline figures.", "Read the six-month trend.", "Open money owed to follow up."],
    "A financial overview for the director.",
  ),
  "/hospital": g(
    "Hospital operations (sample)",
    "A hospital-style view of referrals, wards, theatre and discharge readiness.",
    [
      "Review the referral board",
      "See ward and theatre lists",
      "Find patients ready for discharge",
    ],
    ["Start with new referrals.", "Check wards and theatre.", "Plan discharges."],
    "Patient flow visible across the hospital.",
  ),
  "/portal": g(
    "Family portal preview (sample)",
    "What a parent sees: visit times, shared summaries and messages to the team.",
    ["See upcoming visits", "Read shared summaries", "Send a message or change request"],
    ["Check the next visit.", "Read what the clinician shared.", "Message the team if needed."],
    "Families informed; messages and requests become tasks for the team.",
  ),
  "/family": g(
    "Family portal (sample)",
    "The family-facing portal in its own layout.",
    ["See visits and shared documents", "Message the care team"],
    ["Check upcoming visits.", "Read shared documents.", "Send a message."],
    "Families stay informed without phone calls.",
  ),
  "/settings": g(
    "Security and integrations (sample)",
    "Permissions, AI guardrails, integrations and staff access.",
    ["Review the permission matrix", "See locked AI safety settings", "Check integration status"],
    ["Review permissions by role.", "Check AI guardrails.", "Review staff access."],
    "Confidence that access and AI use are controlled.",
  ),
  "/therapist/schedule/telehealth": g(
    "Telehealth",
    "Every video visit you run: who is waiting, what is coming, notes still to write and consented clips.",
    [
      "Let a waiting patient in",
      "Open a visit's checks, timeline and clips",
      "Watch consented clips under Recordings",
    ],
    [
      "Let in whoever is waiting.",
      "Write the notes that are still open.",
      "Prepare the next video visit.",
    ],
    "Video visits run, recorded in notes and never recorded in full.",
  ),
  "/telehealth": g(
    "Telehealth (sample)",
    "The sample telehealth hub for video visits.",
    ["See today's video visits", "Open a visit room"],
    ["Find the visit.", "Open the room at the visit time."],
    "Video visits run from one place.",
  ),

  /* ------------------------------------------------------------------ live care: intake and patients */
  "/care": g(
    "Patients",
    "Every patient in one place: referrals coming in, patients waiting for or seeing a therapist, and corrections they asked for in their app.",
    [
      "Patients: find a therapist, follow onboarding, book a visit",
      "Referrals: triage, check eligibility, accept or decline",
      "Patient requests: approve or reject changes from the app",
    ],
    [
      "Start with the oldest patients in each stage.",
      "Open a patient and complete what's missing.",
      "Move them on when the stage is done.",
    ],
    "Patients onboarded and ready to book.",
  ),
  "/care/new": g(
    "Intake",
    "The older address for adding someone, which now opens Intake.",
    ["Open Intake at the same place"],
    ["Open the page.", "Carry on from Intake."],
    "You are on Intake, where this is done now.",
  ),
  "/care/[clientId]": g(
    "Patient record",
    "One patient's live record: details, contacts, consents, services, visits and history.",
    [
      "Update details, contacts and consents",
      "See each requested service and its status",
      "Open visits, plans and documents",
    ],
    ["Check the summary and alerts.", "Open the tab you need.", "Save changes; each is audited."],
    "An accurate, current patient record.",
  ),
  "/care/intake": g(
    "Intake",
    "Everyone waiting for a decision: check a referral or request, add someone yourself, and approve them.",
    [
      "See how many people are at each stage, and press a card to list only them",
      "Find anyone by name, number or phone",
      "Correct their details, answer a possible duplicate and see the clinical check",
      "Approve, ask for information, waitlist or decline",
      "Add someone new, a family member, or a new service for an existing patient",
    ],
    [
      "Choose someone from the list, or press Add patient.",
      "Go through the four steps with Next. A tick shows which are finished.",
      "On Review, press Approve. Any admin can approve anyone.",
      "Pass on the sign-in details shown to you once, then find them a therapist in Matching.",
    ],
    "Every person with a recorded decision, and approved ones waiting in Matching.",
  ),
  "/care/intake/matching": g(
    "Matching",
    "Everyone approved who still needs a therapist, and the offers waiting for an answer.",
    [
      "See who needs a therapist, whose offer is out and which answers are overdue",
      "Compare the therapists who fit, with their free times",
      "Send an offer, or offer to someone else instead",
    ],
    [
      "Choose someone from the list.",
      "Pick a therapist from the best matches.",
      "Choose the first visit and send the offer.",
    ],
    "Every approved patient with a therapist who said yes.",
  ),
  "/care/referrals": g(
    "Referrals",
    "The older address of the referrals list, which now opens Intake.",
    ["Open Intake"],
    ["Open the page.", "Carry on from Intake."],
    "You are on Intake with the same list.",
  ),
  "/care/referrals/[id]": g(
    "Website referral",
    "A website referral's own record: its documents, requests and history. Decisions are made at Intake.",
    ["See uploaded documents", "Read what was asked and answered", "See the full history"],
    ["Open the documents.", "Read the history.", "Go back to the person at Intake."],
    "You know exactly what was sent and what happened since.",
  ),
  "/therapist": g(
    "My new patients",
    "Patients newly assigned to you, waiting to be contacted and booked.",
    [
      "See each new patient and their requested service",
      "Open the patient",
      "Start the first contact",
    ],
    [
      "Open the newest assignment.",
      "Read the referral.",
      "Contact the patient and book the first visit.",
    ],
    "New patients contacted promptly.",
  ),
  "/therapist/patients/[id]": g(
    "My patient",
    "A patient assigned to you: referral, consents, visits, plans and notes.",
    ["Read the referral and history", "Book or open visits", "Open assessments, plans and notes"],
    [
      "Check the summary and precautions.",
      "Open the work you need to do.",
      "Record outcomes as you go.",
    ],
    "Everything about your patient in one place.",
  ),

  /* ------------------------------------------------------------------ live care: people, schedule, money */
  "/care/therapists": g(
    "Therapists",
    "Who works where and when, what they are approved to do, and anything stopping them from being booked.",
    [
      "See who can take new patients",
      "Find checks that expired or are waiting",
      "Download the list as a CSV file",
    ],
    [
      "Start with Needs attention: the most urgent is first.",
      "Filter by therapy, region, status or service.",
      "Click a therapist to open their staff record.",
    ],
    "The right therapist found, and nothing stopping them from being booked.",
  ),
  "/care/therapists/new": g(
    "Add a therapist",
    "Invite a new therapist. The checks they must send are worked out from their therapy, programs and settings.",
    ["Save a draft", "Send the invite", "See what each check is for"],
    [
      "Enter who they are and how they work.",
      "Check the list of documents they'll be asked for.",
      "Send the invite and give them their temporary password.",
    ],
    "A new therapist invited, who can't be booked until the clinical lead verifies them.",
  ),
  "/care/therapists/[id]": g(
    "Staff record",
    "One therapist's working pattern, who they can see, checks, caseload and leave.",
    ["Decide a change of hours", "Change who they can see", "Ask for a missing document"],
    [
      "Deal with anything waiting at the top.",
      "Check the working pattern and who they can see.",
      "Open a tab for patients, visits, checks or leave.",
    ],
    "An accurate staff record that booking and the calendar follow.",
  ),
  "/care/therapists/[id]/leaving": g(
    "Therapist leaving",
    "Hand over every patient before a therapist's last day.",
    ["Set the last working day", "Choose a new therapist for each patient", "Confirm the leaving"],
    [
      "Choose the last day and the reason (HR only).",
      "Choose a therapist for every patient.",
      "Confirm, and families are told two weeks before the change.",
    ],
    "No patient left without a therapist.",
  ),
  "/care/hr": g(
    "People and HR",
    "Leave, changes of hours, and registration and checks waiting for a decision.",
    [
      "Leave requests: plan every booked visit, then approve or decline",
      "Changes of hours: see which regular visits need a new time",
      "Who's away and every leave balance",
      "Registration and checks: the clinical lead verifies documents",
    ],
    [
      "Open a request on the left.",
      "Plan each visit until every one is ready.",
      "Approve, or decline with a reason the therapist sees.",
    ],
    "Leave decided with no visit left uncovered, and nobody booked without current checks.",
  ),
  "/care/hr/pay": g(
    "Pay rates",
    "How each therapist is paid, from which date, with every change recorded.",
    ["See the current pay rate", "Add a rate from a date", "See who changed it"],
    [
      "Find the therapist.",
      "Add the new rate and its start date.",
      "Save; the change is recorded.",
    ],
    "Hours are paid at the right rate.",
  ),
  "/care/hr/timesheets": g(
    "Timesheets",
    "Each clinician's week, filled in from their roster, visits and approved leave, for approval and payroll.",
    [
      "Approve or send back submitted timesheets",
      "See hours worked, overtime, leave and time with patients for the team",
      "Remind clinicians whose timesheet is missing",
      "Download the payroll file of approved hours",
    ],
    [
      "Open To approve: each sheet shows what the rules flagged next to the hours.",
      "Approve, or send it back with what needs fixing.",
      "Once the week is approved, download the payroll file from Payroll.",
    ],
    "Hours are approved from what actually happened, with nothing typed in twice.",
  ),
  "/care/messages": g(
    "Messages",
    "Chat with anyone in the practice: office staff, clinicians and patients.",
    [
      "Start a chat with any colleague, clinician or patient",
      "Filter chats by staff, clinicians or patients",
      "Search names and the text of every message",
      "See when your message has been read",
    ],
    [
      "Choose New message, pick a person and write.",
      "They see it straight away in their own Messages, on the web or in their app.",
      "Unread chats are counted in the sidebar and the bell.",
    ],
    "Everyone is one message away, without leaving the system.",
  ),
  "/care/schedule/resources": g(
    "Rooms and leave",
    "Each clinician's week: rostered hours, what is booked, what is free, and leave.",
    ["See free and booked hours by day", "Add leave for a clinician", "Filter by therapy type"],
    ["Pick the week.", "Find the clinician.", "Add leave or check free time."],
    "A clear picture of who can take more visits this week.",
  ),
  "/care/schedule/reminders": g(
    "Visit reminders",
    "Reminders sent to patients before their visits, and the ones that failed.",
    ["See sent and failed reminders", "Resend a reminder"],
    ["Check the failed list.", "Fix the contact details.", "Resend."],
    "Every patient reminded before their visit.",
  ),
  "/care/schedule/exceptions": g(
    "Clashes and history",
    "Clashes, leave conflicts, blocked bookings and change requests, with the booking history.",
    ["Open each exception", "Move or cancel the visit", "Read the audit trail"],
    ["Open the exception.", "Resolve it.", "Check the audit trail."],
    "No double bookings or visits during leave.",
  ),
  "/care/schedule": g(
    "Scheduling",
    "Book, reschedule and confirm visits across the team.",
    [
      "See the schedule by clinician and day",
      "Book or move a visit",
      "Handle exceptions and reminders",
    ],
    [
      "Find the slot.",
      "Book or move the visit; site details are checked.",
      "Confirm with the participant.",
    ],
    "Visits booked without clashes, with reminders sent.",
  ),
  "/therapist/schedule": g(
    "My schedule",
    "Your visits for the week, with sites, travel and preparation.",
    ["See your week", "Open a visit", "Request a change"],
    ["Check today's visits.", "Prepare each visit.", "Request changes early."],
    "A clear week with every visit prepared.",
  ),
  "/therapist/schedule/close-off": g(
    "To close off",
    "Visits that still need their note, outcome or sign-off, oldest first.",
    ["See what is left to close", "Open a visit", "Sign it off"],
    ["Start with the oldest visit.", "Finish the note.", "Sign to close it off."],
    "Every visit closed off within the business-day rule.",
  ),
  "/therapist/patients/[id]/home-program": g(
    "Home program",
    "The exercises and activities this patient and family practise between visits.",
    ["See the current program", "Add or change an activity", "Share it with the family"],
    ["Check what the family is practising.", "Update the activities.", "Share the program."],
    "A home program the family can follow between visits.",
  ),
  "/therapist/patients/[id]/incident": g(
    "Report an incident",
    "Record what happened during or around a visit so the Clinical Lead can review it.",
    ["Describe what happened", "Add the people involved", "Send it for review"],
    ["Record the facts.", "Note who was involved.", "Send it to the Clinical Lead."],
    "An incident recorded and sent for review the same day.",
  ),
  "/care/funding": g(
    "Plans and agreements",
    "Participants' NDIS plans, budgets, service agreements and readiness to book.",
    [
      "Filter by management type, evidence and readiness",
      "Open alerts",
      "Manage agreements, payers and prices",
    ],
    [
      "Clear open alerts first.",
      "Check participants whose booking is blocked.",
      "Send agreements for signature.",
    ],
    "Every participant funded and ready to book.",
  ),
  "/care/funding/[clientId]": g(
    "Participant funding",
    "One participant's plan, budgets, evidence and agreements.",
    ["Record plan details and evidence", "Track budgets", "Create a service agreement"],
    ["Check the plan and evidence.", "Review budgets.", "Create or update the agreement."],
    "Funding verified for this participant.",
  ),
  "/care/funding/agreements/[id]": g(
    "Service agreement",
    "Build, send and track one service agreement.",
    ["Add supports and prices", "Send for signature", "Track status and versions"],
    ["Add each support.", "Check totals against the budget.", "Send it for signature."],
    "A signed agreement that allows booking.",
  ),
  "/care/billing": g(
    "Billing and payments",
    "Bill finished visits, follow invoices and claims, and match payments.",
    [
      "To bill: check each finished visit and prepare invoices",
      "Invoices and claims: approve, issue, claim and credit",
      "Payments: record money in and match it to the bank",
      "Rates and rules: the button at the top, for Finance Managers",
    ],
    ["Clear To bill first.", "Approve and issue invoices.", "Record and match payments."],
    "Services billed once and payments matched.",
  ),
  "/care/billing/[id]": g(
    "Invoice",
    "One invoice: lines, approval, claim and payments.",
    ["Check lines and totals", "Approve or void", "Record payment or credit"],
    ["Check each line.", "Approve and issue.", "Record payment when it arrives."],
    "An issued invoice with a full history.",
  ),

  /* ------------------------------------------------------------------ live care: operations and reports */
  "/care/operations": g(
    "Work and approvals",
    "Everything to work on and approve in one place: a count for each queue at the top, and what needs you today below.",
    ["Open any queue from its card", "Work down what needs you today", "Show one kind of item"],
    [
      "Read the cards across the top.",
      "Open the most urgent item below them.",
      "Finish it in its own screen; it leaves the list by itself.",
    ],
    "Nothing due today is left waiting. Any admin can handle any item.",
  ),
  "/care/operations/changes": g(
    "Change requests",
    "Requests from families, therapists and schools to move, change or cancel a booked visit, and new visits patients asked for, answered by admin within 1 business day.",
    [
      "Book a visit a patient asked for, or decline with a reason",
      "Offer times or book one straight away",
      "Confirm a cancellation",
      "Log a request that came by phone",
    ],
    [
      "Open the oldest new request.",
      "Check the suggested times against the therapist's day.",
      "Offer, book or decline with a reason.",
    ],
    "Every change answered, and the family and therapist told automatically.",
  ),
  "/care/operations/missed": g(
    "Cancelled and did not attend",
    "Every visit that didn't happen: the therapist records it, admin follows up with the family and rebooks, holds or closes.",
    [
      "Work the follow-up checklist",
      "Rebook from the therapist's free times",
      "Put on hold or close the referral",
    ],
    [
      "Start with alerts for two in a row.",
      "Call the contact and tick off the to-do list.",
      "Choose rebook, hold or close.",
    ],
    "No missed visit left without a next step.",
  ),
  "/care/operations/close-off": g(
    "Visits to close off",
    "Past visits each therapist hasn't marked as attended, did not attend or cancelled, with the 1, 3 and 5 business-day rules.",
    ["See who is late and by how much", "Send a reminder", "Book catch-up time"],
    [
      "Start with therapists whose lead has been told.",
      "Remind or book catch-up time.",
      "Leave the close-off itself to the therapist.",
    ],
    "Late close-offs followed up without admin touching clinical records.",
  ),
  "/care/operations/app-requests": g(
    "Patient app requests",
    "Contact, address and health changes families send from the patient app; nothing changes in the record until admin approves.",
    [
      "Approve or decline with a reason",
      "Ask the family a question",
      "Send health info to the treating therapist",
    ],
    [
      "Read what the family wrote.",
      "Compare what is on file with what changes.",
      "Approve, ask or decline.",
    ],
    "Records kept current, and therapists told about health changes before the next visit.",
  ),
  "/care/operations/failed-texts": g(
    "Failed texts",
    "Confirmations, reminders and replies that didn't reach the family, and what each one held up.",
    [
      "Fix a wrong number and resend",
      "Update the contact everywhere",
      "Call when texting can't work",
    ],
    [
      "Fix the numbers that need fixing first.",
      "Confirm the new number with the family.",
      "Save and resend.",
    ],
    "Every family reachable again, and held-up requests moving.",
  ),
  "/care/oversight": g(
    "Clinical",
    "What's overdue in clinical work by therapist, and open incidents, for admin to remind, reassign or escalate without doing the clinical work.",
    [
      "Escalate an incident that needs a reportable decision",
      "Remind or escalate overdue work",
      "Reassign overdue tasks",
      "Filter by status, or press a card to see who has that work",
    ],
    [
      "Press Open incidents if any are waiting, and decide those first.",
      "Choose a therapist to see their reports, plans, close-offs and tasks.",
      "Remind, reassign or escalate.",
    ],
    "Overdue clinical work moving, with the clinical lead told when it matters.",
  ),
  "/care/referrals/new": g(
    "Intake",
    "The older address for adding or editing a referral, which now opens Intake.",
    ["Open Intake at the same place"],
    ["Open the page.", "Carry on from Intake."],
    "You are on Intake, where this is done now.",
  ),
  "/care/referrals/email": g(
    "Intake",
    "The older address for checking emails and faxes, which now opens Intake.",
    ["Open Intake at the same place"],
    ["Open the page.", "Carry on from Intake."],
    "You are on Intake, where this is done now.",
  ),
  "/care/referrals/messages": g(
    "Referral messages",
    "The six automatic messages to referrers and families, and what was sent.",
    ["Turn a message on or off", "Change the words", "Check a Not accepted message before it goes"],
    ["Choose a message.", "Edit it and preview it with a real referral.", "Save it."],
    "Referrers and families hear from Medisense at each step.",
  ),
  "/care/referrals/[id]/duplicate": g(
    "Intake",
    "The older address for the duplicate check, which now opens Intake.",
    ["Open Intake at the same place"],
    ["Open the page.", "Carry on from Intake."],
    "You are on Intake, where this is done now.",
  ),
  "/care/referrals/[id]/match": g(
    "Intake",
    "The older address for choosing a therapist, which now opens Intake.",
    ["Open Intake at the same place"],
    ["Open the page.", "Carry on from Intake."],
    "You are on Intake, where this is done now.",
  ),
  "/care/schedule/book": g(
    "Book a visit",
    "The one booking form: who, what and where, when, and who is told, checked against the therapist's day and funding.",
    ["Book, move or rebook a visit", "See the therapist's day with travel", "Choose who is told"],
    [
      "Choose the patient and therapist.",
      "Pick a time that passes the checks.",
      "Book and tell the family.",
    ],
    "A visit in the calendar with the family and therapist told.",
  ),
  "/care/operations/tasks/[id]": g(
    "Task",
    "One operations task: details, checklist, notes and history.",
    ["Work the checklist", "Reassign or escalate", "Resolve with a reason"],
    ["Read the task and its source.", "Complete the checklist.", "Resolve it."],
    "A completed task with a recorded outcome.",
  ),
  "/care/operations/rules/[id]": g(
    "Automation rule",
    "One automation rule: trigger, conditions, actions and run history.",
    ["Read and adjust the rule", "Pause or resume it", "See every run"],
    ["Read what triggers it.", "Adjust conditions if needed.", "Check recent runs."],
    "A rule you understand and trust.",
  ),
  "/care/reports": g(
    "Reports and analytics",
    "Live reports across referrals, scheduling, funding, finance and clinical work.",
    ["Choose a report", "Filter and compare periods", "Save views and schedule exports"],
    ["Pick the report.", "Set filters.", "Save, schedule or export it."],
    "The figures you need, on demand or on a schedule.",
  ),
  "/care/reports/system/[group]": g(
    "System reports",
    "Ready-made tables from the live records, by appointment type, patient, therapist or visit.",
    [
      "Filter by dates, branch, service, therapist and status",
      "Switch reports with the tabs",
      "Download the PDF or Excel file",
    ],
    ["Set the date range and filters.", "Pick the report tab.", "Check the table, then download."],
    "A finished report, the same on screen and in the file, with the download recorded.",
  ),
  "/care/reports/results/[id]": g(
    "Ask Medisense report",
    "A custom visits report from Ask Medisense: the summary, the breakdown and every row, all from one saved result.",
    [
      "Check the filters that were applied",
      "Read the breakdown and every visit",
      "Download the PDF or refresh",
    ],
    ["Check the filters.", "Read the breakdown, then the visits.", "Download the PDF."],
    "A report you can trust: chat, screen and PDF show the same saved result.",
  ),
  "/care/reports/therapists": g(
    "Therapist reports",
    "Choose a therapist to see their caseload, sessions, notes and progress.",
    ["Search by name, discipline or region", "Open one therapist's reports"],
    ["Find the therapist.", "Open their reports.", "Use the tabs as you would for your own."],
    "The right therapist's figures, with every opening recorded.",
  ),
  "/care/reports/therapists/[id]": g(
    "One therapist's reports",
    "The same reports the therapist sees: caseload, sessions, clinical work and time.",
    ["Read the overview", "Open any patient's summary", "Filter by period or patient"],
    ["Start on Overview.", "Open a tab for detail.", "Open a patient for their summary."],
    "A clear view of one therapist's work. Opening it is recorded.",
  ),
  "/therapist/reports": g(
    "My reports",
    "Your own figures: visits, documentation timeliness and outcomes.",
    ["See your trends", "Filter by period"],
    ["Pick the period.", "Read each chart."],
    "A clear view of your own practice.",
  ),
  "/therapist/patients": g(
    "Patients",
    "Everyone on your caseload, ordered by when you next see them.",
    [
      "See who you're seeing this week and who has no visit booked",
      "Spot patients with a note, task or assessment still open",
      "Open a patient to see everything about their care in one place",
    ],
    [
      "Use the filters to find who needs something.",
      "Open a patient from their row.",
      "Message them straight from the list.",
    ],
    "Every patient seen on time, with nothing left open.",
  ),
  "/therapist/home": g(
    "Today",
    "Where your day starts: the next visit, today's visits and one list of what needs doing.",
    [
      "Start or join your next visit in one click",
      "See all of today's visits",
      "Work through notes, tasks and alerts, most urgent first",
    ],
    [
      "Start the next visit from the Up next card.",
      "After each visit, finish its note from the To do list.",
      "Clear the rest of the list, top to bottom.",
    ],
    "Your day done with nothing left on the list.",
  ),
  "/therapist/workspace": g(
    "My workspace",
    "Your working day: today's visits, notes to sign, tasks, messages and AI help.",
    ["Start today's visits", "Sign outstanding notes", "Clear tasks and read messages"],
    ["Check the next visit.", "After visits, sign notes.", "Clear tasks before you finish."],
    "Your day done with nothing outstanding.",
  ),
  "/therapist/tasks": g(
    "My tasks",
    "Tasks routed to you by rules and colleagues: documentation, follow-ups, reviews and care coordination.",
    [
      "See your open, due-today and overdue tasks",
      "Filter by category and priority",
      "Open a task to work it",
    ],
    [
      "Start with overdue and urgent tasks.",
      "Open each task and complete its checklist.",
      "Resolve it with an outcome.",
    ],
    "Your task list clear, with every outcome recorded.",
  ),
  "/therapist/tasks/[id]": g(
    "My task",
    "One task assigned to you, with its checklist and history.",
    ["Work the checklist", "Add a note", "Complete it"],
    ["Read the task.", "Do the checklist.", "Mark it complete."],
    "A finished task with its outcome recorded.",
  ),

  /* ------------------------------------------------------------------ live care: clinical (modules 11 to 15) */
  "/care/records": g(
    "Clinical work",
    "Every patient's clinical side in one place: records, assessments, treatment plans, and progress and reports.",
    [
      "Clinical records: open a record, or request access to a locked one",
      "Assessments and treatment plans: follow each from request to signed",
      "Progress and reports: outcomes, report deadlines and approvals",
    ],
    [
      "Search for the participant.",
      "Open the record.",
      "Request access with a purpose if it's locked.",
    ],
    "The record you're allowed to see, with every view audited.",
  ),
  "/care/records/[id]": g(
    "Clinical record",
    "One participant's clinical record: courses of care, history, conditions, medicines, risks and consents.",
    [
      "Review history and conditions",
      "Check risks and the safe-visit plan",
      "Flag items for Clinical Lead review",
    ],
    ["Read alerts first.", "Review the section you need.", "Flag anything that needs review."],
    "A reviewed, current clinical record.",
  ),
  "/therapist/records": g(
    "Clinical work",
    "Your patients' clinical side in one place: records, assessments and treatment plans.",
    [
      "Clinical records: find a record, sign drafts, review items",
      "Assessments: start, continue and sign",
      "Treatment plans: write, review and share with the patient",
    ],
    ["Pick a tab.", "Open the patient or the item you need."],
    "Your patients' records, assessments and plans kept current.",
  ),
  "/therapist/records/[id]": g(
    "Clinical record",
    "Your patient's clinical record: history, conditions, medicines, risks, consents and entries.",
    [
      "Add and sign entries",
      "Record conditions and medicines with their source",
      "Add addenda to signed entries",
    ],
    ["Check alerts.", "Add or update entries.", "Sign; signed entries change only by addendum."],
    "An accurate record with reported and confirmed information kept apart.",
  ),
  "/care/assessments": g(
    "Assessments",
    "Every assessment from request to signed report.",
    [
      "Filter by status, discipline, location and clinician",
      "See status mix and open work",
      "Open an assessment",
    ],
    ["Check co-sign and overdue items.", "Open the assessment.", "Review or co-sign."],
    "Assessments moving to signed reports on time.",
  ),
  "/care/assessments/[id]": g(
    "Assessment",
    "One assessment: plan, findings, measures, evidence, report, approval and history.",
    [
      "Review findings and scores",
      "Co-sign psychology and supervised work",
      "See what blocks signing",
    ],
    ["Read the overview.", "Check the report.", "Co-sign or return it."],
    "A reviewed assessment, co-signed where policy requires.",
  ),
  "/therapist/assessments": g(
    "My assessments",
    "Your assessments from request to signed report.",
    ["Filter and open assessments", "See what's due this week"],
    ["Open the next assessment.", "Record findings.", "Sign the report."],
    "Your assessments completed and signed.",
  ),
  "/therapist/assessments/[id]": g(
    "Assessment workspace",
    "Four steps: check in and consent, assess, check findings, then notes and sign-off.",
    [
      "Record consent, including voice recording",
      "Complete each section card",
      "Jump to anything still missing",
      "Write or dictate notes, sign and choose what next",
    ],
    [
      "Check in and press Start assessment.",
      "Fill the section cards.",
      "Resolve what the findings step lists.",
      "Add notes, sign; then plan or book a follow-up.",
    ],
    "A signed assessment and a clear next step for the patient.",
  ),
  "/care/plans": g(
    "Treatment plans",
    "Every treatment plan and course of care still waiting for one.",
    ["Filter by state and discipline", "See reviews due and co-sign work", "Open a plan"],
    ["Check co-sign and overdue reviews.", "Open the plan.", "Co-sign or review."],
    "Plans active, reviewed and co-signed on time.",
  ),
  "/care/plans/[id]": g(
    "Treatment plan",
    "One treatment plan: goals, interventions, progress, sharing and versions.",
    [
      "Review goals and progress",
      "Co-sign psychology and graduate plans",
      "See readiness for booking",
    ],
    ["Read the overview.", "Check goals.", "Co-sign or return it."],
    "A safe plan, ready for delivery.",
  ),
  "/therapist/plans": g(
    "My treatment plans",
    "Your treatment plans, and courses of care waiting for a plan.",
    ["Create a plan for a course of care", "See next reviews", "Open a plan"],
    ["Create plans for new courses of care.", "Open plans with reviews due.", "Record the review."],
    "Every course of care has a current, reviewed plan.",
  ),
  "/therapist/plans/[id]": g(
    "Treatment plan workspace",
    "Build and run a plan: measurable goals, interventions, progress, reviews and sharing.",
    [
      "Write goals with baseline and target; AI can suggest wording",
      "Add interventions linked to goals",
      "Record measurements and reviews",
      "Share an approved subset with the participant",
    ],
    [
      "Fill in plan details.",
      "Add goals and interventions.",
      "Validate and sign to activate.",
      "Record progress and review on the review date.",
    ],
    "An active, measurable plan the participant understands.",
  ),
  "/care/sessions": g(
    "Sessions and notes",
    "Every therapy session across the team, and the clinical note that comes out of each one.",
    [
      "Sessions: attendance, mode, service and delivery verification",
      "Notes: what is late, drafted by AI, flagged or waiting for co-sign",
      "Open a session or a note at your access level",
    ],
    [
      "Check in-progress and missed sessions.",
      "Open sessions needing verification.",
      "Verify delivery (Finance).",
    ],
    "Delivery verified without exposing clinical notes.",
  ),
  "/care/sessions/[id]": g(
    "Session",
    "One session at your role's level: delivery facts, verification and history.",
    ["See times, attendance and follow-ups", "Verify delivery (Finance)", "Read the history"],
    ["Check the delivery facts.", "Record the verification.", "Save; billing reviews it next."],
    "A verified service, ready for the billing review.",
  ),
  "/therapist/sessions": g(
    "My sessions",
    "Your sessions from preparation to signed note.",
    ["Filter by date, attendance and mode", "See notes to sign and sync issues", "Open a session"],
    [
      "Open today's next session.",
      "Work through prepare, check-in and activities.",
      "End it and sign the note.",
    ],
    "Every session delivered and documented.",
  ),
  "/therapist/sessions/[id]": g(
    "Session workspace",
    "Run a visit end to end: prepare, check in safely, record activities, write the note and hand over.",
    [
      "Confirm the pre-visit checklist and attendees",
      "Check in with identity and location",
      "Record activities with units and source",
      "Draft the note with AI, verify and sign",
    ],
    [
      "Prepare: confirm the checklist.",
      "Check in; stop if unsafe.",
      "Record activities.",
      "End the session, then write and sign the note.",
    ],
    "A safe, documented visit with follow-up tasks created.",
  ),
  "/care/documentation": g(
    "Documentation",
    "Documentation status across the team: drafts, reviews, co-sign and overdue notes. Content stays with authorised clinicians.",
    [
      "Filter by status, type, discipline and priority",
      "See overdue and co-sign work",
      "Open a note at your access level",
    ],
    [
      "Check overdue and escalated notes.",
      "Open notes awaiting your co-sign.",
      "Approve or request changes.",
    ],
    "Documentation complete and supervised on time.",
  ),
  "/care/documentation/[id]": g(
    "Clinical note",
    "One clinical note at your role's level: status, timeline and, for supervisors, the content to co-sign.",
    ["Review the note and its sources", "Approve or request changes", "See the audit timeline"],
    [
      "Read the note.",
      "Check its sources and warnings.",
      "Approve, or request changes with a reason.",
    ],
    "A co-signed note, or a clear correction task for the author.",
  ),
  "/therapist/documentation": g(
    "Notes",
    "Your notes from capture to signature, with AI help that you verify.",
    [
      "See which notes are late and which are waiting to be finished",
      "Start a new note from a visit",
      "Open a note to check the AI draft, finish it and sign",
    ],
    [
      "Start a note from the visit you just finished.",
      "Capture, then draft with AI or write it yourself.",
      "Review, verify and sign.",
    ],
    "Notes signed on time with nothing unverified.",
  ),
  "/therapist/documentation/[id]": g(
    "Note workspace",
    "Capture, draft, verify and sign one clinical note.",
    [
      "Type or dictate; correct the transcript",
      "Choose sources and generate an AI draft",
      "Accept, edit or reject each section",
      "Resolve warnings, confirm review and sign",
    ],
    [
      "Capture what happened.",
      "Choose sources and generate the draft.",
      "Review every section and resolve warnings.",
      "Confirm you verified it, then sign.",
    ],
    "A signed, traceable note; supervised notes go to the supervisor.",
  ),

  "/therapist/ai": g(
    "AI assistants",
    "AI help for your caseload: home coach, pre-visit check-ins, concerns, insights, care-team coordination and a clinical copilot.",
    [
      "Review concerns, check-ins and home-coach reports from patients and caregivers",
      "Draft coach guidance from a published home activity, then approve and publish it",
      "See documented goal trends, record your interpretation and share a summary",
    ],
    [
      "Open the inbox and work the safety concerns first.",
      "Pick a patient and use Coach, Insights, Care team or Copilot.",
      "Approve, edit or reject every AI draft before anything reaches the patient.",
    ],
    "Patient-reported updates reviewed, with every AI output checked by you.",
  ),
  "/therapist/progress": g(
    "Progress and reports",
    "Your caseload, sessions, notes and progress at a glance, with your clinical reports one tap away.",
    [
      "See which goals are improving and which reviews are due",
      "Open a course of care to record outcomes or reassess",
      "Work your report centre and see what's with a reviewer",
    ],
    [
      "Start with overdue reviews and reports.",
      "Open the course of care and record today's measure.",
      "Draft, check and sign the report, then release it.",
    ],
    "Every course of care measured and reported on time.",
  ),
  "/therapist/progress/[episode]": g(
    "Course of care progress",
    "One course of care: goals against baseline and target, observations, reassessments, reports and discharge.",
    [
      "Record an observation with method, unit, source and setting",
      "Reassess over one or more visits and sign the outcome",
      "Revise a goal target with a reason",
      "Request a report or discharge the course of care",
    ],
    [
      "Check each goal's trend; 'Not calculable' explains why.",
      "Record new measures; drafts don't count toward progress.",
      "Start a reassessment when a review is due and finalise it.",
      "Request the report or sign the discharge.",
    ],
    "Progress you can trust, and a clear next step for the participant.",
  ),
  "/therapist/progress/reports/[id]": g(
    "Report composer",
    "Write a clinical report from verified evidence, check it, sign it and release it to authorised recipients.",
    [
      "Draft with AI from verified evidence only",
      "Accept, edit or reject each section",
      "Resolve data-quality checks and document limitations",
      "Sign, then release with authority and consent checks",
    ],
    [
      "Draft or write each section.",
      "Resolve every data check.",
      "Confirm the review checklist and sign.",
      "Release the signed version to the right person.",
    ],
    "A signed, traceable report in the right hands; amendments become a new version.",
  ),
  "/care/progress": g(
    "Progress and reports",
    "Team-wide course of care progress, report deadlines and the clinical approval queue.",
    [
      "See overdue reviews and reports by owner",
      "Open the approval queue to co-sign",
      "Track releases without seeing restricted content",
    ],
    ["Check reports due and overdue.", "Open the approval queue.", "Co-sign or request changes."],
    "Reports delivered on time with governance applied.",
  ),
  "/care/progress/[episode]": g(
    "Course of care progress (care team)",
    "One course of care's progress at your access level: goals, reports and discharge status.",
    ["Review goal progress and observations (clinical leads)", "See report and discharge status"],
    [
      "Check goal progress.",
      "Open the latest report.",
      "Follow up on discharge or overdue reviews.",
    ],
    "A clear view of where the course of care stands.",
  ),
  "/care/progress/reports/[id]": g(
    "Clinical report",
    "Review a clinical report: co-sign it, return it for changes, or track its release.",
    [
      "Read the report and its evidence",
      "Approve and co-sign, or request changes",
      "See releases and the audit",
    ],
    [
      "Read the sections against the evidence.",
      "Check the data-quality findings.",
      "Co-sign or return it with a reason.",
    ],
    "A governed report, ready to release.",
  ),
  "/therapist/coordination": g(
    "Tasks",
    "Every task, handover, referral, supervision request and booking request you own, with a due date and an owner.",
    [
      "See your tasks, team tasks, overdue and waiting work",
      "Accept or reject AI-suggested tasks",
      "See the care team for each participant",
      "Create a task for someone with access to the record",
    ],
    [
      "Start with overdue and urgent tasks.",
      "Open a task and use Take action for the next step.",
      "Accept or reject AI suggestions.",
      "Before you finish, hand over or defer anything open.",
    ],
    "Nothing falls through the cracks: every task has an owner and an outcome.",
  ),
  "/therapist/coordination/[id]": g(
    "Task",
    "One task: instructions, the steps for its category, checklist, comments and full history.",
    [
      "Record contact attempts, send booking requests or hand over",
      "Move it through allowed statuses",
      "Reassign only to people with access",
      "Escalate to the Clinical Lead or cancel with a reason",
    ],
    [
      "Read the instructions and source.",
      "Do the category steps (contact, handover, booking).",
      "Record the outcome and complete it.",
    ],
    "A finished task with its outcome recorded; completing it never signs a clinical note.",
  ),
  "/care/coordination": g(
    "Tasks",
    "Team-wide tasks for supervisors and admin: overdue and waiting work, reviews and requests.",
    [
      "Find overdue or unassigned work",
      "Decide supervision reviews",
      "Answer booking and admin requests",
    ],
    [
      "Check overdue and waiting tasks.",
      "Open the supervision tab and decide reviews.",
      "Respond to admin and booking requests.",
    ],
    "Work flowing between clinicians and admin with nothing left waiting.",
  ),
  "/care/coordination/[id]": g(
    "Task (care team)",
    "A task at your access level: approve reviews, respond to requests, or see its status.",
    [
      "Approve or return a supervision review",
      "Respond to a booking request",
      "See status without restricted detail",
    ],
    ["Read the task.", "Take the decision or response.", "Check the history."],
    "Decisions recorded and the owner notified.",
  ),
  /* ------------------------------------------------------------------ live care: communication and self */
  "/messages": g(
    "Messages",
    "Secure conversations with patients, families and the care team.",
    ["Read and reply to conversations", "Start a new conversation"],
    ["Open unread conversations first.", "Reply or hand over to the right person."],
    "Nobody left waiting for a reply.",
  ),
  "/profile": g(
    "My profile",
    "Your account details, registration and checks and preferences.",
    ["Update your details", "Check registration and checks", "Change preferences"],
    ["Review your details.", "Update what's changed.", "Save."],
    "An up-to-date profile.",
  ),
  "/telehealth/recordings": g(
    "Recordings",
    "Telehealth recordings you are authorised to see, with consent and access logs.",
    [
      "Find a recording by participant or date",
      "Play with a recorded purpose",
      "See the access log",
    ],
    ["Find the recording.", "State your purpose to play it.", "Close it; access is logged."],
    "Authorised review of recordings with every access logged.",
  ),
  "/telehealth/room/[visitId]": g(
    "Video room",
    "The secure video visit: waiting room, consent, recording controls and call events.",
    [
      "Admit the participant after identity checks",
      "Record only with consent",
      "End the call and go to the note",
    ],
    [
      "Check suitability and consent.",
      "Admit the participant.",
      "Start recording only if consented.",
      "End the call.",
    ],
    "A completed video visit with its consent and events recorded.",
  ),

  /* ------------------------------------------------------------------ standalone pages */
  "/login": g(
    "Sign in",
    "Sign in to Medisense with your work account, or as a patient with your email and password.",
    ["Sign in as staff or as a patient", "Use your MRN if you haven't been given a password yet"],
    ["Enter your email.", "Enter your password.", "Sign in."],
    "You land on your own home screen.",
  ),
  "/register": g(
    "Create an account",
    "Create your own Medisense account, then request therapy or add a family member.",
    ["Create an account if you are 18 or over", "Request therapy once you are signed in"],
    ["Enter your details.", "Choose a password.", "Create the account and send a request."],
    "An account you can use to ask for care and follow your requests.",
  ),
  "/guest": g(
    "Continue as a guest",
    "What anyone can do without an account.",
    ["Refer someone", "Open a video visit link", "Ask us to call you"],
    ["Choose what you need.", "For a call, leave your name and phone number."],
    "The referral or call request reaches the admin team.",
  ),
  "/refer": g(
    "Make a referral",
    "A public form for referrers and families to refer someone to Medisense.",
    ["Enter who you are referring and why", "Attach documents", "Get a reference number"],
    ["Fill in each step.", "Attach what you have.", "Submit it. We contact the person."],
    "A referral received by the intake team.",
  ),
  "/refer/app": g(
    "Referral form",
    "The step-by-step form for a referral, for therapy for yourself, or for a family member.",
    ["Enter who needs care and which services", "Upload documents with a referral"],
    ["Complete each step. The starred answers are needed.", "Review and submit."],
    "A sent referral with a reference number, or a request you can follow in My requests.",
  ),
  "/refer/track/[token]": g(
    "Old referral link",
    "Referral progress isn't shown to whoever sent the referral, to protect the person's privacy.",
    ["See who to phone about a referral"],
    ["Read the note.", "Phone us if you need to add something."],
    "You know who to phone about the referral.",
  ),
  "/checkin/[token]": g(
    "Pre-visit check-in by link",
    "A secure, visit-specific link for answering the pre-visit check-in without an app account.",
    [
      "Confirm the participant's date of birth before anything shows",
      "Answer the core and template questions for the visit",
    ],
    ["Enter the date of birth.", "Answer the questions and send them to the care team."],
    "The therapist gets the answers before the visit.",
  ),
  "/care/ai-agent": g(
    "Work agent",
    "The admin AI work agent: a daily briefing, 32 features across intake, allocation, scheduling, funding, billing and operations, with every change shown as a proposal a person confirms.",
    [
      "Read today's briefing in the order the operations SOP sets",
      "Ask a question or pick one of the 32 features",
      "Confirm or cancel each proposed task, message or assignment",
      "Check the run history for what was proposed, done, declined, failed or already done",
    ],
    [
      "Start with safety escalations and overdue tasks.",
      "Check the sources and facts before confirming a proposal.",
    ],
    "Admin work found and queued in minutes, with people approving every change.",
  ),
  "/care/policies": g(
    "Policies",
    "The approved policies Ask Medisense quotes: each with versions, effective dates and who it is for. Drafts are never quoted until someone other than the author approves them.",
    [
      "Read each policy and its versions",
      "Test a question to see which sections would be quoted",
      "Add a policy, approve a draft or retire an old one",
    ],
    ["Test a question before relying on the answer.", "Change a policy by adding a new version."],
    "Answers that quote your own approved policies, with the version and section, or say plainly when none applies.",
  ),
  "/care/reports/sample": g(
    "Sample report",
    "A blank occupational therapy assessment report, laid out as the printed page: the Medisense logo and practice details, the confidential heading, the participant details table, the notes and the Reason for Referral section. Items in red are prompts to remove before the report is shared.",
    [
      "Read how an assessment report is laid out",
      "See which details go in the table at the top",
      "Print the template",
    ],
    ["Remove everything in red before sharing.", "Write each section as plain paragraphs."],
    "A ready layout for an occupational therapy assessment report.",
  ),
  "/care/system-stats": g(
    "System stats",
    "Every number in Medisense for the days you pick, section by section: visits and where they happened, patients, sessions and notes, assessments and plans, funding and billing, staff and HR, tasks and messages. Each section ends with what is waiting right now, so the audit shows what to act on as well as what happened.",
    [
      "Pick the days at the top: today, yesterday, this week, this month or your own dates",
      "Jump to any section from the bar under the headline",
      "See visits by day, by place and by what they were for",
      "Read what needs action now, most urgent first",
    ],
    [
      "Pick This month to see the whole month at once.",
      "Click a place in the ring to see those visits.",
      "Start with Needs action now at the bottom.",
    ],
    "Every figure in the system on one page, with what needs doing next.",
  ),
  "/care/system-audit": g(
    "Compare dates",
    "Two periods side by side: earlier on the left, new on the right, with a line down the middle. Every figure in Medisense is shown for both, with what got better or worse, the top therapist and therapy, and the patient who asked the most. Either side can be any dates, even of different lengths.",
    [
      "Pick the new period at the top, then the earlier one on the left",
      "Read the summary: how many figures got better, worse or stayed the same",
      "Compare each section line by line",
      "Download the comparison as a PDF",
    ],
    [
      "Use Just before, Last week or Last month for a quick earlier period.",
      "Point at the green or red bar to see each figure.",
      "Open the tabs for every session, new patients and who needs a therapist.",
    ],
    "A clear before and after for the whole service.",
  ),
  "/care/daily-audit": g(
    "Daily audit",
    "Every day at the time you set (6 am to start) Medisense reviews yesterday: how each therapy's visits ended, new referrals, notes signed, and ten areas of the care journey checked by rules. It compares with the last report, so you see what is new, what got worse and what was fixed. AI writes only the short summary.",
    [
      "Read the summary and yesterday's numbers",
      "See how each therapy's visits ended",
      "Open an item to give it an owner or a task",
      "View or download the report as a PDF",
    ],
    [
      "Start with Do these first.",
      "Open an item, then Make a task or I'm on it.",
      "Ask about this report for a quick explanation.",
    ],
    "One page each morning that says how yesterday went and who does what today.",
  ),
  "/care/daily-audit/areas": g(
    "Areas checked",
    "The ten parts of the care journey the daily report covers, from referrals to billing. Each card says whether its rules all ran (Checked), only some did (Partly checked) or none did (Not checked), and what it found.",
    [
      "See which areas need attention",
      "Check which rules ran in each area",
      "Jump to an area's items in the to-do list",
    ],
    ["Filter to Need attention.", "Open See items to follow up on a card."],
    "Confidence that every part of the journey was looked at, and honesty where it wasn't.",
  ),
  "/care/daily-audit/actions": g(
    "To-do list",
    "Everything the daily report found, most urgent first. Each item says what is wrong, its area, how it changed since the last report, who owns it and when it is due.",
    [
      "Filter by priority, area, change or owner",
      "Give an item an owner and a due date",
      "Make one task per item for the right team",
      "Mark it as seen, or no action needed with a reason",
    ],
    ["Filter to Urgent.", "Open an item and choose an action.", "Fix it at the record."],
    "Every problem has an owner, and tomorrow's report keeps the same owner and task.",
  ),
  "/care/daily-audit/history": g(
    "Report history",
    "Every daily report kept exactly as it was made, with a small trend of open items day by day. A report made again the same day is a new revision; the first is never overwritten.",
    ["Open any earlier report", "Compare two reports area by area"],
    ["Tick two reports.", "Press Compare these two."],
    "A record of how operations improved over time.",
  ),
  "/care/daily-audit/settings": g(
    "Report settings",
    "Who gets the morning message, which areas are in the report, how many days each priority gives people to act, and a link to the rules behind the checks.",
    [
      "Choose the roles that get the morning message",
      "Turn areas on or off",
      "Set the days to act for each priority",
      "Manage the rules",
    ],
    ["Change a setting.", "Press Save settings."],
    "The report fits how your team works, and every change is versioned.",
  ),
  "/care/audits": g(
    "Live check",
    "What needs attention right now. Every day with the daily report, and whenever you press Check now, Medisense looks through its records for work that has slipped: unsigned notes, visits with no outcome, expiring registration and checks, patients waiting, stuck referrals, unpaid invoices and late tasks. The Daily report covers yesterday; this page is today.",
    [
      "See everything that needs attention, most urgent first",
      "Tap a check to see only its list",
      "Open an item to fix it in its record",
    ],
    ["Start with the Urgent items.", "Press Check now after fixing a few to see them clear."],
    "Slipped work is caught every morning, before it becomes a complaint or lost revenue.",
  ),
  "/care/referrals/automation": g(
    "Intake rules",
    "Rules match waiting services to a therapist: low-risk services only, a first visit within the days you set, and a minimum match score. Preview first, then send the requests; anything the rules leave alone shows why.",
    [
      "Preview what the rules would do",
      "Send therapist requests for the services you tick",
      "Review the exceptions and why each wasn't assigned",
    ],
    [
      "Preview after changing a rule, then save it.",
      "Mark exceptions reviewed once someone owns them.",
    ],
    "Waiting patients matched in minutes, with people deciding every exception.",
  ),
  "/therapist/patients/[id]/review": g(
    "Progress review",
    "An Occupational Therapy progress review (pilot) built from signed records. AI drafts it from the evidence and cites each item; you check, edit and sign. Signed versions are locked.",
    [
      "Read the evidence on the right",
      "Draft with AI or write it yourself",
      "Edit, then sign; amend later as a new version",
    ],
    ["Click a citation to see the evidence behind it.", "Change goals on the plan, not here."],
    "A review in minutes that you can stand behind: every line traceable to the record.",
  ),
  "/care/ai-oversight": g(
    "AI oversight",
    "Counts-only oversight of the AI assistants for admins: usage, flags, consent and escalations without clinical text.",
    [
      "See check-in, coach, concern and insight counts by status",
      "Track flagged AI answers and patients who turned AI off",
      "Watch safety escalations and who reviewed them",
    ],
    [
      "Check flagged answers and open escalations first.",
      "Follow up with the clinical lead where reviews are late.",
    ],
    "Assurance that AI is used safely, without exposing private content.",
  ),
  "/care/users": g(
    "Users and roles",
    "Every staff login in one place, for Super Admins: office staff and therapists. Create users, decide what each person is responsible for, reset passwords and deactivate people who leave. Patients sign in with their email and MRN and are managed from their record.",
    [
      "Create a user with a temporary password shown once",
      "Choose responsibilities and preview the exact menu they'll see",
      "Reset a password, or deactivate and reactivate an account",
      "See who has never signed in or still has to set a password",
      "Choose what each role can do, area by area, and who has it",
    ],
    [
      "To change access, open Roles & permissions, choose a role and pick None, Some or Full for each area.",
      "Check the list of changes, then save. Nothing changes until you do.",
      "Pass the temporary password on in person or by phone; they choose their own at first sign-in.",
      "Deactivate leavers straight away: they're signed out on every device.",
    ],
    "The right people get in with the right access, and nobody keeps access after they leave.",
  ),
  "/join/[token]": g(
    "Join a video visit",
    "Join a telehealth visit from a secure link without an account.",
    ["Check your camera and microphone", "Confirm who you are", "Wait to be admitted"],
    [
      "Allow camera and microphone.",
      "Confirm your identity.",
      "Wait for the clinician to admit you.",
    ],
    "You're in the video visit.",
  ),
  "/appointment/[token]": g(
    "Your appointment",
    "Confirm an appointment or ask for a change, from a secure link.",
    ["Confirm you'll attend", "Ask for a different time"],
    ["Check the date and time.", "Confirm or request a change."],
    "The team knows whether you'll be there.",
  ),
  "/agreement/[token]": g(
    "Service agreement",
    "Read and sign a service agreement from a secure link.",
    ["Read the supports and costs", "Sign or ask a question"],
    ["Read the agreement.", "Sign it if it's right, or ask a question."],
    "A signed agreement so services can start.",
  ),
  "/upload/[token]": g(
    "Upload documents",
    "Send documents the team asked for, from a secure link.",
    ["Upload files", "Add a note"],
    ["Choose the files.", "Upload them."],
    "The team has the documents they need.",
  ),
  "/contact/[token]": g(
    "Update contact details",
    "Confirm or update contact details from a secure link.",
    ["Check your details", "Update anything that's changed"],
    ["Review your details.", "Save changes."],
    "The team can reach you.",
  ),
  "/mobile/therapist": g(
    "Therapist app",
    "The clinician's own app for the road: today's visits, briefings, check-in and check-out, notes drafted from dictation, new patient requests, tasks and messages.",
    [
      "See today's visits with precautions, goals and the last visit",
      "Check in and out; the actual times are recorded",
      "Dictate rough notes, review the AI draft, add your assessment and sign",
      "Accept or decline new patients",
      "Work through tasks and message patients",
    ],
    [
      "Sign in with your work email.",
      "Open the next visit from Today and check in when you arrive.",
      "After checking out, write and sign the note from Notes to write.",
    ],
    "Everything a visit needs, on the phone, and the note is signed before you reach the car.",
  ),
  "/patient/[view]": g(
    "Patient portal",
    "The patient's own portal on the web: visits, care, messages, family and account, from the same records as the patient app.",
    [
      "See your next visit, this week's practice and how your goals are going on Home",
      "Request a visit, ask to change one, or cancel it",
      "Join a video visit from Home or Visits when it opens",
      "Find your plan, documents and therapy requests together under Care",
      "Open History under Care for earlier therapies, plans, visits and how each goal ended",
      "Open your menu, top right, to switch to a family member or change your details",
    ],
    [
      "Sign in on the website.",
      "Start on Home: work through what needs your attention.",
      "Use the menu across the top for everything else. On a phone it is along the bottom.",
    ],
    "Your care, on a bigger screen, with the same information as your phone.",
  ),
  "/mobile/patient": g(
    "Patient app",
    "The patient's own app: what needs attention, visits, the shared plan, check-ins, family, profile, funding and documents.",
    [
      "See what needs your attention on Home",
      "Request, change or cancel visits, with a checklist before each",
      "Read and acknowledge your plan, log home activities and complete check-ins",
      "Send new contact details, health changes and corrections",
      "View documents your clinician released, and upload your own",
    ],
    [
      "Sign in with your email, using a password or a code sent to it.",
      "Work through the items on Home.",
      "Use Visits, My care and Me for everything else; changes that need staff go to them as requests.",
    ],
    "You manage your own care in a few taps, and staff see exactly what you asked for.",
  ),
  "/care/patient-requests": g(
    "Patient requests",
    "Identity and health-record corrections patients asked for in their app, waiting for a decision.",
    [
      "Approve a legal name or date-of-birth change",
      "Reject with a reason the patient sees",
      "Review past decisions",
    ],
    [
      "Open Waiting for review.",
      "Check the change against ID or the record.",
      "Approve, or reject with a reason.",
    ],
    "Patient records stay accurate, and every change has a named decision.",
  ),
  "/assistant": g(
    "Ask Medisense AI",
    "The whole assistant on its own page: questions about your records and the booking agent.",
    [
      "Ask about patients, the team or the schedule",
      "Book with the booking agent",
      "Book someone new",
    ],
    [
      "Ask a question in your own words, or pick a guide.",
      "Open Booking agent; choose Existing patient or New to Medisense.",
      "Check the proposal or the time, then confirm.",
    ],
    "Answers from your own records, and bookings made only after a person confirms.",
  ),
  "/mobile/staff": g(
    "Admin app",
    "The practice in your pocket: today's briefing, the team's schedule, quick bookings and the AI agents.",
    ["Read today's briefing", "Book someone new", "Ask AI or the booking agent"],
    [
      "Check the briefing and your tasks.",
      "Book a caller with a name and phone.",
      "Ask a question or let the booking agent propose a booking you confirm.",
    ],
    "The practice runs from anywhere, with the same records and access as the portal.",
  ),
  "/mobile/family": g(
    "Family app",
    "The family's phone app: visits, shared summaries and messages.",
    ["See upcoming visits", "Read shared summaries", "Message the team"],
    ["Check the next visit.", "Read updates.", "Message if you need to."],
    "Families informed and involved.",
  ),
};

/** The guide for a URL path: exact match first, then the route pattern with dynamic segments. */
export function guideFor(pathname: string): PageGuide | null {
  const path = pathname.split("?")[0]?.replace(/\/$/, "") || "/";
  if (guides[path]) return guides[path];
  const parts = path.split("/");
  for (const [pattern, guide] of Object.entries(guides)) {
    const p = pattern.split("/");
    if (p.length !== parts.length) continue;
    if (p.every((seg, i) => seg === parts[i] || (seg.startsWith("[") && seg.endsWith("]"))))
      return guide;
  }
  return null;
}
