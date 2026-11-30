"""
The narration for the Medisense product tour (about seven minutes): one line of voice per scene,
and the caption shown with it. Voices are made offline with the Windows speech engine
(promo_voice.py).
"""

SCENES = [
    ("intro", "Medisense product tour",
     "This is Medisense, the clinical operations platform for allied health. "
     "Over the next few minutes, we'll walk through the whole system: referrals, scheduling, "
     "sessions and notes, funding and billing, reporting, and the A.I. that supports every team, "
     "with people making every decision."),
    ("welcome", "A home page for every role",
     "Every person lands on their own home page, with a greeting for the time of day, today's date, "
     "and the two shortcuts they use most. The Super Admin can book a visit or open the reports "
     "in one click."),
    ("visits", "Appointments and visits, live",
     "Right below, the dashboard counts every appointment from live records: total visits, "
     "patients visited, home visits, telehealth, school, daycare, day program and community visits. "
     "Switch between today, this week and this month, and each figure is compared with the period before."),
    ("dash_tabs", "The dashboard, in tabs",
     "The rest of the dashboard is organised in tabs, so nothing is buried in a long page. "
     "Team and caseload shows clinician status and the patients to review, "
     "and Notes and reminders shows recent A.I. notes and automated reminders."),
    ("ask", "Ask Medisense: AI answers from your records",
     "Ask Medisense is the built-in A.I. assistant. Ask a question in plain English, "
     "and it answers from your own records, with the sources it used. "
     "It never makes changes on its own."),
    ("patients", "Every patient, from referral to care",
     "The patients page lists every patient from referral to active care. "
     "Each card is a filter: click Needs a therapist, and the list shows exactly those patients. "
     "Every patient has their own M.R.N., so anyone can be found in seconds."),
    ("referrals", "Referrals and patient requests",
     "Referrals arrive from the public referral form, and the A.I. reads attached documents "
     "and flags missing information. Patient requests from the app, such as a change of address, "
     "wait here for the office to approve."),
    ("therapists", "Therapists and eligibility",
     "The therapists page shows every clinician, their therapy type, region and credentials, "
     "and whether they are eligible for service. A therapist with an expired check "
     "can't be booked until it's renewed."),
    ("calendar", "AI-assisted scheduling",
     "The scheduling calendar shows every clinician's day on one timeline, ten at a time, "
     "busiest first. In A.I. assisted mode, Medisense suggests the best therapist "
     "by therapy type, region, credentials and capacity, and a person confirms."),
    ("month", "Day, week and month",
     "Switch to week or month to see the bigger picture. Each day shows how many visits are booked, "
     "flags any exceptions, and opens the day in one click."),
    ("resources", "Resources and leave",
     "Resources and leave shows each clinician's free time across the week. "
     "Off roster days are marked in red, and approved leave removes free time "
     "and flags booked visits for reassignment. Past dates can't be chosen."),
    ("reminders", "Reminders with full visit details",
     "Reminders are queued automatically before every visit, by S.M.S. or email. "
     "Each row shows the patient, the therapist, the appointment and the visit type, "
     "and every message uses an approved template with no clinical detail."),
    ("exceptions", "Exceptions and audit",
     "Exceptions brings every problem into one list: clashes, clinicians on leave, "
     "risk precautions and funding that isn't verified yet. Each one can be resolved, "
     "and every change is kept in the scheduling audit."),
    ("sessions", "Sessions across the team",
     "The sessions page follows every visit: who attended, which notes are still to sign, "
     "and what's waiting for finance. Filters for date, attendance, mode and therapy type "
     "narrow the list in a click."),
    ("notes", "AI drafts the note, the therapist signs",
     "After each visit, A.I. drafts the clinical note from the therapist's dictation. "
     "The therapist reviews it, edits it and signs it. Overdue notes are flagged after "
     "forty eight hours, and nothing becomes final without a person."),
    ("recordings", "Telehealth recordings, with consent",
     "Telehealth visits can be recorded only with consent. Each recording keeps its transcript "
     "and an access log, and access can be restricted, or the recording deleted, by policy."),
    ("clinical", "Clinical records by therapy type",
     "The clinical page brings every record together: active courses of care, "
     "history to review, high risk patients and drafts to sign, grouped by therapy type."),
    ("therapist_today", "The therapist's day",
     "Therapists get their own workspace. Today shows their visits, the notes to finish, "
     "tasks and alerts, with the most urgent at the top, and the next visit one tap away."),
    ("therapist_ai", "AI assistants for every therapist",
     "Their A.I. assistants handle pre-visit check-ins, a home coach for exercises, "
     "insights on how each goal is going, and a clinical copilot. "
     "Every suggestion waits for the therapist's review."),
    ("operations", "Work and approvals",
     "Work and approvals is the office's to-do list: decisions, overdue tasks and today's work, "
     "routed to the right team automatically by rules, and escalated when they run late."),
    ("agent", "The work agent: proposals you confirm",
     "The work agent starts each day with a briefing from live records, and answers questions "
     "like which invoices are overdue. It drafts actions as proposals, and nothing happens "
     "until someone confirms."),
    ("messages", "Messages with everyone",
     "Messages connects the office with therapists and patients. Filter by staff, therapists "
     "or patients, and start a conversation with anyone in one click."),
    ("funding", "Funding and agreements",
     "Funding and agreements tracks every participant's plan, the evidence on file, "
     "service agreements and plans ending soon, so no visit is booked without funding."),
    ("billing", "Delivered visits to paid invoices",
     "Delivered visits flow straight into billing: invoices, claims and payments, "
     "matched to the bank. Finance sees what's outstanding and overdue, and never sees clinical notes."),
    ("hr", "People and HR",
     "People and HR keeps credentials and compliance up to date, with leave, timesheets "
     "and pay rates in the same place, and renewal requests sent in a click."),
    ("reports", "Reporting for any period",
     "Reporting shows the whole service for any period and any branch: visits over time, "
     "visit status, appointment types and therapy services, all compared with the period before."),
    ("report_table", "Appointment type reports",
     "Each report opens as a full table to search, sort and download as P.D.F. or Excel. "
     "The appointment type report breaks visits down by home, telehealth, school and more."),
    ("report_therapy", "Therapy service reports",
     "The therapy service report shows every therapy type with its visits by mode, "
     "so leaders can see exactly where care is delivered."),
    ("users", "User control and roles",
     "User control lets the Super Admin create users, assign roles and see exactly "
     "which pages each role opens. Narrow roles like Scheduler, Messaging or Reports Viewer "
     "give each person only what they need."),
    ("oversight", "AI drafts and suggests. People decide.",
     "A.I. oversight lets the Super Admin turn A.I. on or off for everyone, and see how it is used, "
     "what patients turned off, and every safety escalation. A.I. drafts and suggests. People decide."),
    ("apps", "Mobile apps for every role",
     "Every web feature is also in the mobile apps: an admin app for the office, "
     "a therapist app for the day on the road, and a patient app."),
    ("patient_app", "The patient app",
     "Patients sign in with their M.R.N. and see their next visit, their care plan, check-ins, "
     "and an assistant that answers from their own records."),
    ("outro", "Medisense",
     "Medisense. Systems that support therapists, so they can spend more time with patients."),
]
