import { fromAuthored, fromAuthoredDeep } from "./authored";
import { dayFromIso, dayZero, flowDay, holdClock, nowMin } from "./time";
import { closeOffRows, therapistOf } from "./derive";
import type { FlowState, Program } from "./types";

/**
 * The clinical records admin can see: status and signed documents only, never note text or
 * drafts. Days are counted from the workflow's today, like the rest of the workflow.
 */

export type RecordTab = "assessments" | "plans" | "sessions" | "reviews" | "discharges" | "reports";
export type RecordTone = "over" | "watch" | "healthy" | "available" | "neutral";

export interface RecordRow {
  id: string;
  patientId?: string;
  patient: string;
  program: Program;
  title: string;
  sub: string;
  therapistId: string;
  d: number;
  status: string;
  tone: RecordTone;
  /** The status group the filter pills use. */
  group: string;
  signed: string;
  shared: string;
}

export const RECORD_TABS: { id: RecordTab; label: string; total: number; noun: string }[] = [
  { id: "assessments", label: "Assessments", total: 412, noun: "Assessment" },
  { id: "plans", label: "Plans and goals", total: 286, noun: "Plan" },
  { id: "sessions", label: "Sessions", total: 3904, noun: "Session" },
  { id: "reviews", label: "Reviews", total: 164, noun: "Review" },
  { id: "discharges", label: "Discharges", total: 97, noun: "Discharge" },
  { id: "reports", label: "Reports and letters", total: 518, noun: "Document" },
];

/** Organisation totals per status, so the pills agree with each tab's total. */
export const RECORD_GROUPS: Record<
  RecordTab,
  { id: string; label: string; count: number; alert?: boolean }[]
> = {
  assessments: [
    { id: "draft", label: "Draft", count: 9 },
    { id: "awaiting", label: "Awaiting signature", count: 6 },
    { id: "overdue", label: "Overdue", count: 3, alert: true },
    { id: "signed", label: "Signed", count: 394 },
  ],
  plans: [
    { id: "draft", label: "Draft", count: 4 },
    { id: "review", label: "Due for review", count: 5, alert: true },
    { id: "active", label: "Active", count: 171 },
    { id: "ended", label: "Ended", count: 106 },
  ],
  sessions: [
    { id: "closeoff", label: "Awaiting close-off", count: 24, alert: true },
    { id: "unsigned", label: "Note not signed", count: 11 },
    { id: "signed", label: "Signed", count: 3712 },
    { id: "missed", label: "Cancelled or did not attend", count: 157 },
  ],
  reviews: [
    { id: "due", label: "Not booked", count: 7, alert: true },
    { id: "booked", label: "Booked", count: 12 },
    { id: "signed", label: "Signed", count: 145 },
  ],
  discharges: [
    { id: "draft", label: "Draft", count: 2 },
    { id: "signed", label: "Signed", count: 95 },
  ],
  reports: [
    { id: "due", label: "Not started", count: 6, alert: true },
    { id: "draft", label: "Draft", count: 8 },
    { id: "signed", label: "Signed", count: 504 },
  ],
};

const r = (
  id: string,
  patientId: string | undefined,
  patient: string,
  program: Program,
  title: string,
  sub: string,
  therapistId: string,
  d: number,
  status: string,
  tone: RecordTone,
  group: string,
  signed = "—",
  shared = "—",
): RecordRow => ({
  id,
  patientId,
  patient,
  program,
  title,
  sub,
  therapistId,
  d,
  status,
  tone,
  group,
  signed,
  shared,
});

