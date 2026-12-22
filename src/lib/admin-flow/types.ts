/**
 * The admin workflow, from a new referral to a booked, attended and closed-off visit. One state,
 * shared by the admin screens, the therapist portal and the patient app, so a decision made on one
 * side shows on the others. Days ("d") count from the workflow's today (day 0); times are minutes after
 * midnight (see time.ts).
 */

export type Program = "NDIS" | "Early Childhood" | "Aged Care" | "DVA" | "Workers Comp" | "Private";
export const PROGRAMS: Program[] = [
  "NDIS",
  "Early Childhood",
  "Aged Care",
  "DVA",
  "Workers Comp",
  "Private",
];

export type Discipline = "OT" | "Speech" | "Physio" | "Psychology" | "Exercise Phys" | "Nursing";
export const DISCIPLINES: Discipline[] = [
  "OT",
  "Speech",
  "Physio",
  "Psychology",
  "Exercise Phys",
  "Nursing",
];
export const SERVICE_NAME: Record<Discipline, string> = {
  OT: "Occupational Therapy",
  Speech: "Speech Therapy",
  Physio: "Physiotherapy",
  Psychology: "Psychology",
  "Exercise Phys": "Exercise Physiology",
  Nursing: "Nursing",
};

export type Area = "North" | "South" | "East" | "West";
export const AREAS: Area[] = ["North", "South", "East", "West"];

export type VisitType = "Assessment" | "Session" | "Review" | "Discharge" | "Case conference";
export const VISIT_TYPES: VisitType[] = [
  "Assessment",
  "Session",
  "Review",
  "Discharge",
  "Case conference",
];
/** Medisense has no clinic: every visit is at one of these. */
export type Place = "Home" | "School" | "Community" | "Telehealth";
export const PLACES: Place[] = ["Home", "School", "Community", "Telehealth"];

export type Channel =
  "Website form" | "Phone call" | "Email" | "Fax" | "My Aged Care" | "From our team";
export const CHANNELS: Channel[] = [
  "Website form",
  "Phone call",
  "Email",
  "Fax",
  "My Aged Care",
  "From our team",
];

export const ADMINS = ["Jo Marsh", "Sam Rivera", "Morgan Blake"] as const;
export const ME = "Jo Marsh";
export const CLINICAL_LEAD = "Neil Hensley";

export interface Therapist {
  id: string;
  name: string;
  initials: string;
  discipline: Discipline;
  base: string;
  area: Area;
  children: boolean;
  blueCard: boolean;
  programs: Program[];
  /** Suburbs covered, beyond the base. */
  covers: string[];
  strengths: string[];
  /** Room for new clients. */
  room: number;
  /** Not working on the workflow's today, and why. */
  offToday?: string;
  /** On leave from this time today. */
  leaveFromMin?: number;
  /** Hours a week. */
  hours: number;
}

export interface Contact {
  name: string;
  relation: string;
  phone: string;
  method: "text" | "call" | "email";
  best?: string;
  email?: string;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  suburb: string;
  address: string;
  postcode: string;
  program: Program;
  discipline: Discipline;
  therapistId: string | null;
  contact: Contact;
  access?: string;
  diagnosis?: string;
  status: "active" | "needs-therapist" | "offered" | "on-hold" | "closed";
  /** The referral it came from. */
  referralId?: string;
  /** DVA referrals end after 12 sessions or on this day, whichever is first. */
  dva?: { used: number; total: number; endD: number };
  /** Health information a family sent, approved by admin, for the therapist to read. */
  healthInfo?: { text: string; d: number; read: boolean }[];
  preferences?: string;
  consentSigned: boolean;
  agreementSigned: boolean;
  safety?: string;
}

export type VisitStatus = "booked" | "done" | "cancelled" | "dna" | "offer" | "held";

