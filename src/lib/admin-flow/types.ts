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

export type Discipline =
  | "OT"
  | "Speech"
  | "Physio"
  | "Psychology"
  | "Exercise Phys"
  | "Nursing"
  | "Podiatry"
  | "Dietetics"
  | "Trauma Therapy";
export const DISCIPLINES: Discipline[] = [
  "OT",
  "Speech",
  "Physio",
  "Psychology",
  "Exercise Phys",
  "Nursing",
  "Podiatry",
  "Dietetics",
  "Trauma Therapy",
];
export const SERVICE_NAME: Record<Discipline, string> = {
  OT: "Occupational Therapy",
  Speech: "Speech Therapy",
  Physio: "Physiotherapy",
  Psychology: "Psychology",
  "Exercise Phys": "Exercise Physiology",
  Nursing: "Nursing",
  Podiatry: "Podiatry",
  Dietetics: "Dietetics",
  "Trauma Therapy": "Trauma Therapy",
};
export const PRACTITIONER: Record<Discipline, string> = {
  OT: "Occupational Therapist",
  Speech: "Speech Pathologist",
  Physio: "Physiotherapist",
  Psychology: "Psychologist",
  "Exercise Phys": "Exercise Physiologist",
  Nursing: "Nurse",
  Podiatry: "Podiatrist",
  Dietetics: "Dietitian",
  "Trauma Therapy": "Trauma Therapist",
};

/** Medisense works in two regions: Brisbane North and Brisbane South. */
export type Area = "North" | "South";
export const AREAS: Area[] = ["North", "South"];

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

/** Names in the starting data only. Screens and actions ask `adminsOf` and `leadOf`. */
export const ADMINS = ["Jo Marsh", "Sam Rivera", "Morgan Blake"] as const;
export const ME = "Jo Marsh";
export const CLINICAL_LEAD = "Neil Hensley";

/** Working hours on one weekday (1 Monday to 5 Friday), as minutes after midnight. */
export interface DayHours {
  wd: number;
  start: number;
  end: number;
}

export type CheckKind =
  "ahpra" | "insurance" | "blue-card" | "ndis" | "car" | "first-aid" | "manual";

export interface CheckFile {
  name: string;
  size: string;
  /** The uploaded copy, when it's small enough to keep with the record. */
  data?: string;
}

/** One registration or check. Whether it has expired is worked out from the date, never stored. */
export interface StaffCheck {
  kind: CheckKind;
  /** "Occupational therapy · OCC0001873" */
  detail: string;
  expiryD: number | null;
  state: "verified" | "review" | "missing" | "rejected";
  file?: CheckFile;
  sentD?: number;
  checkedBy?: string;
  checkedD?: number;
  remindedD?: number;
  askedD?: number;
  rejectReason?: string;
  /** What the clinical lead confirms by ticking the row. */
  tick?: string;
  /** A newer copy waiting for review; the current one counts until its own expiry. */
  renewal?: { detail: string; expiryD: number; file: CheckFile; sentD: number };
}

/** Active, or why someone isn't: "invited" and "pending" can't be booked at all. */
export type StaffStatus = "active" | "pending" | "invited" | "paused" | "inactive";

export interface Therapist {
  id: string;
  name: string;
  initials: string;
  discipline: Discipline;
  base: string;
  area: Area;
  children: boolean;
  programs: Program[];
  /** Suburbs covered, beyond the base. */
  covers: string[];
  strengths: string[];
  staffId: string;
  email: string;
  phone: string;
  level: "Graduate" | "Clinician" | "Senior";
  employment: string;
  startD: number;
  supervisor: string;
  status: StaffStatus;
  week: DayHours[];
  /** Approved hours that start later, or apply for a set period. */
  weekChanges: { fromD: number; toD: number | null; week: DayHours[] }[];
  maxDrive: number;
  maxVisits: number;
  sessionMin: number;
  reviewMin: number;
  settings: { place: Place; ok: boolean; rule: string }[];
  services: { name: string; ok: boolean }[];
  caseload: number;
  limit: number;
  /** Places left for new patients. */
  room: number;
  mix: { program: Program; n: number }[];
  checks: StaffCheck[];
  leave: {
    annual: { left: number; of: number };
    personal: { left: number; of: number };
    training: number;
  };
  history: { text: string; sub: string; d: number }[];
  onboarding?: { label: string; done: boolean }[];
  leaving?: LeavingPlan;
  /** The saved reply families get while the therapist is away. */
  away?: { fromD: number; toD: number; text: string };
}

