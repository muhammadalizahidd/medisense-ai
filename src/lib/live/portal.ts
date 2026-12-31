import { z } from "zod";
import { cancelReasons } from "./catalogue";

/* Modules 18–22: the patient's own view. Only clinician-approved, released content appears here. */

export const pronounOptions = [
  "She/her",
  "He/him",
  "They/them",
  "Prefer not to say",
  "Other",
] as const;
export const contactChannels = ["Email", "SMS", "Phone", "Portal"] as const;
export const contactTimes = ["Morning", "Afternoon", "Evening", "Custom"] as const;
export const accessibilityOptions = [
  "Large text",
  "Easy read",
  "Interpreter",
  "Support person",
  "Other",
] as const;
export const bookingPlaces = ["Home", "School", "Community", "Telehealth"] as const;
export const bookingDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const;
export const bookingTimes = ["Any time", "Morning", "Afternoon"] as const;
export const changeKinds = ["time", "telehealth", "location", "therapist"] as const;
export const activityStatuses = ["Completed", "Partially Completed", "Skipped", "Unable"] as const;
export const uploadTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;
export const docCategories = [
  "Referral",
  "NDIS Plan",
  "Previous Assessment",
  "Consent",
  "Other",
] as const;
/** Kept under what the web host accepts in one request. */
export const MAX_UPLOAD = 4 * 1024 * 1024;

export type PortalAppointment = {
  id: string;
  ref: string;
  start: string;
  end: string;
  service: string;
  clinician: string;
  mode: string;
  status: "Upcoming" | "Completed" | "Missed" | "Cancelled";
  detail: string;
  confirmed: boolean;
  telehealthJoinOpen: boolean;
  prep: string[];
  /** The service request it was for, when the visit records one. */
  needId: string | null;
  /** The plain summary from the therapist's signed note; empty until there is one. */
  summary: string;
  /** A change they asked for. Admin answers it; a declined one carries the reason. */
  changeRequest: {
    type: string;
    reason: string;
    status: "Asked" | "Times offered" | "Declined";
    answer: string;
    at: string;
  } | null;
  events: { at: string; actor: string; action: string; reason: string }[];
};

/** How a goal ended, as the clinician recorded it. Empty means no result was recorded. */
export type GoalResult =
  "" | "Achieved" | "Partly achieved" | "Not achieved" | "Changed" | "Stopped";

export type PortalPlan = {
  id: string;
  needId: string;
  /** False once it ended or a newer version replaced it: kept in the history, not followed. */
  current: boolean;
  start: string;
  /** When a newer version was signed, or the plan was finished. */
  ended: string | null;
  service: string;
  clinician: string;
  version: number;
  reviewDate: string;
  state: string;
  acknowledged: string | null;
  precautions: string;
  goals: {
    id: string;
    title: string;
    description: string;
    type: string;
    unit: string;
    baseline: string;
    current: string;
    target: string;
    result: GoalResult;
    points: { date: string; value: number }[];
  }[];
  activities: {
    id: string;
    name: string;
    instructions: string;
    frequency: string;
    dose: string;
    logs: { status: string; reason: string; at: string; review: string }[];
  }[];
};

export type PortalDocument = {
  id: string;
  needId: string | null;
  title: string;
  kind: string;
  date: string;
  version: string;
  unread: boolean;
  /** What was shared, ready to read; empty when there is nothing to open. */
  parts: { title: string; text: string }[];
};

export type PortalDischarge = { at: string; reason: string; advice: string };

/** One course of care, from the first visit or plan to discharge. */
export type HistoryTherapy = {
  id: string;
  service: string;
  /** Why it started, in the words of the request. */
  about: string;
  from: string | null;
  to: string | null;
  current: boolean;
  therapists: string[];
  discharge: PortalDischarge | null;
  /** The latest reading of every shared goal, across all versions of the plan. */
  goals: PortalPlan["goals"];
  /** Newest version first. */
  plans: PortalPlan[];
  /** Newest first; upcoming visits stay on Visits. */
  visits: PortalAppointment[];
  documents: PortalDocument[];
};

export type HistoryDto = {
  therapies: HistoryTherapy[];
  /** What can't be tied to one therapy for certain is listed here, never guessed. */
  other: { visits: PortalAppointment[]; documents: PortalDocument[] };
  sent: PortalDto["uploads"];
};

export type PortalDto = {
  /** Set once care has finished, until the patient comes back. */
  discharge: PortalDischarge | null;
  profile: {
    mrn: string;
    legalName: string;
    preferredName: string;
    pronouns: string;
    dob: string;
    email: string;
    phone: string;
    address: string;
    postal: string;
    postalSameAsHome: boolean;
    preferredLocation: string;
    emergency: { name: string; relationship: string; phone: string } | null;
    status: string;
  };
  prefs: {
    channel: string;
    time: string;
    language: string;
    interpreter: string;
    accessibility: string[];
    reminders: boolean;
  };
  funding: {
    program: string;
    number: string;
    revealed: boolean;
    type: string;
    start: string;
    end: string;
    status: string;
    verified: boolean;
    manager: string;
  } | null;
  careTeam: { service: string; clinician: string; status: string }[];
  representatives: {
    name: string;
    role: string;
    relationship: string;
    status: string;
    expires: string;
    scope: string[];
  }[];
  requests: {
    id: string;
    field: string;
    to: string;
    kind: string;
    status: string;
    reason: string;
    at: string;
  }[];
  appointments: PortalAppointment[];
  bookingRequests: {
    id: string;
    service: string;
    clinician: string;
    place: string;
    when: string;
    note: string;
    status: "Requested" | "Booked" | "Declined" | "Withdrawn";
    /** When it was booked for, or why it wasn't. */
    answer: string;
    at: string;
  }[];
  /** Services a new visit can be asked for now. */
  bookable: { needId: string; service: string; clinician: string }[];
  /** New times the team offered for a visit, waiting for a choice. */
  offers: {
    id: string;
    service: string;
    clinician: string;
    now: string;
    options: { index: number; start: string }[];
  }[];
  /** "Is another therapist OK?" while the usual one is away. */
  questions: { visitId: string; start: string; usual: string; cover: string }[];
  /** Changes to details, checked by the team before anything is updated. */
  updates: {
    id: string;
    kind: "health" | "contact" | "address";
    label: string;
    text: string;
    status: "Being checked" | "Question for you" | "Approved" | "Declined";
    question: string;
    reason: string;
    at: string;
  }[];
  plans: PortalPlan[];
  questionnaires: {
    id: string;
    title: string;
    status: string;
    items: { q: string; answer: string; na: boolean; required: boolean }[];
    at: string | null;
  }[];
  documents: PortalDocument[];
  uploads: { name: string; category: string; status: string; at: string }[];
  consents: {
    key: string;
    label: string;
    help: string;
    state: string;
    at: string | null;
    version: string;
    withdrawal: string | null;
  }[];
  actions: { kind: string; title: string; detail: string; tab: string }[];
  activity: { at: string; text: string }[];
};