export interface Visit {
  id: string;
  ref: string;
  patientId?: string;
  patient: string;
  program?: Program;
  therapistId: string;
  d: number;
  start: number;
  length: number;
  type: VisitType;
  place: Place;
  suburb?: string;
  status: VisitStatus;
  closedOff: boolean;
  /** "Session 4 of 8" */
  label?: string;
  confirmed?: boolean;
  changeRequested?: boolean;
  /** Where a cancelled visit went. */
  movedTo?: string;
  /** Minutes and kilometres from the visit before. */
  travel?: { min: number; km: number };
  bookedBy?: string;
  bookedD?: number;
  note?: string;
  offerUntil?: string;
  heldFor?: string;
}

export type Stage = "needs-review" | "needs-info" | "ready" | "waitlisted" | "declined" | "matched";

export type Decision = "accept" | "waitlist" | "decline";

export interface ServiceRequest {
  discipline: Discipline;
  /** "Fortnightly" */
  freq: string;
  places: string;
  urgency: string;
  decision?: Decision;
  reason?: string;
  reviewD?: number;
}

export interface Check {
  label: string;
  ok: boolean | "pending";
}

export interface Pill {
  label: string;
  tone: "healthy" | "watch" | "over" | "neutral";
}

export interface Offer {
  therapistId: string;
  times: { d: number; start: number }[];
  chosen: number;
  note: string;
  sentD: number;
  sentMin: number;
  answerByD: number;
  answerByMin: number;
  status: "waiting" | "accepted" | "declined" | "suggested";
  reply?: string;
  visitId?: string;
}

export interface Referral {
  id: string;
  /**
   * The website referral this came from (its database id), when it came in through the website
   * form. Decisions here are copied back to it, so the referrer's tracking link and the patient app
   * show the same status.
   */
  liveId?: string;
  first: string;
  last: string;
  age: number;
  dob: string;
  suburb: string;
  address: string;
  postcode: string;
  program: Program;
  channel: Channel;
  cameBy: string;
  referrer: { type: string; name: string; org?: string; email?: string; phone?: string };
  receivedD: number;
  receivedMin: number;
  stage: Stage;
  owner: string | null;
  checks: Check[];
  pills: Pill[];
  /** "4 business days · no owner" */
  waitNote?: string;
  diagnosis: string;
  planLine?: string;
  planType?: string;
  services: ServiceRequest[];
  visitsAt: string;
  signatory: string;
  booksVisits: string;
  bookingContact: Contact;
  coordinator?: Contact;
  behaviours: string | null;
  risk: string | null;
  present: string | null;
  clinicalCheck?: { by: string; min: number; note: string };
  goals?: string;
  comments?: string;
  activity: { text: string; d: number; min: number }[];
  documents: { name: string; meta: string; kind: "email" | "file" }[];
  declineReason?: string;
  patientId?: string;
  offer?: Offer;
  /** Days waiting in Ready to match, Waitlisted or Declined lists. */
  note?: string;
  acceptedD?: number;
  acceptedMin?: number;
}

export type ChangeKind = "time" | "telehealth" | "location" | "therapist" | "cancel";

export interface ChangeOption {
  d: number;
  start: number;
  note: string;
  tag?: "Best" | "Tight";
}

export interface ChangeRequest {
  id: string;
  patientId?: string;
  patient: string;
  program: Program;
  discipline: Discipline;
  therapistId: string;
  kind: ChangeKind;
  summary: string;
  detail: string;
  from: { name: string; relation: string; via: string };
  words: string;
  receivedD: number;
  receivedMin: number;
  status: "new" | "waiting" | "done" | "declined";
  visitId?: string;
  booked: { d: number; start: number; type: VisitType; place: Place; suburb: string };
  asked: string;
  options: ChangeOption[];
  offered?: number[];
  outcome?: string;
}

export interface MissedCase {
  id: string;
  patientId?: string;
  patient: string;
  program: Program;
  discipline: Discipline;
  therapistId: string;
  contact: Contact;
  what: "cancelled" | "dna";
  summary: string;
  streak: number;
  shortNotice: boolean;
  next: { title: string; sub: string };
  whenD: number;
  whenMin?: number;
  status: "new" | "open" | "on-hold" | "rebooked" | "closed";
  holdUntilD?: number;
  history: { title: string; sub: string }[];
  todo: { label: string; done: boolean }[];
  suggestion: string;
  outcome?: string;
}