export interface LeavingPlan {
  lastD: number;
  /** HR only. */
  reason: string;
  status: "draft" | "confirmed";
  handover: { patient: string; therapistId: string | null }[];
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
  /** The patient record in the live system, once there is one. */
  liveClientId?: string;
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
  /** The change request a held time was offered for. */
  forChange?: string;
  /** The patient is under 18, so the visit needs a current Blue Card. */
  child?: boolean;
  /** The service, when it isn't the therapist's standard one. */
  service?: string;
  /** "every 2nd Fri" */
  repeat?: string;
  /** An assessment of someone already seen, not their first one. */
  reassess?: boolean;
  /** Part of the starting data: it starts and finishes on time by itself. */
  example?: boolean;
  /** The appointment in the therapist's live schedule that this visit is. */
  liveId?: string;
  /** The time that couldn't be added to the live schedule because something else holds it. */
  clash?: string;
  /** When the therapist started the visit in their portal. */
  startedMin?: number;
  /** The kind of community place, when the Dashboard counts it on its own. */
  venue?: "Daycare" | "Day program";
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
  /** The therapist who said yes to this service. */
  therapistId?: string;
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
  /** What the offer is for. Offers sent before 30 Dec 2026 have none of these. */
  discipline?: Discipline;
  length?: number;
  place?: Place;
  visitType?: VisitType;
  sentBy?: string;
}

/** An offer that didn't lead to a visit, kept so nobody is asked again without knowing. */
export interface PastOffer {
  therapistId: string;
  outcome: "declined" | "withdrawn" | "no-answer" | "accepted";
  reply?: string;
  sentD: number;
  endedD: number;
  discipline?: Discipline;
}

export interface Referral {
  id: string;
  /** Never reused, unlike the REF number, so the patient made from it can't be anyone else's. */
  uid?: string;
  /** The answers as typed, so opening the form again shows all of them. */
  form?: Record<string, string>;
  pastOffers?: PastOffer[];
  /**
   * A declined person hears in their portal, or from an admin when they have no account
   * ("waiting" until someone says they did).
   */
  told?: { state: "portal" | "waiting" | "done"; by?: string; how?: string; onD?: number };
  /** The decline in words meant for the person, not the short reason staff filter by. */
  declineMessage?: string;
  /**
   * The website referral this came from (its database id), when it came in through the website
   * form. Decisions here are copied back to it, so the person's own requests and the patient app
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
  documents: { name: string; meta: string; kind: "email" | "file"; id?: string }[];
  /** Where files added in the intake form are kept until there is a patient record. */
  fileKeys?: string[];
  declineReason?: string;
  patientId?: string;
  offer?: Offer;
  /** Days waiting in Ready to match, Waitlisted or Declined lists. */
  note?: string;
  acceptedD?: number;
  acceptedMin?: number;
  /** Came in for real, so its messages may be sent; the starting data's never are. */
  entered?: boolean;
  medicare?: string;
  /**
   * Sent from somebody's own account: therapy for themselves ("self") or care for a family member.
   * Missing on every other referral.
   */
  request?: {
    origin: "self" | "family";
    by: string;
    email: string;
    relationship?: string;
    /** The declined website referral it follows. */
    previousLiveId?: string;
  };
  /** The patient record in the live system it was matched to. */
  liveClientId?: string;
  /** Patient records it might match, found when it arrived. */
  liveMatches?: LiveMatch[];
  /** People a person has ruled out ("referral:REF-0143"), so they aren't suggested again. */
  notSame?: string[];
  /** The email it was read from. */
  emailId?: string;
}

/** A patient record that might be the person in a new referral. */
export interface LiveMatch {
  id: string;
  name: string;
  dob: string;
  phone: string;
  suburb: string;
  program: string;
  medicare?: string;
  mrn?: string;
  services: string[];
}

