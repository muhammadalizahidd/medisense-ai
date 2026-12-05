import type { PolicyAudience } from "@/lib/ask/policies";

/**
 * Sample policies for the demo library. Each is labelled Sample in the library and in every
 * citation, so nobody mistakes them for the organisation's approved documents.
 */
export const SAMPLE_POLICIES: {
  title: string;
  category: string;
  audience: PolicyAudience[];
  effectiveFrom: string;
  effectiveTo: string;
  body: string;
}[] = [
  {
    title: "Cancellations and Did Not Attend",
    category: "Scheduling",
    audience: ["all-staff", "office", "clinicians"],
    effectiveFrom: "2026-07-01",
    effectiveTo: "",
    body: `# Purpose
This policy sets out how Medisense handles visits that are cancelled or not attended, so patients are treated fairly and clinician time is protected.

# Short notice cancellation
A cancellation is short notice when the patient tells us less than 2 clear business days before the visit, in line with the NDIS Pricing Arrangements. Short notice cancellations may be claimed at 100% of the agreed price when the service agreement allows it.

The scheduling team records the reason and the time the patient told us. Never claim a short notice cancellation for a visit the clinic cancelled.

# Did not attend
A visit is recorded as Did not attend when the patient is not present and did not contact us beforehand. The clinician waits 15 minutes for a home visit and 10 minutes for telehealth, tries to call the patient once, and records the attempt in the visit note.

After two Did not attend visits in eight weeks, the scheduling team contacts the patient or their nominee to check in and offers a different time or setting. A third makes a Care Coordination task for the Clinical Lead.

# Rescheduling
A rescheduled visit keeps a link to the original booking. The original slot is marked Rescheduled and is never counted as a completed visit.`,
  },
  {
    title: "Home Visit Safety",
    category: "Work health and safety",
    audience: ["all-staff", "clinicians", "office"],
    effectiveFrom: "2026-06-01",
    effectiveTo: "",
    body: `# Before the visit
Check the safe visit plan and any precautions on the patient record before every first home visit and after any new risk is recorded. If the record shows an open risk without a plan, do not attend alone: ask the Clinical Lead for a plan first.

# Check in and check out
Check in through the Medisense app when you arrive and check out when you leave. If you have not checked out 30 minutes after the booked end time, the app asks you to confirm you are safe. With no answer after a further 15 minutes the scheduling team calls you, then your emergency contact.

# Leaving a visit
You may end any visit early if you feel unsafe. Leave first, then call the Clinical Lead. Record the visit as Incomplete with the reason, and complete an incident report within 24 hours.

# Animals and smoking
Ask the patient's household to secure animals and not to smoke during the visit. If they can't, offer telehealth or a community setting instead.`,
  },
  {
    title: "Clinical Documentation Timeframes",
    category: "Clinical governance",
    audience: ["clinicians", "all-staff"],
    effectiveFrom: "2026-01-01",
    effectiveTo: "",
    body: `# Session notes
Write and sign the session note within 48 hours of the visit. Notes still unsigned after 48 hours appear on your Notes to write list and on the Clinical Lead's oversight queue.

# AI drafted notes
An AI draft is a starting point only. Read every line, correct it, and sign it yourself. The signed note is the clinical record; the draft is not. Never sign a draft you have not read.

# Amendments
A signed note is never edited. To correct it, add an amendment with the reason; the original stays visible with its signature.

# Assessment reports
Finalise an assessment report within 10 business days of the last assessment visit. Functional Capacity Assessments for the NDIA are signed by the treating clinician and co-signed by a Clinical Lead when the clinician has less than two years' experience.`,
  },
  {
    title: "Telehealth Delivery",
    category: "Clinical governance",
    audience: ["clinicians", "office", "patients"],
    effectiveFrom: "2026-03-01",
    effectiveTo: "",
    body: `# Consent
Record the patient's consent to telehealth before the first video visit. Consent to record a session is separate and is off by default; the recording badge is visible to everyone on the call.

# Suitability
Telehealth suits reviews, education, coaching and many therapy sessions. It is not used for a first assessment where a hands-on or environmental assessment is needed, or where the patient has no safe private space.

# If the call drops
Try to reconnect twice, then phone the patient. If you can't finish the session, record it as Incomplete and offer another time within 7 days.`,
  },
  {
    title: "Incident Reporting",
    category: "Work health and safety",
    audience: ["all-staff", "office", "clinicians"],
    effectiveFrom: "2026-02-01",
    effectiveTo: "",
    body: `# What to report
Report any event that harmed or could have harmed a patient, a staff member or a visitor, any allegation of abuse or neglect, and any unsafe situation at a visit.

# When to report
Tell the Clinical Lead immediately for anything serious, and complete the incident report within 24 hours. Reportable incidents under the NDIS Commission rules are notified by the Clinical Lead within 24 hours of the organisation becoming aware.

# Who reviews
The Clinical Lead reviews every incident within 2 business days, records the actions taken, and closes it only when each action has an owner and a date.`,
  },
];
