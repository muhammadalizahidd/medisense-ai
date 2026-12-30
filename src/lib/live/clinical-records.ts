import type { AssessRow } from "./assess";
import { csvCell } from "./csv";
import type { EpisodeRow, ReportRow, ReportState } from "./progress";
import type { SessionRow } from "./sessions";
import type { PlanRow } from "./tplan";

/**
 * The Clinical records list: every kind of record as the same kind of row, so one table, one
 * search and one set of filters serve them all. Statuses only, never note text.
 */

export type RecordTab = "assessments" | "plans" | "sessions" | "reviews" | "discharges" | "reports";
export type RecordTone = "over" | "watch" | "healthy" | "available" | "neutral";

/** One more thing worth knowing about a record, shown in its own column. */
export type RecordFact = {
  text: string;
  /** What the column sorts by. */
  sort: number | string | null;
  /** 0 to 100, drawn as a small bar beside the words. */
  bar?: number;
  tone?: RecordTone;
};

export type ClinicalRow = {
  id: string;
  /** Where it opens, or null when there is nothing to open yet. */
  href: string | null;
  patientHref: string | null;
  patient: string;
  mrn: string;
  title: string;
  sub: string;
  therapist: string;
  discipline: string;
  /** NDIS, Aged Care and so on; empty when this list doesn't carry it. */
  program: string;
  /** In the order of RECORD_FACTS for its tab. */
  facts: RecordFact[];
  /** The date the row is filed under: due, visit or signing, as an ISO time. Empty when none. */
  at: string;
  status: string;
  tone: RecordTone;
  group: string;
};

export type ClinicalLists = {
  assessments: AssessRow[];
  plans: PlanRow[];
  sessions: SessionRow[];
  episodes: EpisodeRow[];
  reports: ReportRow[];
};

export const RECORD_TABS: { id: RecordTab; label: string; noun: string; date: string }[] = [
  { id: "assessments", label: "Assessments", noun: "Assessment", date: "Due or signed" },
  { id: "plans", label: "Plans and goals", noun: "Plan", date: "Review" },
  { id: "sessions", label: "Sessions", noun: "Session", date: "Visit" },
  { id: "reviews", label: "Reviews", noun: "Review", date: "Due" },
  { id: "discharges", label: "Discharges", noun: "Discharge", date: "" },
  { id: "reports", label: "Reports and letters", noun: "Document", date: "Due" },
];

/** The extra columns of each tab. */
export const RECORD_FACTS: Record<RecordTab, readonly string[]> = {
  assessments: ["Progress", "Risk"],
  plans: ["Goals achieved", "Sessions planned"],
  sessions: [],
  reviews: ["Goals improving"],
  discharges: ["Goals achieved"],
  reports: [],
};

/** A share of goals as words and a bar; a plan with no goals has neither. */
const share = (n: number, of: number): RecordFact =>
  of > 0
    ? { text: `${n} of ${of}`, sort: n / of, bar: Math.round((n / of) * 100) }
    : { text: "None yet", sort: null };

export const RECORD_GROUPS: Record<RecordTab, { id: string; label: string; alert?: boolean }[]> = {
  assessments: [
    { id: "overdue", label: "Overdue", alert: true },
    { id: "awaiting", label: "To review or sign" },
    { id: "draft", label: "In progress" },
    { id: "signed", label: "Signed" },
    { id: "cancelled", label: "Cancelled" },
  ],
  plans: [
    { id: "review", label: "Review overdue", alert: true },
    { id: "soon", label: "Review in 14 days" },
    { id: "none", label: "No plan yet" },
    { id: "draft", label: "Draft" },
    { id: "active", label: "Active, review later" },
    { id: "ended", label: "Ended" },
  ],
  sessions: [
    { id: "unsigned", label: "Note not signed", alert: true },
    { id: "coming", label: "Coming up" },
    { id: "signed", label: "Signed" },
    { id: "missed", label: "Cancelled or did not attend" },
  ],
  reviews: [
    { id: "due", label: "Overdue", alert: true },
    { id: "coming", label: "Coming up" },
  ],
  discharges: [],
  reports: [
    { id: "overdue", label: "Overdue", alert: true },
    { id: "draft", label: "Not signed" },
    { id: "signed", label: "Signed" },
    { id: "ended", label: "Replaced or withdrawn" },
  ],
};

