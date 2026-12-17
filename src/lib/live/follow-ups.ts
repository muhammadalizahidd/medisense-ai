import type { TaskRow } from "./coord";
import { programOf, type Program } from "./program";

/* The therapist's Follow-ups screen: tasks between visits, how they are filtered and grouped. */

export const kinds = [
  "Call",
  "Check-in call",
  "Equipment request",
  "Booking",
  "Home program",
  "Referral",
  "Letter or report",
  "Other",
] as const;
export type Kind = (typeof kinds)[number];

/** Types stored before the 16 Dec spec. */
const oldKinds: Record<string, Kind> = {
  Equipment: "Equipment request",
  Quote: "Equipment request",
  Report: "Letter or report",
};

export const finishResults = ["Done", "Partly done", "Couldn't reach", "Not needed"] as const;
export type FinishResult = (typeof finishResults)[number];

export const origins = [
  "Session",
  "Plan action",
  "Review",
  "Discharge",
  "Referral",
  "Message",
  "Added by hand",
] as const;
export type Origin = (typeof origins)[number];

export const visitTypes = ["Assessment", "Session", "Review", "Discharge"] as const;
export type VisitType = (typeof visitTypes)[number];

export const states = ["open", "progress", "waiting", "done"] as const;
export type State = (typeof states)[number];
export const stateLabel: Record<State, string> = {
  open: "Open",
  progress: "In progress",
  waiting: "Waiting",
  done: "Done",
};

export const owners = ["me", "admin", "therapists", "anyone"] as const;
export type Owner = (typeof owners)[number];
export const ownerLabel: Record<Owner, string> = {
  me: "Me",
  admin: "Admin team",
  therapists: "Other therapists",
  anyone: "Anyone",
};

export const dateIds = ["past", "today", "week", "month"] as const;
export type DateId = (typeof dateIds)[number];
export const dateLabel: Record<DateId, string> = {
  past: "Past due",
  today: "Due today",
  week: "Next 7 days",
  month: "Next 30 days",
};

/** What a stored task may say about itself; anything missing is worked out from the task. */
export type FollowUpNotes = {
  kind?: Kind;
  from?: Origin;
  /** "Session 4 of 10", "Plan TP-00188 · action". */
  ref?: string;
  refNote?: string;
  visitType?: VisitType;
  dueNote?: string;
  contact?: { name?: string; phone?: string; email?: string };
  /** What can't happen until this is done. */
  blocks?: string;
  /** What else changes when it is marked done. */
  update?: { label: string; after: string; missing?: string };
  /** The next step offered when it is marked done. */
  next?: { title: string; owner: "me" | "admin"; dueIn: number };
  result?: FinishResult;
};

export type FollowUpMeta = FollowUpNotes & {
  canEdit: boolean;
  dob: string | null;
  ownerRole: "admin" | "therapist";
};

export type FollowUp = {
  task: TaskRow;
  id: string;
  title: string;
  kind: Kind;
  from: Origin;
  ref: string;
  refNote: string;
  visitType: VisitType | null;
  state: State;
  owner: "me" | "admin" | "therapists";
  program: Program | null;
  dueAt: number | null;
  daysLate: number;
  canEdit: boolean;
  dueNote: string;
};

const DAY = 86_400_000;
/** Days since 1970 in Brisbane, which has no daylight saving. */
export const brisbaneDay = (ms: number) => Math.floor((ms + 10 * 3_600_000) / DAY);

export function kindOf(title: string, category: string): Kind {
  const t = title.toLowerCase();
  if (/check.?in/.test(t)) return "Check-in call";
  if (/quote|equipment|shower|rail|walker|transfer board|wheelchair|stool/.test(t))
    return "Equipment request";
  if (/home (exercise|program)|handout|exercise/.test(t)) return "Home program";
  if (category === "Referral" || /\brefer/.test(t)) return "Referral";
  if (category === "Appointment Request" || /\bbook\b|next visit/.test(t)) return "Booking";
  if (["Documentation", "Supervision"].includes(category) || /report|letter|summary|note/.test(t))
    return "Letter or report";
  if (/call|phone|contact|follow up/.test(t)) return "Call";
  return "Other";
}

const originBySource: Record<string, Origin> = {
  Manual: "Added by hand",
  Appointment: "Session",
  "Clinical Note": "Session",
  "Treatment Plan": "Plan action",
  Assessment: "Review",
  Report: "Review",
  Referral: "Referral",
  Incident: "Session",
  "AI Suggestion": "Session",
  Automation: "Message",
};

export function followUpOf(task: TaskRow, now: number): FollowUp {
  const m = task.followUp;
  const from = m?.from ?? originBySource[task.source] ?? "Added by hand";
  const done = task.status === "Completed" || task.status === "Cancelled";
  const dueAt = task.dueAt ? Date.parse(task.dueAt) : null;
  const daysLate = !done && dueAt !== null ? Math.max(0, brisbaneDay(now) - brisbaneDay(dueAt)) : 0;
  const visitType =
    m?.visitType ??
    (task.source === "Assessment"
      ? "Assessment"
      : from === "Review" || from === "Discharge"
        ? from
        : from === "Added by hand"
          ? null
          : "Session");
  return {
    task,
    id: task.id,
    title: task.title,
    kind: m?.kind ? (oldKinds[m.kind] ?? m.kind) : kindOf(task.title, task.category),
    from,
    ref: m?.ref ?? from,
    refNote: m?.refNote ?? task.sourceLink?.label ?? task.category,
    visitType,
    state: done
      ? "done"
      : task.status.startsWith("Waiting") || task.status === "Pending Review"
        ? "waiting"
        : task.status === "In Progress"
          ? "progress"
          : "open",
    owner: task.mine ? "me" : (m?.ownerRole ?? "therapist") === "admin" ? "admin" : "therapists",
    program: task.participant ? programOf(task.program, m?.dob) : null,
    dueAt,
    daysLate,
    canEdit: m?.canEdit ?? task.mine,
    dueNote: m?.dueNote ?? "",
  };
}

