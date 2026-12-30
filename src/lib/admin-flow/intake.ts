import type { Discipline, Program } from "./types";

/*
 * What a new referral is checked against, wherever it comes from: Add referral (phone, email, fax,
 * My Aged Care) and the website form. Both run the same list, so a referral lands in the same stage
 * with the same pills either way.
 */

/** The 17 services on the website form, and the discipline that delivers each. */
export const SERVICES: { name: string; discipline: Discipline | null }[] = [
  { name: "Functional Capacity Assessment", discipline: "OT" },
  { name: "SIL/ILO Housing Assessment", discipline: "OT" },
  { name: "SDA Housing Assessment", discipline: "OT" },
  { name: "Home Mod Assessment", discipline: "OT" },
  { name: "Assistive Technology Assessment", discipline: "OT" },
  { name: "Occupational Therapy", discipline: "OT" },
  { name: "Speech Therapy", discipline: "Speech" },
  { name: "Swallowing Assessment", discipline: "Speech" },
  { name: "Speech/Language Assessment", discipline: "Speech" },
  { name: "Exercise Physiology", discipline: "Exercise Phys" },
  { name: "Physiotherapy", discipline: "Physio" },
  { name: "Psychological Assessment", discipline: "Psychology" },
  { name: "Psychological Therapy", discipline: "Psychology" },
  { name: "Trauma Therapy", discipline: "Psychology" },
  { name: "Nursing", discipline: "Nursing" },
  { name: "Podiatry", discipline: null },
  { name: "Other", discipline: null },
];

/** Said when a safety question is answered Yes and nothing more, so it is still checked. */
export const YES_NO_DETAILS = "Yes, no details given";

/** The disciplines that deliver the ticked services, each once, in service order. */
export function disciplinesOf(services: readonly string[]): Discipline[] {
  return [
    ...new Set(
      services
        .map((t) => SERVICES.find((s) => s.name === t)?.discipline)
        .filter((d): d is Discipline => !!d),
    ),
  ];
}

export const FUNDING_LABEL: Record<Program, string | null> = {
  NDIS: "NDIS number, plan still current",
  "Early Childhood": "NDIS number, plan still current",
  "Aged Care": "My Aged Care referral code",
  DVA: "DVA GP referral and file number",
  "Workers Comp": "Claim number and insurer",
  Private: null,
};

export type CheckFacts = {
  program: Program;
  participant: boolean;
  address: boolean;
  duplicate: boolean;
  /** The program's own funding details; ignored for Private. */
  funding: boolean;
  /** Null when the plan isn't plan managed. */
  planManager: boolean | null;
  /** Null for a family member somebody else manages, and for anyone with a record already. */
  email: boolean | null;
  locationAndSafety: boolean;
  supports: boolean;
  consentSigned: boolean;
  fundingConfirmed: boolean;
  disciplines: readonly Discipline[];
};

export type Check = { label: string; ok: boolean; pending?: boolean };

/** Every required item, passed or missing. Pending items wait on someone outside Medisense. */
export function buildChecks(f: CheckFacts): Check[] {
  const funding = FUNDING_LABEL[f.program];
  return [
    { label: "Patient and date of birth", ok: f.participant },
    { label: "Address", ok: f.address },
    ...(f.email === null ? [] : [{ label: "Patient email", ok: f.email }]),
    { label: "No duplicate found", ok: f.participant && !f.duplicate },
    ...(funding ? [{ label: funding, ok: f.funding }] : []),
    ...(f.planManager === null ? [] : [{ label: "Plan manager details", ok: f.planManager }]),
    { label: "Location and safety questions", ok: f.locationAndSafety },
    { label: "At least one support", ok: f.supports },
    { label: "Consent to collect and share information", ok: f.consentSigned, pending: true },
    ...(f.program !== "Private"
      ? [
          {
            label: `${f.disciplines.join(" and ") || "Service"} funding in the plan`,
            ok: f.fundingConfirmed,
            pending: true,
          },
        ]
      : []),
  ];
}