/** One answer read from an email, with the words it came from. */
export interface IntakeField {
  value: string;
  source: "email" | "letter" | "signature" | null;
  quote: string;
  /** False when a person should look at it: worked out, or not written plainly. */
  sure: boolean;
}
export type IntakeFields = Partial<Record<string, IntakeField>>;

export interface IntakeFile {
  id: string;
  name: string;
  size: string;
  mime: string;
  /** The words in it, when it could be read. */
  text?: string;
}

/** An email or fax sent to the referrals address, waiting for a person to check it. */
export interface IntakeEmail {
  id: string;
  from: { name: string; email: string };
  subject: string;
  body: string;
  via: "Email" | "Fax";
  receivedD: number;
  receivedMin: number;
  files: IntakeFile[];
  fields: IntakeFields;
  readBy: "ai" | "rules";
  status: "waiting" | "saved" | "not-referral";
  referralId?: string;
  by?: string;
}

export type MessageKey = "received" | "info" | "accepted" | "booked" | "waitlist" | "declined";
export interface MessageTemplate {
  on: boolean;
  subject: string;
  email: string;
  text: string;
}

/** A message about a referral: an email to the referrer and a text to the family or patient. */
export interface SentMessage {
  id: string;
  key: MessageKey;
  referralId: string;
  patient: string;
  d: number;
  min: number;
  state: "to-check" | "going" | "done" | "stopped";
  email: {
    name: string;
    to: string;
    subject: string;
    body: string;
    /** "tracked" went with the website referral's own acceptance email; "example" is never sent. */
    status:
      | "waiting"
      | "sending"
      | "sent"
      | "failed"
      | "no-service"
      | "no-address"
      | "tracked"
      | "example";
    openedD?: number;
    openedMin?: number;
  };
  text: { name: string; to: string; body: string; status: "no-service" | "no-number" };
}

/** A referral that was added to another one, kept whole. */
export interface MergedReferral {
  id: string;
  into: string;
  byName: string;
  d: number;
  copy: Referral;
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
  /** The day it was answered. */
  doneD?: number;
  asked: string;
  options: ChangeOption[];
  offered?: number[];
  outcome?: string;
  /** Sent by the portal because of leave, hours, a closure or a check, not asked for by a family. */
  cause?: "unwell" | "hours" | "closure" | "check" | "leave";
  urgent?: boolean;
}