/** The follow-ups on the screen: suggestions aren't tasks yet, and a reassessment is a visit. */
export const followUps = (rows: TaskRow[], now: number) =>
  rows
    .filter((r) => r.suggestion !== "pending" && !/reassess/i.test(r.title))
    .map((r) => followUpOf(r, now));

export type Filters = {
  q: string;
  date: DateId | "";
  programs: Program[];
  settings: string[];
  therapies: string[];
  types: Kind[];
  owner: Owner;
  statuses: State[];
  from: Origin[];
  visits: VisitType[];
};

export const tabIds = ["mine", "overdue", "waiting", "done", "all"] as const;
export type Tab = (typeof tabIds)[number];

export const blankFilters: Filters = {
  q: "",
  date: "",
  programs: [],
  settings: [],
  therapies: [],
  types: [],
  owner: "anyone",
  statuses: [],
  from: [],
  visits: [],
};

/** Each tab is a preset of owner and status; everything else the person chose stays. */
export function withTab(f: Filters, tab: Tab): Filters {
  const preset: Record<Tab, [Owner, State[]]> = {
    mine: ["me", ["open"]],
    overdue: ["me", ["open"]],
    waiting: ["anyone", ["open"]],
    done: ["anyone", ["done"]],
    all: ["anyone", []],
  };
  const [owner, statuses] = preset[tab];
  return { ...f, owner, statuses };
}

/** "Open" is everything not finished; In progress and Waiting narrow it. */
const inState = (i: FollowUp, s: State) => (s === "open" ? i.state !== "done" : i.state === s);

export function matches(i: FollowUp, f: Filters, now: number) {
  const q = f.q.trim().toLowerCase();
  if (
    q &&
    !`${i.title} ${i.task.participant ?? ""} ${i.task.participantId} ${i.task.place} ${i.task.ref}`
      .toLowerCase()
      .includes(q)
  )
    return false;
  if (f.date) {
    if (i.dueAt === null) return false;
    const ahead = brisbaneDay(i.dueAt) - brisbaneDay(now);
    if (f.date === "past" && ahead >= 0) return false;
    if (f.date === "today" && ahead !== 0) return false;
    if (f.date === "week" && (ahead < 0 || ahead >= 7)) return false;
    if (f.date === "month" && (ahead < 0 || ahead >= 30)) return false;
  }
  const any = <T>(chosen: T[], value: T | null) =>
    chosen.length === 0 || (value !== null && chosen.includes(value));
  return (
    any(f.programs, i.program) &&
    any(f.settings, i.task.setting) &&
    any(f.therapies, i.task.discipline) &&
    any(f.types, i.kind) &&
    any(f.from, i.from) &&
    any(f.visits, i.visitType) &&
    (f.owner === "anyone" || i.owner === f.owner) &&
    (f.statuses.length === 0 || f.statuses.some((s) => inState(i, s)))
  );
}

export function sortByDue(items: FollowUp[], dir: "asc" | "desc") {
  const sign = dir === "asc" ? 1 : -1;
  return [...items].sort(
    (a, b) => sign * ((a.dueAt ?? Number.MAX_SAFE_INTEGER) - (b.dueAt ?? Number.MAX_SAFE_INTEGER)),
  );
}

/** What one tab lists under these filters. The Mine tab also shows what others are doing. */
export function listFor(all: FollowUp[], f: Filters, tab: Tab, now: number) {
  const main = all.filter((i) => matches(i, f, now));
  if (tab === "overdue") return { main: main.filter((i) => i.daysLate > 0), others: [] };
  if (tab === "waiting") return { main: [], others: main.filter((i) => i.owner !== "me") };
  if (tab === "mine" && f.owner === "me")
    return {
      main,
      others: all.filter((i) => i.owner !== "me" && matches(i, { ...f, owner: "anyone" }, now)),
    };
  return { main, others: [] };
}

export function urgency(items: FollowUp[], now: number) {
  const soon = (i: FollowUp) => i.dueAt !== null && brisbaneDay(i.dueAt) - brisbaneDay(now) < 7;
  return {
    overdue: items.filter((i) => i.daysLate > 0),
    week: items.filter((i) => i.daysLate === 0 && soon(i)),
    later: items.filter((i) => i.daysLate === 0 && !soon(i)),
  };
}

/** How many filters are doing something, as the Filters button shows. */
export const activeCount = (f: Filters) =>
  [f.programs, f.settings, f.therapies, f.types, f.statuses, f.from, f.visits].filter(
    (x) => x.length > 0,
  ).length +
  (f.owner === "anyone" ? 0 : 1) +
  (f.date ? 1 : 0);