/**
 * How far a goal has moved. The percentage is only known when the start, now and goal are all
 * numbers: a bar for "help from one person" would invent progress.
 */
export function goalProgress(g: { baseline: string; current: string; target: string }): {
  moved: boolean;
  percent: number | null;
} {
  const number = (v: string) => (/^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);
  const [from, now, to] = [number(g.baseline), number(g.current), number(g.target)] as const;
  if (from === null || now === null || to === null || from === to)
    return { moved: Boolean(g.current) && g.current !== g.baseline, percent: null };
  const percent = Math.round(Math.min(1, Math.max(0, (now - from) / (to - from))) * 100);
  return { moved: percent > 0, percent };
}

/* ------------------------------------------------------------------ actions */

const t = (n: number) => z.string().trim().max(n);

export const portalActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("profile"),
    preferredName: t(60),
    pronouns: z.union([z.literal(""), z.enum(pronounOptions)]),
    postal: t(200),
    postalSameAsHome: z.boolean(),
    preferredLocation: t(60),
  }),
  z.object({
    type: z.literal("identity"),
    field: z.enum(["Legal first name", "Legal last name", "Date of birth"]),
    to: t(120),
    reason: t(300),
  }),
  z.object({
    type: z.literal("contact"),
    field: z.enum(["phone", "email"]),
    to: t(120).min(3),
  }),
  z.object({
    type: z.literal("address"),
    street: t(120).min(3, "Enter the street address"),
    suburb: t(60).min(2, "Enter the suburb"),
    postcode: z.string().regex(/^4\d{3}$/, "Enter a Queensland postcode"),
  }),
  z.object({ type: z.literal("health"), text: t(600).min(5, "Tell us what changed") }),
  z.object({
    type: z.literal("update-reply"),
    id: t(60),
    text: t(600).min(1, "Write an answer"),
  }),
  z.object({ type: z.literal("withdraw"), id: t(60) }),
  z.object({
    type: z.literal("prefs"),
    channel: z.enum(contactChannels),
    time: z.enum(contactTimes),
    language: t(60),
    interpreter: z.enum(["Yes", "No", "Unsure"]),
    accessibility: z.array(z.enum(accessibilityOptions)).max(5),
    reminders: z.boolean(),
  }),
  z.object({ type: z.literal("reveal"), confirm: z.literal(true) }),
  z.object({
    type: z.literal("booking"),
    needId: t(60).min(1, "Choose a service"),
    place: z.enum(bookingPlaces),
    days: z.array(z.enum(bookingDays)).max(5),
    time: z.enum(bookingTimes),
    note: t(400),
  }),
  z.object({ type: z.literal("booking-withdraw"), id: t(60) }),
  z.object({ type: z.literal("confirm"), appointmentId: t(40) }),
  z.object({
    type: z.literal("change"),
    appointmentId: t(60),
    kind: z.enum(changeKinds),
    reason: t(400).min(3, "Tell us what would suit you"),
  }),
  z.object({
    type: z.literal("cancel"),
    appointmentId: t(60),
    reason: z.enum(cancelReasons),
    note: t(300),
    /** They read that this counts as a late cancellation. */
    lateOk: z.boolean(),
  }),
  z.object({ type: z.literal("pick"), id: t(60), option: z.number().int().min(0).max(20) }),
  z.object({ type: z.literal("pick-none"), id: t(60), text: t(300) }),
  z.object({ type: z.literal("cover"), visitId: t(60), agreed: z.boolean() }),
  z.object({ type: z.literal("acknowledge"), planId: t(40), version: z.number().int().min(1) }),
  z.object({
    type: z.literal("activity"),
    planId: t(40),
    activityId: t(60),
    status: z.enum(activityStatuses),
    reason: t(400),
  }),
  z.object({
    type: z.literal("questionnaire"),
    id: t(60),
    answers: z.array(z.object({ answer: t(300), na: z.boolean() })).max(20),
    submit: z.boolean(),
  }),
  z.object({
    type: z.literal("clarify"),
    planId: t(40),
    text: t(800).min(5, "Write your question"),
  }),
  z.object({ type: z.literal("read"), id: t(80) }),
  z.object({
    type: z.literal("consent-withdraw"),
    key: t(40),
    reason: t(300),
  }),
]);
export type PortalAction = z.infer<typeof portalActionSchema>;

export const requestDecisionSchema = z.object({
  id: t(60),
  decision: z.enum(["Approve", "Reject"]),
  reason: t(300),
});
