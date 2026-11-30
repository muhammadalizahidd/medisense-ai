"""
The narration for "Medisense in three minutes": one line of voice per scene, and the caption shown
with it. Voices are made offline with the Windows speech engine (promo_voice.py).
"""

SCENES = [
    ("intro", "Medisense in three minutes",
     "This is Medisense, the clinical operations platform for allied health. "
     "In the next three minutes, we'll walk through the whole system, from referral to report."),
    ("dashboard", "The whole practice at a glance",
     "The dashboard shows the whole practice at a glance: active patients, today's appointments, "
     "notes due, and team capacity, all counted from live records."),
    ("ask", "Ask Medisense: AI answers from your own records",
     "Ask Medisense is the built-in A.I. assistant. Ask a question in plain English, "
     "and it answers from your own records, with the sources it used."),
    ("patients", "Referral to patient, with an MRN",
     "Every referral becomes a patient with their own MRN. Quick views show who needs a therapist, "
     "who is waiting, and where each patient's assessment and treatment plan stand."),
    ("schedule", "AI-assisted scheduling",
     "The scheduling calendar shows every clinician's day on one timeline. In A.I. assisted mode, "
     "Medisense suggests the best therapist by therapy type, region, credentials and capacity, "
     "and a person confirms."),
    ("notes", "AI drafts the note, the therapist signs",
     "After each visit, A.I. drafts the clinical note from the therapist's dictation. "
     "The therapist reviews it, edits it and signs it. Nothing becomes final without a person."),
    ("therapist_ai", "AI assistants for every therapist",
     "Therapists have their own A.I. assistants: pre-visit check-ins, a home coach for exercises, "
     "insights on how each goal is going, and a clinical copilot."),
    ("agent", "The work agent: proposals you confirm",
     "The work agent starts each day with a briefing from live records. It drafts actions as "
     "proposals, and nothing happens until someone confirms."),
    ("billing", "Delivered visits to paid invoices",
     "Delivered visits flow straight into billing: invoices, claims and payments, matched to the bank. "
     "Finance never sees clinical notes."),
    ("reports", "Reporting for any period",
     "Reporting shows the whole service for any period: total visits, patients visited, and every "
     "appointment type, compared with the period before."),
    ("report_table", "Every report, ready to download",
     "Each report opens as a full table to search, sort, and download as P.D.F. or Excel: "
     "appointment types, therapy services, patients, therapists and visits."),
    ("oversight", "AI drafts and suggests. People decide.",
     "A.I. oversight lets the Super Admin turn A.I. on or off for everyone, and see how it is used. "
     "A.I. drafts and suggests. People decide."),
    ("patient_app", "The patient app",
     "Patients have their own app: their next visit, their care plan, check-ins, "
     "and an assistant that answers from their own records."),
    ("outro", "Medisense",
     "Medisense. Systems that support therapists, so they can spend more time with patients."),
]
