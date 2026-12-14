/**
 * One measured result per activity: the help needed, how that is known, an optional measure and
 * whether it becomes a goal baseline. Occupational therapy assesses nine functional areas of three
 * or four activities each; other disciplines use their template's own items.
 */
export const itemHelpLevels = [
  "Independent",
  "Set-up only",
  "Supervision",
  "Minimal help",
  "Moderate help",
  "Maximal help",
  "Dependent",
] as const;

export const itemSources = [
  "Observed",
  "Reported by patient",
  "Reported by carer",
  "Not assessed",
] as const;

export const unitSuggestions = [
  "min",
  "of 5 safe",
  "of 5 transfers safe",
  "steps",
  "metres",
  "of 10 correct",
  "times a week",
];

export type ItemResult = {
  help: string;
  how: string;
  reason: string;
  value: string;
  unit: string;
  conditions: string;
  /** The star: this result is where a goal starts. */
  baseline: boolean;
  note: string;
};

export const blankItem: ItemResult = {
  help: "",
  how: "",
  reason: "",
  value: "",
  unit: "",
  conditions: "",
  baseline: false,
  note: "",
};

/** The areas occupational therapy picks from, in the order they are shown. */
export const functionalAreas = [
  {
    id: "fa-personal",
    name: "Personal care",
    desc: "Bathing, dressing, toileting, grooming",
    items: ["Bathing / showering", "Dressing", "Toileting", "Grooming"],
    words: /personal care|shower|bath|dress|toilet|groom|self[- ]care|adl/i,
  },
  {
    id: "fa-mobility",
    name: "Mobility and transfers",
    desc: "Bed, chair, toilet, shower",
    items: ["Bed transfer", "Chair transfer", "Toilet transfer", "Shower transfer"],
    words: /mobility|transfer|fall|walk|bed|chair|stair/i,
  },
  {
    id: "fa-home",
    name: "Home environment",
    desc: "Access, hazards, bathroom layout",
    items: ["Entry and access", "Bathroom", "Bedroom", "Kitchen"],
    words: /home (modification|environment|safety|access)|bathroom|access|hazard|rail|ramp/i,
  },
  {
    id: "fa-equipment",
    name: "Assistive technology",
    desc: "Current equipment, trial, fit, safety",
    items: ["Current equipment", "Equipment trial", "Fit and safety"],
    words: /assistive|equipment|technology|wheelchair|walker|aid\b/i,
  },
  {
    id: "fa-iadl",
    name: "Instrumental daily activities",
    desc: "Meals, shopping, cleaning, laundry",
    items: ["Meals", "Shopping", "Cleaning", "Laundry"],
    words: /meal|cook|shop|clean|laundry|household|domestic/i,
  },
  {
    id: "fa-cognition",
    name: "Cognitive functional tasks",
    desc: "Memory, planning, sequencing",
    items: ["Memory", "Planning", "Sequencing"],
    words: /cogniti|memory|dementia|planning|sequenc|brain|stroke/i,
  },
  {
    id: "fa-sensory",
    name: "Sensory and environment",
    desc: "Vision, hearing, lighting, noise",
    items: ["Vision", "Hearing", "Lighting and noise"],
    words: /sensory|vision|hearing|light|noise/i,
  },
  {
    id: "fa-community",
    name: "Community participation",
    desc: "Outings, transport, social",
    items: ["Outings", "Transport", "Social activities"],
    words: /community|transport|driv|social|school|work|leisure/i,
  },
  {
    id: "fa-carer",
    name: "Carer and support needs",
    desc: "Who helps, how often, carer strain",
    items: ["Who helps", "How often", "Carer strain"],
    words: /carer|caregiver|support needs|family support|respite/i,
  },
] as const;

/** The areas a referral's words point to. A plain keyword rule; the therapist can untick. */
export const suggestAreas = (text: string) =>
  functionalAreas.filter((a) => a.words.test(text)).map((a) => a.id as string);

export const itemDone = (r: ItemResult | undefined) =>
  Boolean(r && (r.how === "Not assessed" ? r.reason.trim() : r.help));

/** A closed row in a few words: "Supervision · 12 min". */
export function itemSummary(r: ItemResult | undefined) {
  if (!r) return "";
  if (r.how === "Not assessed") return r.reason ? `Not assessed: ${r.reason}` : "Not assessed";
  return [r.help, r.value && `${r.value} ${r.unit}`.trim()].filter(Boolean).join(" · ");
}

/** The usual recommendations, worded for the discipline; a therapist can add their own. */
export function recommendationOptions(discipline: string) {
  const own =
    discipline === "Occupational Therapy"
      ? "OT sessions"
      : `${discipline.charAt(0)}${discipline.slice(1).toLowerCase()} sessions`;
  return [
    own,
    "Home modification",
    "Assistive equipment",
    "Carer training",
    discipline === "Physiotherapy" ? "Refer to occupational therapy" : "Refer to physiotherapy",
  ];
}