export const finalReport = (status: ReportState) =>
  ["Signed", "Released", "Superseded", "Withdrawn"].includes(status);

const record = (clientId: string) => `/care/records/${clientId}`;

function assessment(a: AssessRow, now: number): ClinicalRow {
  const signed = a.status === "Finalised" || a.status === "Amended";
  const cancelled = a.status === "Cancelled";
  const late = !signed && !cancelled && !!a.due && Date.parse(a.due) < now;
  const waiting = a.status === "Pending Review" || a.status === "Pending Signature";
  return {
    id: a.id,
    href: `/care/assessments/${a.id}`,
    patientHref: record(a.clientId),
    patient: a.participant,
    mrn: a.participantId,
    title: `${a.discipline} assessment`,
    sub: [a.purpose, a.ref].filter(Boolean).join(" · "),
    therapist: a.clinician,
    discipline: a.discipline,
    program: a.group ?? "",
    facts: [
      signed
        ? { text: "Complete", sort: 100, bar: 100 }
        : { text: `${a.progress ?? 0}%`, sort: a.progress ?? 0, bar: a.progress ?? 0 },
      {
        text: a.risk || "Unknown",
        sort: a.risk || null,
        tone: a.risk === "Escalated" ? "over" : a.risk === "Concern" ? "watch" : "neutral",
      },
    ],
    at: a.signedAt ?? a.due ?? a.updatedAt,
    status: late ? `Overdue · ${a.status.toLowerCase()}` : a.status,
    tone: late
      ? "over"
      : signed
        ? "healthy"
        : cancelled
          ? "neutral"
          : waiting
            ? "watch"
            : "available",
    group: late
      ? "overdue"
      : signed
        ? "signed"
        : cancelled
          ? "cancelled"
          : waiting
            ? "awaiting"
            : "draft",
  };
}

/** How far ahead a review counts as coming up, as on Clinical oversight. */
const REVIEW_AHEAD_DAYS = 14;

function plan(p: PlanRow, now: number): ClinicalRow {
  const active = ["Active", "Under Review", "Paused"].includes(p.state);
  const ended = ["Superseded", "Completed", "Discontinued"].includes(p.state);
  const group = !p.id
    ? "none"
    : p.reviewOverdue
      ? "review"
      : active
        ? p.reviewDate && Date.parse(p.reviewDate) <= now + REVIEW_AHEAD_DAYS * 86_400_000
          ? "soon"
          : "active"
        : ended
          ? "ended"
          : "draft";
  return {
    id: p.id ?? `${p.clientId}-${p.needId}`,
    href: p.id ? `/care/plans/${p.id}` : null,
    patientHref: record(p.clientId),
    patient: p.participant,
    mrn: p.participantId,
    title: p.id ? `${p.discipline} plan · version ${p.version}` : `${p.discipline} · no plan yet`,
    sub: p.id ? [p.support, p.ref].filter(Boolean).join(" · ") : p.support,
    therapist: p.clinician,
    discipline: p.discipline,
    program: p.program ?? "",
    facts: p.id
      ? [
          share(p.achieved, p.goals),
          p.planned
            ? { text: String(p.planned), sort: p.planned }
            : { text: "Not set", sort: null },
        ]
      : [
          { text: "–", sort: null },
          { text: "–", sort: null },
        ],
    at: p.reviewDate,
    status: p.reviewOverdue ? "Review overdue" : p.state,
    tone:
      group === "review" ? "over" : active ? "healthy" : group === "ended" ? "neutral" : "watch",
    group,
  };
}