export interface CloseOffItem {
  id: string;
  therapistId: string;
  patient: string;
  /** Business days since the visit. Late once past 2. */
  bdAgo: number;
  type: VisitType;
  place: Place;
  startedNotEnded?: boolean;
}

export interface Reminder {
  therapistId: string;
  text: string;
  sub: string;
  d: number;
  by: "auto" | "admin" | "lead";
}

export interface Incident {
  id: string;
  patient: string;
  program: Program;
  discipline: Discipline;
  therapistId: string;
  title: string;
  sub: string;
  reportable: "unsure" | "yes" | "no";
  reportableNote: string;
  holder: string;
  openDays: number;
  status: "open" | "escalated" | "closed";
}

export interface ClinicalLoad {
  therapistId: string;
  reports: number;
  plans: number;
  tasks: number;
  reminded?: string;
  items: { kind: "report" | "plan" | "task"; title: string; sub: string; tag: string }[];
}

export interface AppRequest {
  id: string;
  patientId?: string;
  patient: string;
  program: Program;
  discipline: Discipline;
  therapistId: string;
  kind: "health" | "contact" | "address";
  summary: string;
  from: { name: string; relation: string };
  receivedD: number;
  receivedMin: number;
  words: string;
  now: { label: string; value: string };
  after: string;
  goes: { icon: "file" | "bell" | "lock" | "calendar"; text: string }[];
  status: "new" | "approved" | "declined" | "asked";
}

export interface FailedText {
  id: string;
  patient: string;
  program: Program;
  sub: string;
  message: string;
  sentD: number;
  sentMin: number;
  to: { name: string; relation: string; number: string };
  reason: "short" | "not-in-service" | "landline" | "phone-off" | "stop";
  body: string;
  heldUp: string;
  status: "open" | "fixed";
}

export interface LeavePlan {
  kind: "move" | "cover" | "offer" | null;
  label: string;
  sub: string;
}

export interface LeaveClash {
  id: string;
  d: number;
  start: number;
  patient: string;
  program: Program;
  label?: string;
  type: VisitType;
  place: string;
  plan: LeavePlan | null;
  options: LeavePlan[];
}

export interface LeaveRequest {
  id: string;
  therapistId: string;
  type: string;
  fromD: number;
  toD: number;
  fromMin?: number;
  workDays: number;
  askedD: number;
  via: string;
  status: "pending" | "approved" | "declined";
  clashes: LeaveClash[];
  team?: { name: string; value: string }[];
  also?: { label: string; value: string }[];
}

export interface AuditEvent {
  id: string;
  d: number;
  min: number;
  who: string;
  role: string;
  action: string;
  tone: "neutral" | "healthy" | "available" | "over" | "watch" | "muted";
  record: string;
  patient: string;
  details: string;
  unusual?: boolean;
}

export interface Notice {
  id: string;
  /** A therapist id, a patient id, or "admin". */
  to: string;
  title: string;
  body: string;
  d: number;
  min: number;
  read?: boolean;
}

export interface Task {
  id: string;
  title: string;
  owner: string;
  dueD: number;
  done: boolean;
  source: string;
}

export interface FlowState {
  version: number;
  /** Goes up on every save, so a screen can ask "has anything changed?" without the whole state. */
  rev?: number;
  /** The day 0 this state was seeded for (YYYY-MM-DD); a new day starts from a fresh seed. */
  seededFor?: string;
  therapists: Therapist[];
  patients: Patient[];
  visits: Visit[];
  referrals: Referral[];
  changes: ChangeRequest[];
  missed: MissedCase[];
  closeOff: CloseOffItem[];
  reminders: Reminder[];
  incidents: Incident[];
  clinical: ClinicalLoad[];
  appRequests: AppRequest[];
  texts: FailedText[];
  leave: LeaveRequest[];
  audit: AuditEvent[];
  notices: Notice[];
  tasks: Task[];
  /** Done by the admin team today, for the home page. */
  doneToday: number;
  /** Month figures that already happened before the workflow's today. */
  month: { dna: number; cancelled: number; shortNotice: number; rebookedWeek: number };
}