// Written for the authored day 0, like the seed; `written` puts them on the seed's calendar dates.
const WRITTEN: Record<RecordTab, RecordRow[]> = {
  assessments: [
    r(
      "ASM-00401",
      "mason-fernando",
      "Mason Fernando",
      "NDIS",
      "OT initial assessment",
      "Report",
      "sarah-thompson",
      -13,
      "Overdue · not signed",
      "over",
      "overdue",
      "Due Tue 15 Dec",
    ),
    r(
      "ASM-00498",
      "leah-park",
      "Leah Park",
      "Aged Care",
      "OT initial assessment",
      "Report",
      "sarah-thompson",
      0,
      "Draft",
      "neutral",
      "draft",
      "Due Mon 21 Dec",
    ),
    r(
      "ASM-00497",
      "walter-reid",
      "Walter Reid",
      "Aged Care",
      "Home modification assessment",
      "Report",
      "daniel-okafor",
      0,
      "Draft",
      "neutral",
      "draft",
      "Due Mon 21 Dec",
    ),
    r(
      "ASM-00489",
      "grace-okoye",
      "Grace Okoye",
      "Private",
      "Speech and language assessment",
      "Report",
      "liam-patel",
      -10,
      "Signed",
      "healthy",
      "signed",
      "Liam · Wed 9 Dec\nCo-signed: Neil · Thu 10 Dec",
      "Family · app",
    ),
    r(
      "ASM-00377",
      "isla-douglas",
      "Isla Douglas",
      "DVA",
      "OT initial assessment",
      "Report",
      "sarah-thompson",
      -150,
      "Signed",
      "healthy",
      "signed",
      "Sarah · Wed 22 Jul",
      "GP · Dr Lim",
    ),
    r(
      "ASM-00412",
      "harper-nguyen",
      "Harper Nguyen",
      "NDIS",
      "OT initial assessment",
      "Report · 1 addendum",
      "sarah-thompson",
      -71,
      "Signed · addendum",
      "healthy",
      "signed",
      "Sarah · Fri 9 Oct",
      "Family · app\nSupport coordinator",
    ),
  ],
  plans: [
    r(
      "TP-00151",
      "charlotte-anderson",
      "Charlotte Anderson",
      "NDIS",
      "Treatment plan v1",
      "Review visit Thu 10 Dec · plan not updated",
      "sarah-thompson",
      1,
      "Due for review",
      "watch",
      "review",
      "Sarah · Mon 7 Sep",
      "Family · app",
    ),
    r(
      "TP-00198",
      "harper-nguyen",
      "Harper Nguyen",
      "NDIS",
      "Treatment plan v1",
      "3 goals · 12 sessions, fortnightly",
      "sarah-thompson",
      -69,
      "Active",
      "healthy",
      "active",
      "Sarah · Fri 9 Oct\nReviewed: Neil · Mon 12 Oct",
      "Family · app",
    ),
    r(
      "TP-00204",
      "grace-okoye",
      "Grace Okoye",
      "Private",
      "Treatment plan v1",
      "2 goals · 8 sessions",
      "liam-patel",
      -7,
      "Active",
      "healthy",
      "active",
      "Liam · Thu 10 Dec",
      "Family · app",
    ),
    r(
      "TP-00209",
      "leah-park",
      "Leah Park",
      "Aged Care",
      "Treatment plan",
      "Waiting on the assessment",
      "sarah-thompson",
      0,
      "Draft",
      "neutral",
      "draft",
    ),
    r(
      "TP-00133",
      "isla-douglas",
      "Isla Douglas",
      "DVA",
      "Treatment plan v2",
      "12 DVA sessions · 10 used",
      "sarah-thompson",
      -120,
      "Active",
      "healthy",
      "active",
      "Sarah · Wed 19 Aug",
      "GP · Dr Lim",
    ),
  ],
  sessions: [],
  reviews: [
    r(
      "RV-00088",
      "harper-nguyen",
      "Harper Nguyen",
      "NDIS",
      "Goal review after session 6",
      "After Wed 23 Dec · with Sarah · Home",
      "sarah-thompson",
      6,
      "Not booked",
      "watch",
      "due",
    ),
    r(
      "RV-00091",
      "charlotte-anderson",
      "Charlotte Anderson",
      "NDIS",
      "Plan review",
      "Visit done Thu 10 Dec · plan not updated",
      "sarah-thompson",
      -7,
      "Plan not updated",
      "over",
      "due",
    ),
    r(
      "RV-00079",
      "isla-douglas",
      "Isla Douglas",
      "DVA",
      "DVA end-of-cycle review",
      "After session 12 · report goes to the GP",
      "sarah-thompson",
      13,
      "Booked",
      "available",
      "booked",
    ),
    r(
      "RV-00072",
      "grace-okoye",
      "Grace Okoye",
      "Private",
      "Goal review",
      "Signed Tue 1 Dec",
      "liam-patel",
      -16,
      "Signed",
      "healthy",
      "signed",
      "Liam · Tue 1 Dec",
      "Family · app",
    ),
  ],
  discharges: [
    r(
      "DC-00097",
      undefined,
      "Noah Bennett",
      "Private",
      "Discharge summary",
      "Goals met · 10 sessions",
      "sarah-thompson",
      -2,
      "Draft",
      "neutral",
      "draft",
    ),
    r(
      "DC-00096",
      undefined,
      "Evie Marsh",
      "NDIS",
      "Discharge summary",
      "Moved interstate",
      "jessica-nguyen",
      -9,
      "Signed",
      "healthy",
      "signed",
      "Jessica · Tue 8 Dec",
      "Family · app\nSupport coordinator",
    ),
    r(
      "DC-00095",
      undefined,
      "Frank Doyle",
      "DVA",
      "Discharge summary",
      "DVA cycle ended",
      "olivia-reyes",
      -16,
      "Signed",
      "healthy",
      "signed",
      "Olivia · Tue 1 Dec",
      "GP · Dr Pham",
    ),
  ],
  reports: [
    r(
      "RP-00518",
      "harper-nguyen",
      "Harper Nguyen",
      "NDIS",
      "NDIS progress report",
      "Due Mon 15 Feb 2027 · 4 weeks before the NDIS plan ends",
      "sarah-thompson",
      60,
      "Not started",
      "watch",
      "due",
    ),
    r(
      "RP-00517",
      "isla-douglas",
      "Isla Douglas",
      "DVA",
      "DVA end-of-cycle report",
      "After session 12 · to the GP",
      "sarah-thompson",
      13,
      "Not started",
      "watch",
      "due",
    ),
    r(
      "RP-00512",
      "mason-fernando",
      "Mason Fernando",
      "NDIS",
      "Assessment report",
      "2 days late",
      "sarah-thompson",
      -2,
      "Draft",
      "neutral",
      "draft",
    ),
    r(
      "RP-00509",
      "grace-okoye",
      "Grace Okoye",
      "Private",
      "Letter to school",
      "Speech goals for Term 1",
      "liam-patel",
      -6,
      "Signed",
      "healthy",
      "signed",
      "Liam · Fri 11 Dec",
      "School · email",
    ),
    r(
      "RP-00488",
      "harper-nguyen",
      "Harper Nguyen",
      "NDIS",
      "Assessment report · ASM-00412",
      "Signed Fri 9 Oct · 1 addendum",
      "sarah-thompson",
      -69,
      "Signed",
      "healthy",
      "signed",
      "Sarah · Fri 9 Oct",
      "Family · app\nSupport coordinator",
    ),
  ],
};