function session(s: SessionRow, now: number): ClinicalRow {
  const missed = s.attendance === "Cancelled" || s.attendance === "No Show";
  const signed = s.record === "Signed" || s.record === "Amended";
  const coming = !signed && !missed && Date.parse(s.end) > now;
  const group = missed ? "missed" : signed ? "signed" : coming ? "coming" : "unsigned";
  return {
    id: s.id,
    href: `/care/sessions/${s.id}`,
    patientHref: record(s.clientId),
    patient: s.participant,
    mrn: s.participantId,
    title: s.purpose || "Session",
    sub: [s.mode, s.series ? `session ${s.series.index} of ${s.series.total}` : "", s.apt || s.ref]
      .filter(Boolean)
      .join(" · "),
    therapist: s.therapist,
    discipline: s.discipline,
    program: s.group ?? "",
    facts: [],
    at: s.start,
    status: missed
      ? s.attendance === "No Show"
        ? "Did not attend"
        : "Cancelled"
      : signed
        ? `Note ${s.record.toLowerCase()}`
        : coming
          ? s.attendance === "Scheduled"
            ? "Booked"
            : s.attendance
          : "Note not signed",
    tone:
      group === "missed"
        ? "neutral"
        : group === "signed"
          ? "healthy"
          : group === "coming"
            ? "available"
            : "over",
    group,
  };
}

const episode = (e: EpisodeRow) => ({
  id: e.id,
  href: `/care/progress/${encodeURIComponent(e.id)}`,
  patientHref: null,
  patient: e.participant,
  mrn: e.participantId,
  therapist: e.clinician,
  discipline: e.discipline,
  program: "",
});

const ended = (e: EpisodeRow) => e.state === "Discharged" || e.state === "Closed";

const review = (e: EpisodeRow): ClinicalRow => ({
  ...episode(e),
  title: `${e.discipline} review`,
  sub: e.service,
  facts: [share(e.improving, e.goals)],
  at: e.reviewDue ?? "",
  status: e.reviewOverdue ? "Overdue" : e.state === "Under Review" ? "Under review" : "Coming up",
  tone: e.reviewOverdue ? "over" : "available",
  group: e.reviewOverdue ? "due" : "coming",
});

const discharge = (e: EpisodeRow): ClinicalRow => ({
  ...episode(e),
  title: `${e.discipline} · ${e.state.toLowerCase()}`,
  sub: e.service,
  facts: [share(e.achieved, e.goals)],
  at: "",
  status: e.reportStatus !== "No report" ? `Report: ${e.reportStatus}` : e.state,
  tone: "neutral",
  group: "ended",
});

function report(r: ReportRow): ClinicalRow {
  const over = r.status === "Superseded" || r.status === "Withdrawn";
  const group = r.overdue ? "overdue" : over ? "ended" : finalReport(r.status) ? "signed" : "draft";
  return {
    id: r.id,
    href: `/care/progress/reports/${r.id}`,
    patientHref: null,
    patient: r.participant,
    mrn: r.participantId,
    title: r.type,
    sub: [r.purpose, r.ref].filter(Boolean).join(" · "),
    therapist: r.author,
    discipline: r.discipline,
    program: "",
    facts: [],
    at: r.dueAt,
    status: r.overdue ? `Overdue · ${r.status.toLowerCase()}` : r.status,
    tone:
      group === "overdue"
        ? "over"
        : group === "signed"
          ? "healthy"
          : group === "ended"
            ? "neutral"
            : "watch",
    group,
  };
}

const rank: Record<RecordTone, number> = {
  over: 0,
  watch: 1,
  available: 2,
  healthy: 3,
  neutral: 4,
};

/** The rows of each tab, what needs attention first. */
export function clinicalRows(lists: ClinicalLists, now: number): Record<RecordTab, ClinicalRow[]> {
  const sort = (rows: ClinicalRow[]) =>
    rows.sort((a, b) => {
      if (a.tone !== b.tone) return rank[a.tone] - rank[b.tone];
      // Late and coming work runs from the oldest date; finished work from the newest.
      return rank[a.tone] < 3 ? a.at.localeCompare(b.at) : b.at.localeCompare(a.at);
    });
  return {
    assessments: sort(lists.assessments.map((a) => assessment(a, now))),
    plans: sort(lists.plans.map((p) => plan(p, now))),
    sessions: sort(lists.sessions.map((s) => session(s, now))),
    reviews: sort(lists.episodes.filter((e) => e.reviewDue && !ended(e)).map(review)),
    discharges: sort(lists.episodes.filter(ended).map(discharge)),
    reports: sort(lists.reports.map(report)),
  };
}

