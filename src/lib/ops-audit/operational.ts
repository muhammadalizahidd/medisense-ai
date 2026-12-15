import type { Place } from "./daily";

/*
 * The Medisense operational report: one live page for any date range. What happened (visits, where,
 * which therapy), who did it (therapists), who came in (new patients), who is waiting for a
 * therapist and who needs attention, each compared with the period just before.
 */

/** The headline counts, worked out the same way for the chosen period and the one before it. */
export type OpsTotals = {
  visits: number;
  done: number;
  cancelled: number;
  didNotAttend: number;
  booked: number;
  home: number;
  school: number;
  telehealth: number;
  otherPlaces: number;
  newPatients: number;
  patientsSeen: number;
  therapistsWorking: number;
  notesSigned: number;
};

export type OpsPlace = {
  place: Place;
  visits: number;
  done: number;
  /** Visits at this place in the period before. */
  before: number;
  therapies: { therapy: string; count: number }[];
};

/** What a visit was booked for, in plain words. */
export const PURPOSE_LABEL: Record<string, string> = {
  "Initial Assessment": "First assessment",
  "Assessment Continuation": "Assessment, continued",
  "Treatment Session": "Therapy session",
  Review: "Review",
  "Telehealth Consultation": "Telehealth consultation",
  "Discharge Visit": "Discharge visit",
  "Case Conference": "Case conference",
};
export const purposeLabel = (p: string | null | undefined) =>
  (p && PURPOSE_LABEL[p]) || "Not given";

export type OpsPurpose = {
  purpose: string;
  visits: number;
  done: number;
  before: number;
};

export type OpsTherapy = {
  therapy: string;
  visits: number;
  done: number;
  cancelled: number;
  didNotAttend: number;
  patients: number;
  therapists: number;
  places: Partial<Record<Place, number>>;
  /** Visits in the period before, for the change arrow. */
  before: number;
};

export type OpsTherapist = {
  id: string;
  name: string;
  therapy: string;
  visits: number;
  done: number;
  patients: number;
  places: Partial<Record<Place, number>>;
};

/** One therapist's sessions in the period and in the period it is compared with. */
export type OpsStaffChange = {
  id: string;
  name: string;
  therapy: string;
  visits: number;
  done: number;
  beforeVisits: number;
  beforeDone: number;
};

/** The patient who sent the most messages to their care team in a period. */
export type OpsQueryLeader = { id: string; name: string; count: number; total: number };

export type OpsNewPatient = {
  id: string;
  name: string;
  joined: string;
  therapies: string[];
  state: "has-therapist" | "needs-therapist" | "no-service";
};

export type OpsWaiting = {
  id: string;
  name: string;
  therapy: string;
  place: Place;
  days: number;
};

export type OpsAttention = {
  id: string;
  name: string;
  reason: string;
  kind: "did-not-attend" | "late-cancel" | "cancelled-not-rebooked" | "safety" | "no-next-visit";
  at: string | null;
};

export type OpsVisit = {
  id: string;
  ref: string;
  start: string;
  patient: string;
  patientId: string;
  therapist: string;
  therapy: string;
  place: Place;
  purpose: string;
  status: "done" | "cancelled" | "did-not-attend" | "booked";
  note: "signed" | "not-signed" | "none" | null;
};

/** One part of the system: what happened in the period (with the period before) and what is open now. */
export type OpsModule = {
  id:
    | "referrals"
    | "patients"
    | "visits"
    | "notes"
    | "assessments"
    | "plans"
    | "progress"
    | "funding"
    | "billing"
    | "staff"
    | "tasks"
    | "comms";
  name: string;
  href: string;
  metrics: { label: string; now: number; then: number; upIsBad?: boolean; money?: boolean }[];
  open: { label: string; count: number; level: "alert" | "watch" | "calm" }[];
};

export type OperationalReport = {
  from: string;
  to: string;
  days: number;
  label: string;
  /** The period it is compared with: the days just before, or one the user chose. */
  before: { from: string; to: string; label: string; days: number; custom: boolean };
  /** Today in Brisbane: the last day either period can reach. */
  today: string;
  now: OpsTotals;
  then: OpsTotals;
  places: OpsPlace[];
  purposes: OpsPurpose[];
  therapies: OpsTherapy[];
  therapists: OpsTherapist[];
  staffChange: OpsStaffChange[];
  /** Who asked the most, in each period: messages patients and families sent. */
  queries: { now: OpsQueryLeader | null; then: OpsQueryLeader | null };
  newPatients: OpsNewPatient[];
  waiting: OpsWaiting[];
  attention: OpsAttention[];
  visits: OpsVisit[];
  system: OpsModule[];
  generatedAt: string;
};

/** "2026-12-05" → "Sat, 5 Dec". */
export function dayText(iso: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** "Sat, 5 Dec" for one day, "1 Dec – 5 Dec" for a range. */
export function rangeLabel(from: string, to: string) {
  if (from === to) return dayText(from);
  const f = new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", day: "numeric", month: "short" });
  return `${f.format(new Date(`${from}T00:00:00Z`))} – ${f.format(new Date(`${to}T00:00:00Z`))}`;
}

/** The change from before to now, as people say it. */
export function changeOf(now: number, then: number) {
  const d = now - then;
  return { d, pct: then ? Math.round((d / then) * 100) : null };
}