/** A new visit asked for from the portal. Admin books it or says why not. */
export interface BookingRequest {
  id: string;
  patientId: string;
  patient: string;
  program: Program;
  discipline: Discipline;
  /** Who they see for this service now. */
  therapistId: string | null;
  place: Place;
  /** Weekdays that suit; empty means any. */
  days: string[];
  time: string;
  note: string;
  from: { name: string; relation: string };
  receivedD: number;
  receivedMin: number;
  status: "new" | "booked" | "declined" | "withdrawn";
  /** When it was booked for, or why it wasn't. */
  outcome?: string;
  visitId?: string;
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
  /** Which contact detail; older requests are always the phone number. */
  field?: "phone" | "email";
  address?: { street: string; suburb: string; postcode: string };
  summary: string;
  from: { name: string; relation: string };
  receivedD: number;
  receivedMin: number;
  words: string;
  now: { label: string; value: string };
  after: string;
  goes: { icon: "file" | "bell" | "lock" | "calendar"; text: string }[];
  status: "new" | "approved" | "declined" | "asked";
  /** What admin asked, the family's answer, and why it was declined. */
  question?: string;
  reply?: string;
  reason?: string;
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

/** What happens to one booked visit while its therapist is away. */
export interface LeavePlan {
  kind: "move" | "cover" | "telehealth" | "cancel";
  therapistId?: string;
  d?: number;
  start?: number;
  /** Set when the family must agree first (a new therapist). */
  family?: "to-ask" | "asked" | "agreed" | "declined";
}

export type LeaveType =
  "Annual leave" | "Personal or carer's leave" | "Training" | "Unpaid leave" | "Other";
export const LEAVE_TYPES: LeaveType[] = [
  "Annual leave",
  "Personal or carer's leave",
  "Training",
  "Unpaid leave",
  "Other",
];
export type LeavePart = "day" | "morning" | "afternoon" | "hours";

export interface LeaveRequest {
  id: string;
  therapistId: string;
  type: LeaveType;
  fromD: number;
  toD: number;
  part: LeavePart;
  /** The hours off each day, when it isn't the whole day. */
  fromMin?: number;
  toMin?: number;
  workDays: number;
  hours: number;
  askedD: number;
  via: string;
  status: "draft" | "pending" | "approved" | "taken" | "declined";
  /** For HR only; never shown to colleagues. */
  note?: string;
  away?: string;
  /** By visit id. A visit without one still needs a plan. */
  plans: Record<string, LeavePlan>;
  decidedBy?: string;
  decidedD?: number;
  declineReason?: string;
  certificateNeeded?: boolean;
}

/** A therapist's request to work different days or hours. The old hours stay until HR approves. */
export interface HoursRequest {
  id: string;
  therapistId: string;
  week: DayHours[];
  ongoing: boolean;
  fromD: number;
  toD: number | null;
  /** HR only. */
  reason: string;
  summary: string;
  askedD: number;
  status: "pending" | "approved" | "declined";
  decidedBy?: string;
  declineReason?: string;
}

/** Days Medisense is shut, for everyone or for some of the team. */
export interface Closure {
  id: string;
  name: string;
  fromD: number;
  toD: number;
  /** Closed from this time; missing means the whole day. */
  fromMin?: number;
  scope:
    | { kind: "everyone" }
    | { kind: "region"; area: Area }
    | { kind: "team"; discipline: Discipline; area?: Area }
    | { kind: "people"; ids: string[] };
  message: string;
  moved: number;
  toldD?: number;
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
  /** The visit it is about. */
  about?: string;
}

export interface Task {
  id: string;
  title: string;
  /** Null until someone takes it. */
  owner: string | null;
  dueD: number;
  done: boolean;
  source: string;
  patient?: string;
  program?: Program;
  /** The therapist whose patient or work it is about. */
  therapistId?: string;
}

/** A finished referral from the last weeks, kept for the Dashboard's counts. */
export interface PastReferral {
  id: string;
  patient: string;
  program: Program;
  discipline: Discipline;
  area: Area;
  therapistId?: string;
  receivedD: number;
  firstVisitD?: number;
}

export interface FlowState {
  version: number;
  /** Goes up on every save, so a screen can ask "has anything changed?" without the whole state. */
  rev?: number;
  /** The day 0 this state was seeded for (YYYY-MM-DD); a new day starts from a fresh seed. */
  seededFor?: string;
  /** The day the starting data was written around, YYYY-MM-DD. */
  startedOn?: string;
  /** Who works in the office now, read from the staff accounts each time the state is loaded. */
  team?: { admins: string[]; lead: string };
  therapists: Therapist[];
  patients: Patient[];
  visits: Visit[];
  referrals: Referral[];
  pastReferrals: PastReferral[];
  changes: ChangeRequest[];
  bookingRequests?: BookingRequest[];
  missed: MissedCase[];
  closeOff: CloseOffItem[];
  reminders: Reminder[];
  incidents: Incident[];
  clinical: ClinicalLoad[];
  appRequests: AppRequest[];
  texts: FailedText[];
  leave: LeaveRequest[];
  hoursRequests: HoursRequest[];
  closures: Closure[];
  /** Medisense's own hours by weekday (0 Sunday to 6 Saturday); a closed day has none. */
  openHours: DayHours[];
  intakeEmails?: IntakeEmail[];
  sentMessages?: SentMessage[];
  messageSettings?: Partial<Record<MessageKey, MessageTemplate>>;
  merged?: MergedReferral[];
  /** An unfinished Add a therapist form. */
  newTherapist?: Record<string, unknown>;
  audit: AuditEvent[];
  notices: Notice[];
  tasks: Task[];
  /** Done by the admin team today, for the home page. */
  doneToday: number;
  /** Month figures that already happened before the workflow's today. */
  /**
   * Every open patient with a therapist, laid over the saved record from the real patient records.
   * Someone with two therapists is one row, so totals count them once.
   */
  people?: { program: Program; therapistIds: string[] }[];
  month: { dna: number; cancelled: number; shortNotice: number; rebookedWeek: number };
}