/* ------------------------------------------------------------------ work in progress */

/** Plans being worked to, and assessments not finished: the same groups the Records tabs count. */
export const IN_PROGRESS: Record<"plans" | "assessments", readonly string[]> = {
  plans: ["review", "soon", "active"],
  assessments: ["overdue", "awaiting", "draft"],
};

/** The Dashboard's and Clinical's figures for plans and assessments. */
export function workInProgress(
  lists: Pick<ReturnType<typeof clinicalRows>, "plans" | "assessments">,
) {
  const plans = lists.plans.filter((r) => IN_PROGRESS.plans.includes(r.group));
  const assessments = lists.assessments.filter((r) => IN_PROGRESS.assessments.includes(r.group));
  const n = (rows: ClinicalRow[], group: string) => rows.filter((r) => r.group === group).length;
  return {
    plans,
    assessments,
    reviewOverdue: n(plans, "review"),
    reviewSoon: n(plans, "soon"),
    noPlan: n(lists.plans, "none"),
    planDrafts: n(lists.plans, "draft"),
    overdue: n(assessments, "overdue"),
    awaiting: n(assessments, "awaiting"),
    draft: n(assessments, "draft"),
    /** What to look at first: the oldest late work, then what is due soonest. */
    next: [
      ...plans.filter((r) => r.group !== "active"),
      ...assessments.filter((r) => r.group !== "draft"),
    ].sort(
      (a, b) =>
        Number(b.tone === "over") - Number(a.tone === "over") ||
        (a.at || "9").localeCompare(b.at || "9"),
    ),
  };
}

export function clinicalCsv(rows: ClinicalRow[]) {
  const head = ["Patient", "MRN", "Record", "Details", "Program", "Therapist", "Date", "Status"];
  return [
    head,
    ...rows.map((r) => [
      r.patient,
      r.mrn,
      r.title,
      r.sub,
      r.program,
      r.therapist,
      r.at.slice(0, 10),
      r.status,
    ]),
  ]
    .map((line) => line.map(csvCell).join(","))
    .join("\r\n");
}

/* ------------------------------------------------------------------ audit log */

export type AuditRow = {
  id: string;
  at: string;
  who: string;
  role: string;
  action: AuditKind;
  /** The record and what was done, as it was written at the time. */
  what: string;
  patient: string;
  patientHref: string | null;
  /** Why it stands out, by a rule. Null for ordinary events. */
  unusual: string | null;
};

const KINDS = [
  ["Signed", /\b(co-?signed|signed|finalised|approved)\b/i],
  ["Exported", /\b(export(ed)?|download(ed)?)\b/i],
  ["Shared", /\b(shared|sent|released|emailed)\b/i],
  ["Viewed", /\b(opened|viewed)\b/i],
  ["Reminded", /\breminded\b/i],
  ["Escalated", /\bescalated\b/i],
  ["Created", /\b(added|created|started|recorded|booked|registered)\b/i],
] as const;
export type AuditKind = (typeof KINDS)[number][0] | "Changed";
export const auditKinds: AuditKind[] = [...KINDS.map(([k]) => k), "Changed"];

export const auditKind = (text: string): AuditKind =>
  KINDS.find(([, re]) => re.test(text))?.[0] ?? "Changed";

/** Opening this many different patients' records in a day stands out. */
export const MANY_RECORDS = 40;

/** Marks bulk exports, and anyone who opened an unusual number of records in one day. */
export function markUnusual(rows: AuditRow[]): AuditRow[] {
  const opened = new Map<string, Set<string>>();
  const key = (r: AuditRow) => `${r.who}|${r.at.slice(0, 10)}`;
  for (const r of rows)
    if (r.action === "Viewed")
      opened.set(key(r), (opened.get(key(r)) ?? new Set<string>()).add(r.patient));
  return rows.map((r) => {
    if (r.action === "Exported" && r.patient === "All patients")
      return { ...r, unusual: "Export covering every patient" };
    const n = r.action === "Viewed" ? (opened.get(key(r))?.size ?? 0) : 0;
    return n > MANY_RECORDS ? { ...r, unusual: `Opened ${n} patients' records that day` } : r;
  });
}