let written: { on: string; rows: Record<RecordTab, RecordRow[]>; chloe: number } | null = null;

/** The fixed records, on the calendar dates they had when the system was first filled. */
function fixedRecords(s: FlowState) {
  const on = s.startedOn ?? flowDay();
  if (written?.on !== on) {
    const day = dayFromIso(on) * 86_400_000 + dayZero();
    const letGo = holdClock({ day, min: nowMin() });
    try {
      written = { on, rows: fromAuthoredDeep(WRITTEN), chloe: fromAuthored(-9) };
    } finally {
      letGo();
    }
  }
  const by = dayFromIso(on);
  return { by, rows: written.rows, chloe: written.chloe + by };
}

/** The rows a tab shows: the fixed records plus what the workflow's state says today. */
export function recordRows(s: FlowState, tab: RecordTab): RecordRow[] {
  const fixed = fixedRecords(s);
  const rows = fixed.rows[tab].map((x) => ({ ...x, d: x.d + fixed.by }));
  if (tab === "assessments") {
    const chloe = s.closeOff.find((c) => c.patient === "Chloe Tran");
    if (chloe)
      rows.splice(
        1,
        0,
        r(
          "ASM-00495",
          "chloe-tran",
          "Chloe Tran",
          "Private",
          "OT initial assessment",
          "Visit not closed off",
          chloe.therapistId,
          fixed.chloe,
          "Awaiting close-off",
          "watch",
          "awaiting",
        ),
      );
    for (const ref of s.referrals.filter((x) => x.offer && x.offer.status !== "declined")) {
      const o = ref.offer;
      if (!o) continue;
      const slot = o.times[o.chosen] ?? o.times[0];
      rows.push(
        r(
          `ASM-${ref.id.slice(4)}`,
          ref.patientId,
          `${ref.first} ${ref.last}`,
          ref.program,
          `${ref.services.find((x) => x.decision === "accept")?.discipline ?? "OT"} initial assessment`,
          "Booked",
          o.therapistId,
          slot?.d ?? 0,
          o.status === "accepted" ? "Booked" : "Booked · offer waiting",
          "available",
          "awaiting",
        ),
      );
    }
  }
  if (tab === "sessions") {
    const late = new Set(closeOffRows(s).flatMap((x) => [x.therapist.id]));
    const past = s.visits
      .filter((v) => v.d < 0 || (v.d === 0 && v.status !== "booked"))
      .sort((a, b) => b.d - a.d || b.start - a.start)
      .slice(0, 12);
    for (const v of past) {
      const missed = v.status === "cancelled" || v.status === "dna";
      const open = !missed && !v.closedOff;
      rows.push(
        r(
          v.ref,
          v.patientId,
          v.patient,
          v.program ?? "NDIS",
          `${v.type}${v.label ? ` · ${v.label}` : ""}`,
          `${v.place}${v.suburb ? ` · ${v.suburb}` : ""} · ${v.length} min`,
          v.therapistId,
          v.d,
          missed
            ? v.status === "dna"
              ? "Did not attend"
              : "Cancelled"
            : open
              ? late.has(v.therapistId)
                ? "Awaiting close-off"
                : "Note not signed"
              : "Attended · signed",
          missed ? "neutral" : open ? "watch" : "healthy",
          missed ? "missed" : open ? "closeoff" : "signed",
          open || missed ? "—" : "Therapist · same day",
        ),
      );
    }
  }
  const order: Record<RecordTone, number> = {
    over: 0,
    watch: 1,
    available: 2,
    neutral: 3,
    healthy: 4,
  };
  return tab === "sessions" ? rows : rows.sort((a, b) => order[a.tone] - order[b.tone]);
}

export const therapistName = (s: FlowState, id: string) => therapistOf(s, id)?.name ?? "—";

/** Audit totals before the workflow's own events, for the last 7 days. */
export const AUDIT_BASE = { events: 1275, signed: 95, shared: 41, viewed: 211 };
