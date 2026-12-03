import { sampleReferral, type ReferralInput } from "./referral";

/**
 * Ten ready-made test referrals, one named person each, for walking a patient through the whole
 * journey. The form's "Fill sample data" menu lists the ones not used yet on this device; sending
 * one takes it off the list.
 */
export type ReferralPreset = {
  id: string;
  first: string;
  last: string;
  dateOfBirth: string;
  suburb: string;
  postcode: string;
  support: string;
  frequency: "Assessment" | "Weekly" | "Fortnightly";
  funding: "NDIS" | "Aged Care" | "Private" | "Other";
  diagnosis: string;
};

export const referralPresets: ReferralPreset[] = [
  {
    id: "p01",
    first: "Amelia",
    last: "Hartley",
    dateOfBirth: "1988-03-12",
    suburb: "Aspley",
    postcode: "4034",
    support: "Speech Therapy",
    frequency: "Weekly",
    funding: "NDIS",
    diagnosis: "Speech sound disorder",
  },
  {
    id: "p02",
    first: "Lucas",
    last: "Moreno",
    dateOfBirth: "1975-07-21",
    suburb: "Chermside",
    postcode: "4032",
    support: "Occupational Therapy",
    frequency: "Weekly",
    funding: "NDIS",
    diagnosis: "Acquired brain injury",
  },
  {
    id: "p03",
    first: "Chloe",
    last: "Nguyen",
    dateOfBirth: "1992-11-04",
    suburb: "Kedron",
    postcode: "4031",
    support: "Physiotherapy",
    frequency: "Fortnightly",
    funding: "Private",
    diagnosis: "Lower back pain",
  },
  {
    id: "p04",
    first: "Oliver",
    last: "Brennan",
    dateOfBirth: "1949-02-17",
    suburb: "Nundah",
    postcode: "4012",
    support: "Occupational Therapy",
    frequency: "Weekly",
    funding: "Aged Care",
    diagnosis: "Falls risk after hip replacement",
  },
  {
    id: "p05",
    first: "Isla",
    last: "Fraser",
    dateOfBirth: "1984-09-30",
    suburb: "Stafford",
    postcode: "4053",
    support: "Psychological Therapy",
    frequency: "Fortnightly",
    funding: "Other",
    diagnosis: "Generalised anxiety",
  },
  {
    id: "p06",
    first: "Noah",
    last: "Kaplan",
    dateOfBirth: "1979-05-08",
    suburb: "Everton Park",
    postcode: "4053",
    support: "Exercise Physiology",
    frequency: "Weekly",
    funding: "NDIS",
    diagnosis: "Multiple sclerosis",
  },
  {
    id: "p07",
    first: "Mia",
    last: "Castellano",
    dateOfBirth: "1995-12-19",
    suburb: "Bald Hills",
    postcode: "4036",
    support: "Functional Capacity Assessment",
    frequency: "Assessment",
    funding: "NDIS",
    diagnosis: "Cerebral palsy",
  },
  {
    id: "p08",
    first: "Ethan",
    last: "Walsh",
    dateOfBirth: "1955-04-02",
    suburb: "Zillmere",
    postcode: "4034",
    support: "Podiatry",
    frequency: "Fortnightly",
    funding: "Aged Care",
    diagnosis: "Diabetic foot care",
  },
  {
    id: "p09",
    first: "Grace",
    last: "Okoye",
    dateOfBirth: "1990-08-25",
    suburb: "Geebung",
    postcode: "4034",
    support: "Speech/Language Assessment",
    frequency: "Assessment",
    funding: "Private",
    diagnosis: "Stammering",
  },
  {
    id: "p10",
    first: "Henry",
    last: "Lindqvist",
    dateOfBirth: "1968-01-14",
    suburb: "Carseldine",
    postcode: "4034",
    support: "Physiotherapy",
    frequency: "Weekly",
    funding: "NDIS",
    diagnosis: "Stroke recovery",
  },
];

const otherFunding: Record<string, string> = {
  "Aged Care": "Home Care Package level 2 (test)",
  Private: "Self-funded (test)",
  Other: "Medicare: GP Mental Health Treatment Plan (test)",
};

/** The full referral for a preset: the person is fixed, the rest is filled like the sample data. */
export function presetReferral(p: ReferralPreset): ReferralInput {
  const base = sampleReferral();
  const name = `${p.first} ${p.last}`;
  const email = `${p.first}.${p.last}`.toLowerCase().replace(/[^a-z.]/g, "") + ".test@example.test";
  const phone = `04${p.id.slice(1).padStart(2, "0")} 555 ${p.id.slice(1).padStart(3, "0")}`;
  const self = { role: "Participant" as const, name, email, phone };
  const ndis = p.funding === "NDIS";
  return {
    ...base,
    submitter: {
      role: "Participant",
      name,
      organisation: "",
      email,
      phone,
      authorityConfirmed: true,
    },
    participant: {
      firstName: p.first,
      lastName: p.last,
      dateOfBirth: p.dateOfBirth,
      email,
      phone,
      address: { street: "12 Test Street", suburb: p.suburb, state: "QLD", postcode: p.postcode },
    },
    funding: {
      ...base.funding,
      source: p.funding,
      ndisNumber: ndis ? `43${p.id.slice(1).padStart(7, "0")}` : "",
      planEndDate: ndis ? "2027-12-31" : "",
      planType: ndis ? "Self-Managed" : "",
      fundingPeriods: ndis ? "No" : "",
      periods: [],
      planManagerCompany: "",
      planManagerEmail: "",
      otherDetails: ndis ? "" : (otherFunding[p.funding] ?? ""),
    },
    // The sample comments describe another person's funding; a preset starts with none.
    comments: "",
    signatory: self,
    booking: { ...base.booking, ...self },
    location: { ...base.location, type: "Home", sameAsHome: true },
    clinical: {
      ...base.clinical,
      diagnosis: p.diagnosis,
      behaviours: "No",
      behavioursDetails: "",
      knownRisk: "No",
      riskDetails: "",
      personPresent: false,
      personPresentDetails: "",
    },
    supports: [
      {
        support: p.support,
        frequency: p.frequency,
        frequencyOther: "",
        nursingType: "",
        details: `Test referral ${p.id.toUpperCase()}.`,
      },
    ] as ReferralInput["supports"],
  };
}

const USED = "medisense-referral-presets-used";

/** The preset ids already sent from this device. */
export function usedPresets(): string[] {
  try {
    return JSON.parse(window.localStorage.getItem(USED) ?? "[]") as string[];
  } catch {
    return [];
  }
}

export function markPresetUsed(id: string) {
  const used = new Set(usedPresets());
  used.add(id);
  window.localStorage.setItem(USED, JSON.stringify([...used]));
}

export function resetPresets() {
  window.localStorage.removeItem(USED);
}
