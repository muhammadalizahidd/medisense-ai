/**
 * The assessment templates: each discipline's areas and items. Kept apart from the assessment
 * workflow so the unified question bank (ot-flow.ts) can build from them without an import cycle.
 */
export const OT_TEMPLATE = "ot-home";

export type Domain = {
  key: string;
  title: string;
  items: string[];
  hint: string;
  essential?: boolean;
  when?: "Home" | "School" | "Telehealth";
};

export type Template = {
  id: string;
  title: string;
  discipline: string;
  supports: string[];
  version: string;
  domains: Domain[];
  instruments: string[];
};

const d = (key: string, title: string, items: string[], hint = ""): Domain => ({
  key,
  title,
  items,
  hint,
});

export const templates: Template[] = [
  {
    // The unified flow (docs/unified-ot-assessment-plan.md): scenario questions, editable report,
    // treatment plan and sessions in one workspace. Its checks live in ot-flow.ts.
    id: OT_TEMPLATE,
    title: "Occupational Therapy · Home and daily living",
    discipline: "Occupational Therapy",
    supports: ["Occupational Therapy", "Functional Capacity Assessment"],
    version: "3.0",
    instruments: ["copm", "gas", "tug", "barthel", "fesi", "moca"],
    domains: [
      d(
        "observed",
        "Observed function",
        ["Self-care", "Meal preparation", "Mobility", "Medicines"],
        "Watch the activity where it happens",
      ),
    ],
  },
  {
    id: "ot-fca",
    title: "Occupational Therapy · Functional Capacity Assessment",
    discipline: "Occupational Therapy",
    supports: ["Functional Capacity Assessment", "Occupational Therapy"],
    version: "2.1",
    instruments: ["copm", "whodas", "gas"],
    domains: [
      d(
        "ndis-domains",
        "NDIS functional domains",
        [
          "Communication",
          "Learning",
          "Mobility",
          "Self-care",
          "Self-management",
          "Social interaction",
        ],
        "Select applicable domains with an evidence source",
      ),
      d(
        "personal-care",
        "Personal care",
        ["Bathing", "Dressing", "Toileting", "Grooming", "Eating", "Oral care"],
        "Assistance level, adaptations, frequency and context",
      ),
      d("iadl", "Instrumental daily activities", [
        "Meal preparation",
        "Shopping",
        "Cleaning",
        "Laundry",
        "Money",
        "Medication routines",
        "Transport",
      ]),
      d("mobility", "Mobility and transfers", [
        "Bed",
        "Chair",
        "Toilet",
        "Shower",
        "Vehicle",
        "Stairs",
        "Indoor/outdoor mobility",
      ]),
      d(
        "cognition",
        "Cognitive functional tasks",
        ["Memory", "Planning", "Attention", "Sequencing", "Initiation", "Problem-solving"],
        "Functional examples, not diagnosis",
      ),
      d("sensory", "Sensory and environment", [
        "Vision/hearing for task",
        "Sensory responses",
        "Noise",
        "Lighting",
        "Access barriers",
      ]),
      d("participation", "Community, school and work participation", [
        "School",
        "Employment",
        "Recreation",
        "Relationships",
        "Community access",
      ]),
      d(
        "carer",
        "Carer and support needs",
        ["Caregiver tasks", "Supervision", "Assistance", "Reported hours"],
        "Estimated vs observed support kept distinct",
      ),
      d("at", "Assistive technology", [
        "Current equipment",
        "Trial",
        "Fit",
        "Safety",
        "Training",
        "Maintenance",
      ]),
    ],
  },
  {
    id: "sil",
    title: "SIL / ILO housing assessment",
    discipline: "Occupational Therapy",
    supports: ["SIL/ILO Housing Assessment"],
    version: "1.3",
    instruments: ["whodas"],
    domains: [
      d("living", "Current living arrangement", [
        "With family",
        "Shared",
        "Independent",
        "Supported",
      ]),
      d("support-pattern", "Daily support pattern", [
        "Morning",
        "Day",
        "Evening",
        "Overnight",
        "Unpredictable",
      ]),
      d("supervision", "Safety and supervision", [
        "Environmental",
        "Behaviour support",
        "Medication routines",
        "Mobility",
      ]),
      d("routines", "Household routines", [
        "Meals",
        "Cleaning",
        "Personal care",
        "Community access",
      ]),
      d("compat", "Compatibility and preferences", [
        "Shared living tolerance",
        "Preferences",
        "Communication supports",
      ]),
      d(
        "model",
        "Support model comparison",
        ["SIL", "ILO", "Other arrangements"],
        "Recommendation only; never an eligibility decision",
      ),
    ],
  },
  {
    id: "sda",
    title: "SDA housing assessment",
    discipline: "Occupational Therapy",
    supports: ["SDA Housing Assessment"],
    version: "1.2",
    instruments: [],
    domains: [
      d("existing", "Existing accommodation", ["Type", "Tenure", "Accessibility issues"]),
      d("access", "Mobility and transfer accessibility", [
        "Entrances",
        "Circulation",
        "Bathrooms",
        "Kitchens",
        "Bedrooms",
      ]),
      d("support-env", "Support and environment requirements", [
        "Assistive technology",
        "Emergency egress",
        "Carers",
      ]),
      d(
        "design",
        "Housing design feature needs",
        ["Accessible design features"],
        "No automatic SDA category",
      ),
      d("justification", "Evidence and report", [
        "Functional justification",
        "Alternatives considered",
        "Housing options",
      ]),
    ],
  },
  {
    id: "home-mod",
    title: "Home Modification Assessment",
    discipline: "Occupational Therapy",
    supports: ["Home Mod Assessment"],
    version: "1.4",
    instruments: [],
    domains: [
      d(
        "areas",
        "Areas assessed",
        ["Entrance", "Ramp", "Bathroom", "Toilet", "Kitchen", "Bedroom", "Stairs"],
        "Each area a separate item with measurements",
      ),
      d("barriers", "Observed barriers", [
        "Door width",
        "Threshold",
        "Steps",
        "Reach",
        "Slip risk",
      ]),
      d("ability", "Current functional ability", [
        "Use of space",
        "Transfer type",
        "Assistance",
        "Device",
      ]),
      d("proposal", "Modification proposal", [
        "Minor",
        "Major",
        "Temporary",
        "Alternative equipment",
        "Further specialist review",
      ]),
      d("contractor", "Contractor / professional input", [
        "Requested",
        "Received",
        "Not applicable",
      ]),
    ],
  },
  {
    id: "at",
    title: "Assistive Technology Assessment",
    discipline: "Occupational Therapy",
    supports: ["Assistive Technology Assessment"],
    version: "1.5",
    instruments: [],
    domains: [
      d("category", "Device category", [
        "Mobility",
        "Seating",
        "Transfers",
        "Communication",
        "Self-care",
      ]),
      d("current", "Current device", ["Brand/model", "Size", "Condition", "Problems"]),
      d("requirement", "Functional requirement", ["Task", "Environment", "Goal", "Safety need"]),
      d(
        "trials",
        "Trial record",
        ["Date", "Setting", "Device", "Assistance", "Duration", "Response"],
        "Several trials, each with its own outcome",
      ),
      d("fit", "Fit and safety", ["Sizing", "Tolerance", "Pressure/skin", "Training needs"]),
      d("rec", "Recommendation", [
        "Suitable",
        "Suitable with changes",
        "Not suitable",
        "Trial further",
        "Specialist referral",
      ]),
    ],
  },
  {
    id: "physio",
    title: "Physiotherapy assessment",
    discipline: "Physiotherapy",
    supports: ["Physiotherapy"],
    version: "2.0",
    instruments: ["tug", "berg"],
    domains: [
      d("concern", "Primary concern", ["Body region", "Mechanism", "Symptom course"]),
      d("pain", "Pain", ["Location", "0–10 rating", "Aggravating factors", "Easing factors"]),
      d("rom", "Range of motion", ["Joint", "Side", "Movement", "Degrees"]),
      d("strength", "Strength", ["Muscle group", "Side", "Method", "Result"]),
      d("gait", "Gait and mobility", ["Distance", "Time", "Aids", "Assistance"]),
      d("balance", "Balance and falls", ["Fall history", "Circumstances", "Selected test"]),
      d("functional", "Functional tasks", ["Transfers", "Stairs", "Sit-to-stand", "Walking"]),
      d("tolerance", "Treatment tolerance", ["Symptoms", "Fatigue", "Adverse events"]),
    ],
  },
  {
    id: "ep",
    title: "Exercise Physiology assessment",
    discipline: "Exercise Physiology",
    supports: ["Exercise Physiology"],
    version: "1.6",
    instruments: ["tug"],
    domains: [
      d("baseline", "Activity baseline", ["Type", "Frequency", "Duration", "Barriers"]),
      d("tolerance", "Exercise tolerance", ["Mode", "Time", "Symptoms", "Perceived exertion"]),
      d("dose", "Exercise dose", ["Sets", "Repetitions", "Resistance", "Recovery"]),
      d("obs", "Relevant observations", ["Heart rate", "Blood pressure"]),
      d("test", "Functional test", ["Protocol", "Result", "Conditions"]),
      d("adherence", "Adherence and response", ["Completed", "Part completed", "Not attempted"]),
    ],
  },
  {
    id: "speech",
    title: "Speech and Language assessment",
    discipline: "Speech Pathology",
    supports: ["Speech Therapy", "Speech/Language Assessment"],
    version: "2.2",
    instruments: [],
    domains: [
      d("modality", "Communication modality", ["Spoken", "AAC", "Gesture", "Sign", "Multimodal"]),
      d("production", "Speech production", [
        "Target sound",
        "Attempts",
        "Accuracy method",
        "Cue level",
      ]),
      d("receptive", "Receptive language", ["Instructions", "Vocabulary", "Context"]),
      d("expressive", "Expressive language", ["Words", "Sentences", "Narrative", "Pragmatics"]),
      d("fluency", "Fluency and voice", ["History", "Observations"]),
      d("functional-comm", "Functional communication", ["Home", "School", "Work", "Community"]),
      d("aac", "AAC assessment", [
        "Device/strategy",
        "Access",
        "Partner training",
        "Trial outcomes",
      ]),
    ],
  },
  {
    id: "swallow",
    title: "Swallowing assessment",
    discipline: "Speech Pathology",
    supports: ["Swallowing Assessment"],
    version: "1.4",
    instruments: [],
    domains: [
      d("concern", "Referral concern", ["Coughing", "Choking episodes", "Prolonged meals"]),
      d(
        "history",
        "History and risk",
        ["Medical history", "Diet texture", "Chest infections"],
        "Red flags must escalate",
      ),
      d("oral", "Oral-motor and communication context", ["Clinician-selected items"]),
      d(
        "method",
        "Observation method",
        ["Bedside clinical", "Instrumental referral", "Records review"],
        "Not assumed safe by telehealth",
      ),
      d(
        "intake",
        "Intake and safety",
        ["Clinical findings", "Signs"],
        "No automatic food or fluid texture recommendation",
      ),
      d("rec", "Clinical recommendations", ["Further evaluation", "Referral", "Management plan"]),
    ],
  },
  {
    id: "psych",
    title: "Psychological assessment",
    discipline: "Psychology",
    supports: ["Psychological Assessment", "Psychological Therapy"],
    version: "1.8",
    instruments: ["k10", "dass21"],
    domains: [
      d(
        "concerns",
        "Presenting concerns",
        ["Statement", "Onset", "Impact", "Reason for referral"],
        "Restricted to psychology",
      ),
      d(
        "mse",
        "Mental status observations",
        ["Appearance", "Behaviour", "Mood", "Cognition"],
        "No diagnosis by checkbox",
      ),
      d("risk", "Risk and safety", [
        "Self-harm concern",
        "Other safety concern",
        "Not assessed / none documented",
      ]),
      d("impact", "Functional impact", [
        "Sleep",
        "Relationships",
        "Work",
        "School",
        "Daily activity",
      ]),
      d("goals", "Psychological goals", ["Patient-defined outcomes", "Approach", "Review"]),
    ],
  },
  {
    id: "trauma",
    title: "Trauma therapy assessment",
    discipline: "Trauma Therapy",
    supports: ["Trauma Therapy"],
    version: "1.2",
    instruments: [],
    domains: [
      d(
        "participation",
        "Trauma-informed participation",
        ["Choice", "Preferred supports", "Consent", "Boundaries"],
        "No forced recounting",
      ),
      d("impact", "Current symptoms and impact", ["Function-based observations"]),
      d("stabilisation", "Safety and stabilisation", ["Risk review", "Support review"]),
      d("approach", "Therapeutic approach", ["Selected approach", "Rationale", "Goals"]),
      d("review", "Outcome and review", ["Measures where indicated", "Reported functioning"]),
    ],
  },
  {
    id: "continence",
    title: "Nursing · Continence assessment",
    discipline: "Nursing",
    supports: ["Nursing"],
    version: "1.3",
    instruments: [],
    domains: [
      d("concern", "Continence concern", ["Urinary", "Bowel", "Both"]),
      d("diary", "Symptoms and diary", ["Pattern", "Urgency", "Episodes", "Timing"]),
      d("toileting", "Functional toileting", ["Mobility", "Cognition", "Access", "Assistance"]),
      d("skin", "Skin and hygiene", ["Observed skin issues", "Hygiene supports"]),
      d("aids", "Current aids", ["Product type", "Fit", "Use", "Issues"]),
      d("plan", "Plan and recommendation", ["Education", "Referral", "Monitoring", "Supports"]),
    ],
  },
  {
    id: "wound",
    title: "Nursing · Wound / catheter supports",
    discipline: "Nursing",
    supports: ["Nursing"],
    version: "1.1",
    instruments: [],
    domains: [
      d("category", "Support category", ["Wound", "Catheter", "Both"]),
      d(
        "wound",
        "Wound observation",
        ["Site", "Type", "Dimensions", "Exudate", "Surrounding skin"],
        "No photo by default",
      ),
      d("review", "Wound review", ["Pain", "Appearance changes", "Warning signs"]),
      d("catheter", "Catheter details", ["Type", "Indication", "Care tasks", "Issues"]),
      d("intervention", "Intervention record", ["Procedure", "Materials", "Response"]),
      d("monitoring", "Monitoring and referral", ["Review interval", "Concerns", "Escalation"]),
    ],
  },
  {
    id: "nurse-at",
    title: "Nursing · AT assessment",
    discipline: "Nursing",
    supports: ["Nursing"],
    version: "1.0",
    instruments: [],
    domains: [
      d("purpose", "Nursing AT purpose", ["Continence", "Pressure care", "Other"]),
      d("needs", "Device and support needs", ["Purpose", "Existing devices", "Trial results"]),
      d("education", "Risk and education", ["Skin safety", "Infection precautions", "Training"]),
    ],
  },
  {
    id: "podiatry",
    title: "Podiatry assessment",
    discipline: "Podiatry",
    supports: ["Podiatry"],
    version: "1.2",
    instruments: [],
    domains: [
      d("concern", "Presenting foot concern", ["Pain", "Skin", "Nails", "Function", "Footwear"]),
      d("foot", "Foot assessment", ["Location", "Laterality", "Circulation", "Sensation"]),
      d("footwear", "Footwear and orthoses", ["Fit", "Wear", "Support", "Trials"]),
      d("risk", "Relevant risk", ["Diabetes-related", "Wound", "Falls"]),
      d("plan", "Management plan", ["Intervention", "Education", "Referral", "Review"]),
    ],
  },
  {
    id: "dietetics",
    title: "Dietetics assessment",
    discipline: "Dietetics",
    supports: ["Other"],
    version: "1.1",
    instruments: [],
    domains: [
      d("concerns", "Nutrition concerns", ["Intake", "Appetite", "Restrictions", "Feeding needs"]),
      d("intake", "Dietary intake", ["Recall", "Food diary"], "Reported vs verified"),
      d(
        "anthro",
        "Anthropometrics",
        ["Height cm", "Weight kg", "Changes"],
        "Measured and reported kept distinct",
      ),
      d("measures", "Nutrition-related measures", ["Clinician-selected observations"]),
      d("goals", "Goals and support", ["Food access", "Routine", "Adherence"]),
    ],
  },
  {
    id: "custom",
    title: "Other / custom assessment",
    discipline: "Other",
    supports: ["Other"],
    version: "1.0",
    instruments: [],
    domains: [d("service", "Service and assessor", ["Service", "Discipline and competence"])],
  },
];
