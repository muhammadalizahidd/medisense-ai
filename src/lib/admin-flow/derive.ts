import {
  addBusinessDays,
  businessDaysBetween,
  CLOSE_MIN,
  clock,
  dayShort,
  dayYear,
  duration,
  isHoliday,
  isWeekend,
  mondayOf,
  nowMin,
  OPEN_MIN,
  weekdayName,
} from "./time";
import { must } from "./time";
import { visitKey } from "./visit-key";
import {
  hrCounts,
  isChildVisit,
  isFree,
  leaveNotReady,
  offLabel,
  outsideHours,
  pendingLeaveList,
  personBlock,
  regionLabel,
  regionOfSuburb,
} from "./people";
import {
  ADMINS,
  CLINICAL_LEAD,
  SERVICE_NAME,
  type ChangeRequest,
  type Discipline,
  type FlowState,
  type Patient,
  type Place,
  type Referral,
  type Therapist,
  type Visit,
} from "./types";

export const therapistOf = (s: FlowState, id: string | null | undefined) =>
  s.therapists.find((t) => t.id === id);
export const patientOf = (s: FlowState, id: string | null | undefined) =>
  s.patients.find((p) => p.id === id);
export const firstName = (name: string) => name.split(" ")[0] ?? name;

/** The office's admins and its clinical lead, from the staff accounts. */
export const adminsOf = (s: FlowState): readonly string[] =>
  s.team?.admins.length ? s.team.admins : ADMINS;
export const leadOf = (s: FlowState) => s.team?.lead || CLINICAL_LEAD;

/** Accepted services nobody has said yes to. Referrals from before this was kept have none marked. */
export const unmatched = (r: Referral) =>
  r.services.filter((x) => x.decision === "accept" && !x.therapistId);
/** The service being offered now, or the next one to offer. */
export const serviceToMatch = (r: Referral) =>
  r.services.find((x) => x.discipline === r.offer?.discipline && !x.therapistId) ??
  unmatched(r)[0] ??
  r.services.find((x) => x.decision === "accept") ??
  r.services[0];
/** The first place on the referral that a visit can be booked at. */
export const firstPlace = (r: Referral): Place => {
  const asked = r.visitsAt.split(" and ").map((x) => x.trim())[0] ?? "";
  if (asked === "Home" || asked === "School" || asked === "Telehealth") return asked;
  return asked ? "Community" : "Home";
};

/** The one action a referral row offers. */
export function nextAction(r: Referral) {
  if (!r.owner) return "Assign to me";
  if (r.pills.some((p) => p.label.toLowerCase().includes("duplicate"))) return "Check duplicate";
  if (r.stage === "needs-info") return r.program === "Workers Comp" ? "Chase insurer" : "Chase GP";
  return "Review";
}

/** Business days a referral has waited since it arrived. */
export const referralWait = (r: Referral) => businessDaysBetween(r.receivedD, 0);

/** Red flags: no owner past 1 business day, a possible duplicate, waiting too long, an item missing. */
export function referralFlags(r: Referral) {
  const flags: string[] = [];
  if (!r.owner && referralWait(r) >= 1) flags.push("No owner");
  if (r.pills.some((p) => p.tone === "over")) flags.push("Missing or duplicate");
  if (referralWait(r) >= 3) flags.push("Waiting too long");
  return flags;
}

/** Emails to the referrals address nobody has checked yet. */
export const emailsWaiting = (s: FlowState) =>
  (s.intakeEmails ?? []).filter((e) => e.status === "waiting");

export const openReferrals = (s: FlowState) =>
  s.referrals.filter((r) => r.stage === "needs-review" || r.stage === "needs-info");

export function referralCounts(s: FlowState) {
  const by = (stage: Referral["stage"]) => s.referrals.filter((r) => r.stage === stage);
  const ready = by("ready");
  const oldestReady = ready.reduce(
    (min, r) => Math.min(min, r.acceptedD ?? r.receivedD),
    Number.POSITIVE_INFINITY,
  );
  return {
    toCheck: emailsWaiting(s).length,
    review: by("needs-review").length,
    reviewNoOwner: by("needs-review").filter((r) => !r.owner).length,
    info: by("needs-info").length,
    ready: ready.length,
    readyOldestDays: Number.isFinite(oldestReady) ? -oldestReady : 0,
    waitlisted: by("waitlisted").length,
    declined: by("declined").length,
    open: openReferrals(s).length,
    noOwner: openReferrals(s).filter((r) => !r.owner).length,
  };
}

export const offersWaiting = (s: FlowState) =>
  s.referrals.filter((r) => r.offer?.status === "waiting" || r.offer?.status === "suggested");

/* Close-off: due within 2 business days; 1 late = automatic reminder, 3 = amber, 5 = lead told. */
export const daysLate = (bdAgo: number) => Math.max(0, bdAgo - 2);

export type CloseOffRow = {
  therapist: Therapist;
  open: number;
  late: number;
  started: { count: number; d: number | null };
  oldest: number;
  lastReminder: string;
  status: "lead" | "remind" | "reminded" | "on-time";
};

export function closeOffRows(s: FlowState): CloseOffRow[] {
  const ids = [...new Set(s.closeOff.map((c) => c.therapistId))];
  return ids
    .flatMap((id) => {
      const items = s.closeOff.filter((c) => c.therapistId === id);
      const therapist = therapistOf(s, id);
      if (!therapist) return [];
      const late = items.filter((c) => daysLate(c.bdAgo) > 0);
      const oldest = Math.max(...items.map((c) => c.bdAgo));
      const started = items.filter((c) => c.startedNotEnded);
      const reminders = s.reminders.filter((r) => r.therapistId === id);
      const last = reminders.at(-1);
      const adminReminded = reminders.some((r) => r.by === "admin" && r.d === 0);
      const worst = daysLate(oldest);
      const status: CloseOffRow["status"] =
        worst >= 5
          ? "lead"
          : adminReminded
            ? "reminded"
            : worst >= 3
              ? "remind"
              : worst >= 1
                ? "reminded"
                : "on-time";
      return [
        {
          therapist,
          open: items.length,
          late: late.length,
          started: {
            count: started.length,
            d: started[0] ? addBusinessDays(0, -started[0].bdAgo) : null,
          },
          oldest,
          lastReminder: last
            ? `${last.by === "auto" ? "Auto reminder" : last.text}, ${dayShort(last.d)}`
            : "None yet",
          status,
        },
      ];
    })
    .sort((a, b) => b.late - a.late || b.open - a.open);
}

export function closeOffTotals(s: FlowState) {
  return {
    open: s.closeOff.length,
    late: s.closeOff.filter((c) => daysLate(c.bdAgo) > 0).length,
    started: s.closeOff.filter((c) => c.startedNotEnded).length,
    therapists: new Set(s.closeOff.map((c) => c.therapistId)).size,
  };
}

/* Today. */
export const visitsOn = (s: FlowState, d: number) => s.visits.filter((v) => v.d === d);
export const isCounted = (v: Visit) =>
  v.status === "booked" || v.status === "done" || v.status === "dna";

export function dayStats(s: FlowState, d: number, therapists?: Set<string>) {
  const list = visitsOn(s, d).filter((v) => !therapists || therapists.has(v.therapistId));
  const counted = list.filter(isCounted);
  const done = counted.filter((v) => v.status === "done" || v.status === "dna");
  return {
    total: counted.length,
    done: done.length,
    toGo: counted.length - done.length,
    cancelled: list.filter((v) => v.status === "cancelled").length,
    notClosed: done.filter((v) => !v.closedOff),
  };
}

export const working = (s: FlowState) =>
  s.therapists.filter(
    (t) => !offLabel(s, t) && !personBlock(t, { child: false, place: "Telehealth", d: 0 }),
  );

/* Missed visits. */
export function missedCounts(s: FlowState) {
  const needYou = s.missed.filter((m) => m.status === "new" || m.status === "open");
  const onHold = s.missed.filter((m) => m.status === "on-hold");
  return {
    needYou: needYou.length,
    onHold: onHold.length,
    dna: s.month.dna,
    cancelled: s.month.cancelled,
    shortNotice: s.month.shortNotice,
    rebooked: s.month.rebookedWeek,
  };
}

/* Change requests: older than 1 business day turns amber. */
export const changeAge = (c: ChangeRequest) => businessDaysBetween(c.receivedD, 0);
export function changeCounts(s: FlowState) {
  return {
    new: s.changes.filter((c) => c.status === "new").length,
    waiting: s.changes.filter((c) => c.status === "waiting").length,
    bookings: (s.bookingRequests ?? []).filter((b) => b.status === "new").length,
    doneWeek: s.changes.filter((c) => c.doneD !== undefined && c.doneD >= mondayOf(0)).length,
  };
}

export const openIncidents = (s: FlowState) => s.incidents.filter((i) => i.status !== "closed");

export function oversightCounts(s: FlowState) {
  const load = s.clinical;
  return {
    incidents: openIncidents(s).length,
    decisionToday: openIncidents(s).filter((i) => i.reportable === "unsure").length,
    reports: load.reduce((n, l) => n + l.reports, 0),
    plans: load.reduce((n, l) => n + l.plans, 0),
    tasks: load.reduce((n, l) => n + l.tasks, 0),
    lateCloseOffs: closeOffTotals(s).late,
  };
}

export const openAppRequests = (s: FlowState) =>
  s.appRequests.filter((r) => r.status === "new" || r.status === "asked");
export const openTexts = (s: FlowState) => s.texts.filter((t) => t.status === "open");
export const textNeedsFix = (reason: string) =>
  reason === "short" || reason === "not-in-service" || reason === "landline";

/** Every queue's count, in one place, so cards, badges and lists always agree. */
export function queueCounts(s: FlowState) {
  const ref = referralCounts(s);
  const ch = changeCounts(s);
  const ms = missedCounts(s);
  const co = closeOffTotals(s);
  const ov = oversightCounts(s);
  const texts = openTexts(s);
  const hr = hrCounts(s);
  return {
    referrals: ref,
    changes: ch,
    missed: ms,
    closeOff: co,
    oversight: ov,
    offers: offersWaiting(s).length,
    appRequests: openAppRequests(s).length,
    texts: texts.length,
    textsToFix: texts.filter((t) => textNeedsFix(t.reason)).length,
    hr,
    leaveToMove: pendingLeaveList(s).reduce((n, l) => n + leaveNotReady(s, l).length, 0),
  };
}

export type NeedsItem = {
  id: string;
  kind: string;
  tone: "over" | "available" | "healthy" | "watch";
  patient: string;
  title: string;
  sub: string;
  badge: { label: string; tone: "over" | "watch" | "available" };
  action: string;
  href: string;
  owner: string | null;
  rank: number;
};

/** Booked here, but the therapist's own schedule already has something at that time. */
export const isClash = (v: Visit) =>
  !v.liveId && v.status === "booked" && v.d >= 0 && !!v.clash && v.clash === visitKey(v);

/** Items from every queue that are due today, overdue or have no owner, most urgent first. */
export function needsYouToday(s: FlowState): NeedsItem[] {
  const items: NeedsItem[] = [];
  for (const i of openIncidents(s).filter(
    (x) => x.reportable === "unsure" && x.status === "open",
  )) {
    items.push({
      id: i.id,
      kind: "Incident",
      tone: "over",
      patient: i.patient,
      title: "NDIS reportable? Decision needed",
      sub: `${i.title.split(" · ")[0]} ${i.title.split(" · ")[1] ?? ""} · with ${leadOf(s)}`,
      badge: { label: `${i.openDays} days open`, tone: "over" },
      action: "Escalate",
      href: "/care/oversight",
      owner: null,
      rank: 0,
    });
  }
  for (const e of emailsWaiting(s)) {
    const late = businessDaysBetween(e.receivedD, 0) >= 1;
    const name = [e.fields.first?.value, e.fields.last?.value].filter(Boolean).join(" ");
    items.push({
      id: e.id,
      kind: "Referral",
      tone: "available",
      patient: name || e.from.name || e.from.email,
      title: "Check a referral from email",
      sub: `${e.via} from ${e.from.name || e.from.email}`,
      badge: late
        ? { label: `Since ${dayShort(e.receivedD)}`, tone: "over" }
        : { label: `New ${clock(e.receivedMin)}`, tone: "available" },
      action: "Check",
      href: `/care/intake?who=${encodeURIComponent(e.id)}`,
      owner: null,
      rank: late ? 1 : 5,
    });
  }
  for (const m of (s.sentMessages ?? []).filter((x) => x.state === "to-check")) {
    items.push({
      id: m.id,
      kind: "Referral",
      tone: "available",
      patient: m.patient,
      title: "Not accepted: check the message",
      sub: `To ${m.email.name || "the referrer"} · it waits for you`,
      badge: { label: "Before it goes", tone: "watch" },
      action: "Open",
      href: "/care/referrals/messages",
      owner: null,
      rank: 3,
    });
  }
  for (const r of openReferrals(s).filter((x) => !x.owner)) {
    const wait = referralWait(r);
    items.push({
      id: r.id,
      kind: "Referral",
      tone: "available",
      patient: `${r.first} ${r.last}`,
      title: "No owner",
      sub: `${r.cameBy.includes("Self") ? "Phone self-referral" : r.channel} · ${r.program}`,
      badge:
        wait >= 1
          ? { label: `${wait} business day${wait === 1 ? "" : "s"}`, tone: "over" }
          : { label: `New ${clock(r.receivedMin)}`, tone: "available" },
      action: "Assign to me",
      href: `/care/intake?who=${r.id}`,
      owner: null,
      rank: wait >= 1 ? 1 : 6,
    });
  }
  for (const c of s.changes.filter((x) => x.status === "new")) {
    const dueToday = c.booked.d <= 1 || changeAge(c) >= 1;
    items.push({
      id: c.id,
      kind: "Change request",
      tone: "available",
      patient: c.patient,
      title: c.detail.split(" · ")[0] ?? c.detail,
      sub: `${c.from.via.startsWith("Therapist") ? `Asked by ${firstName(c.from.name)}` : `${firstName(c.from.name)} · ${c.from.via}`}${c.booked.d === 1 ? " · visit is tomorrow" : ""}`,
      badge: dueToday
        ? { label: "Due today", tone: "watch" }
        : { label: `New ${clock(c.receivedMin)}`, tone: "available" },
      action: "Open",
      href: `/care/operations/changes?id=${c.id}`,
      owner: null,
      rank: dueToday ? 2 : 5,
    });
  }
  for (const b of (s.bookingRequests ?? []).filter((x) => x.status === "new")) {
    const late = businessDaysBetween(b.receivedD, 0) >= 1;
    items.push({
      id: b.id,
      kind: "Change request",
      tone: "available",
      patient: b.patient,
      title: `Asked for a ${b.discipline} visit`,
      sub: `${b.from.name} · patient portal`,
      badge: late
        ? { label: "Due today", tone: "watch" }
        : { label: `New ${clock(b.receivedMin)}`, tone: "available" },
      action: "Open",
      href: `/care/operations/changes?show=bookings&id=${b.id}`,
      owner: null,
      rank: late ? 2 : 5,
    });
  }
  for (const m of s.missed.filter((x) => x.status === "new")) {
    items.push({
      id: m.id,
      kind: m.what === "cancelled" ? "Cancelled" : "Did not attend",
      tone: "over",
      patient: m.patient,
      title:
        m.streak >= 2
          ? `2nd ${m.what === "cancelled" ? "cancellation" : "missed visit"} in a row`
          : m.summary,
      sub: `${m.next.title} · ${m.next.sub.toLowerCase()}`,
      badge: { label: `New ${clock(m.whenMin ?? 9 * 60)}`, tone: "available" },
      action: m.next.title,
      href: `/care/operations/missed?id=${m.id}`,
      owner: null,
      rank: 4,
    });
  }
  for (const r of offersWaiting(s)) {
    const o = r.offer;
    if (!o) continue;
    const t = therapistOf(s, o.therapistId);
    items.push({
      id: `${r.id}-offer`,
      kind: "Offer waiting",
      tone: "watch",
      patient: `${r.first} ${r.last}`,
      title: `Offered to ${t?.name ?? "therapist"}`,
      sub: `Answer by ${dayShort(o.answerByD)} ${clock(o.answerByMin)}`,
      badge: { label: "Waiting", tone: "watch" },
      action: "Open",
      href: `/care/intake?who=${r.id}`,
      owner: r.owner,
      rank: 7,
    });
  }
  for (const v of s.visits.filter(isClash)) {
    items.push({
      id: `${v.id}-clash`,
      kind: "Visit clash",
      tone: "over",
      patient: v.patient,
      title: "Another visit holds this time",
      sub: `${therapistOf(s, v.therapistId)?.name ?? "Therapist"} · ${dayShort(v.d)} ${clock(v.start)}`,
      badge: { label: v.d <= 1 ? "Due today" : "To move", tone: v.d <= 1 ? "over" : "watch" },
      action: "Open",
      href: `/care/schedule?visit=${v.id}`,
      owner: null,
      rank: v.d <= 1 ? 1 : 3,
    });
  }
  return items.sort((a, b) => a.rank - b.rank);
}

/* Matching: must-haves hide a therapist; the rest are ranked by travel and room. */
export type MatchResult = {
  therapist: Therapist;
  /** The suburb is one they already go to, not only in their region. */
  covers: boolean;
  firstFree: { d: number; start: number } | null;
  then: string;
};

const freqWords = (r: Referral, d: Discipline) => {
  const freq = r.services.find((x) => x.discipline === d)?.freq.toLowerCase() ?? "";
  return ["weekly", "fortnightly", "monthly"].includes(freq) ? freq : "more visits";
};

/** An assessment, which is what a first visit usually is. */
export const FIRST_VISIT_MIN = 90;

/** Children are seen after school; anyone else from the start of the day. */
export const freeFrom = (r: Referral) => (r.age < 18 ? 15 : 9) * 60;

export function matchFor(
  s: FlowState,
  r: Referral,
  discipline: Discipline,
  visit: { place?: Place; length?: number } = {},
) {
  const place = visit.place ?? firstPlace(r);
  const child = r.age < 18;
  const same = s.therapists.filter((t) => t.discipline === discipline);
  const hidden: { therapist: Therapist; reason: string }[] = [];
  const shown: MatchResult[] = [];
  for (const t of same) {
    let reason: string | null = null;
    const blocked = personBlock(t, { program: r.program, child, place, d: 1 });
    if (blocked) reason = blocked;
    else if (t.status === "paused") reason = "not taking new patients";
    else if (child && !t.children) reason = "doesn't work with children";
    else if (t.area !== regionOfSuburb(r.suburb)) reason = `works in ${regionLabel(t.area)}`;
    else if (!t.programs.includes(r.program)) reason = `doesn't deliver ${r.program}`;
    else if (t.room <= 0) reason = "no room for a new patient";
    if (reason) {
      hidden.push({ therapist: t, reason });
      continue;
    }
    const firstFree = firstFreeAfter(s, t.id, freeFrom(r), visit.length ?? FIRST_VISIT_MIN);
    shown.push({
      therapist: t,
      covers: t.covers.includes(r.suburb),
      firstFree,
      then: firstFree ? `then ${freqWords(r, discipline)} on ${weekdayName(firstFree.d)}` : "",
    });
  }
  shown.sort((a, b) => Number(b.covers) - Number(a.covers) || b.therapist.room - a.therapist.room);
  return { shown, hidden, total: same.length };
}

/** The first working day from `fromD` where a therapist is free at or after `from` for `length`. */
export function firstFreeAfter(
  s: FlowState,
  therapistId: string,
  from: number,
  length: number,
  fromD = 1,
) {
  const t = therapistOf(s, therapistId);
  if (!t) return null;
  for (let d = fromD; d < fromD + 39; d += 1) {
    if (isWeekend(d) || isHoliday(d)) continue;
    const day = visitsOn(s, d).filter(
      (v) => v.therapistId === therapistId && v.status !== "cancelled",
    );
    for (let start = from; start + length <= CLOSE_MIN; start += 30) {
      if (outsideHours(s, t, d, start, length)) continue;
      if (!day.some((v) => start < v.start + v.length + 15 && v.start < start + length + 15)) {
        return { d, start };
      }
    }
  }
  return null;
}

/** Times a therapist can take a moved visit, checked against their day and travel. */
export function suggestSlots(
  s: FlowState,
  therapistId: string,
  fromD: number,
  length: number,
  prefer: number,
) {
  const out: { d: number; start: number; note: string; tag?: "Best" | "Tight" }[] = [];
  const who = therapistOf(s, therapistId);
  if (!who) return out;
  for (let d = Math.max(fromD, 1); d < fromD + 15 && out.length < 3; d += 1) {
    if (isWeekend(d) || isHoliday(d)) continue;
    const day = visitsOn(s, d)
      .filter((v) => v.therapistId === therapistId && v.status !== "cancelled")
      .sort((a, b) => a.start - b.start);
    const tries = [prefer, prefer + 60, prefer - 60, 15 * 60, 10 * 60].filter(
      (m) => m >= OPEN_MIN && m + length <= CLOSE_MIN,
    );
    for (const start of tries) {
      const clash = day.some((v) => start < v.start + v.length + 5 && v.start < start + length + 5);
      if (clash || outsideHours(s, who, d, start, length)) continue;
      const next = day.find((v) => v.start >= start + length);
      const prev = [...day].reverse().find((v) => v.start + v.length <= start);
      const spareAfter = next ? next.start - (start + length) : 999;
      const tight = spareAfter < 15;
      out.push({
        d,
        start,
        note: tight
          ? `Only ${spareAfter} min spare before ${next?.patient ?? "the next visit"} at ${clock(next?.start ?? start + length)}`
          : prev
            ? `Free · ${prev.travel?.min ?? 12} min from previous visit`
            : next
              ? "Free · first visit of the day"
              : "Free · nothing else booked",
        tag: tight ? "Tight" : out.length === 0 ? "Best" : undefined,
      });
      break;
    }
  }
  return out;
}

/**
 * The first time Book a visit can offer without a failed check: the usual therapist, from tomorrow,
 * near 1 pm first. Null when nothing in the next weeks passes (the form then explains why).
 */
export function firstBookable(
  s: FlowState,
  b: Omit<BookingInput, "d" | "start">,
): { d: number; start: number } | null {
  const starts = [13 * 60, 13 * 60 + 30, 14 * 60, 11 * 60, 10 * 60, 9 * 60 + 30, 15 * 60, 9 * 60];
  for (let d = 1; d < 30; d += 1) {
    if (isWeekend(d) || isHoliday(d)) continue;
    for (const start of starts)
      if (bookingChecks(s, { ...b, d, start }).every((c) => c.ok || c.warn)) return { d, start };
  }
  return null;
}

/* Book a visit: the same checks wherever it opens from. */
export type BookingInput = {
  patientId: string;
  therapistId: string;
  d: number;
  start: number;
  length: number;
  place: Place;
  ignoreVisitId?: string;
};

export type BookingCheck = {
  /** What was checked, so an action can say which ones it may pass over. */
  id: "free" | "travel" | "hours" | "sameDay" | "consent" | "person" | "region" | "past";
  label: string;
  ok: boolean;
  sub?: string;
  /** Doesn't stop the booking by itself; admin confirms it. */
  warn?: boolean;
};

export function bookingChecks(s: FlowState, b: BookingInput): BookingCheck[] {
  const t = therapistOf(s, b.therapistId);
  const patient = patientOf(s, b.patientId);
  const name = t ? firstName(t.name) : "The therapist";
  const day = visitsOn(s, b.d).filter(
    (v) => v.therapistId === b.therapistId && v.status !== "cancelled" && v.id !== b.ignoreVisitId,
  );
  const end = b.start + b.length;
  const clash = day.find((v) => b.start < v.start + v.length && v.start < end);
  const before = day
    .filter((v) => v.start + v.length <= b.start)
    .sort((a, c) => c.start - a.start)[0];
  const after = day.filter((v) => v.start >= end).sort((a, c) => a.start - c.start)[0];
  const gapIn = before ? b.start - (before.start + before.length) : 60;
  const gapOut = after ? after.start - end : 60;
  const travelIn = before ? 16 : 16;
  const travelOut = after ? 14 : 0;
  const patientClash = s.visits.some(
    (v) =>
      v.patientId === b.patientId &&
      v.d === b.d &&
      v.status !== "cancelled" &&
      v.id !== b.ignoreVisitId &&
      v.status !== "held",
  );
  const moving = s.visits.find((v) => v.id === b.ignoreVisitId);
  const child = moving
    ? isChildVisit(s, moving)
    : isChildVisit(s, { patientId: b.patientId, program: patient?.program });
  const away = t ? outsideHours(s, t, b.d, b.start, b.length) : null;
  const suburb = patient?.suburb ?? moving?.suburb;
  const area = regionOfSuburb(suburb);
  const inPerson = b.place !== "Telehealth";
  const setting = t?.settings.find((x) => x.place === b.place);
  const blocked = t
    ? (personBlock(t, {
        program: patient?.program ?? moving?.program,
        child,
        place: b.place,
        d: b.d,
      }) ?? (setting && !setting.ok ? `doesn't do ${b.place.toLowerCase()} visits` : null))
    : null;
  const car = t?.checks.find((c) => c.kind === "car");
  const needsCar = b.place === "Home" || b.place === "Community";
  const wrongRegion = !!t && inPerson && !!suburb && t.area !== area;
  const past = b.d < 0 || (b.d === 0 && b.start <= nowMin());
  return [
    ...(past ? [{ id: "past" as const, label: "This time has already passed", ok: false }] : []),
    {
      id: "free",
      label: clash
        ? `${name} has ${clash.patient} at ${clock(clash.start)}`
        : `${name} is free ${clock(b.start).replace(" pm", "").replace(" am", "")} – ${clock(end)}`,
      ok: !clash,
    },
    {
      id: "travel",
      label: "Travel fits",
      ok: gapIn >= travelIn && gapOut >= travelOut,
      sub: `Allows ${travelIn} min in${after ? `, ${travelOut} min to the next visit` : ""}`,
    },
    {
      id: "hours",
      label: away ?? "Inside working hours",
      ok: !away,
      sub: away ? undefined : "Not on leave, a held day, a public holiday or a closure",
    },
    {
      id: "sameDay",
      label: patientClash
        ? `${patient ? firstName(patient.name) : "The patient"} already has a visit that day`
        : `No other visit for ${patient ? firstName(patient.name) : "the patient"} that day`,
      ok: !patientClash,
    },
    { id: "consent", label: "Consent on file", ok: patient?.consentSigned ?? false },
    {
      id: "person",
      label: blocked
        ? `${name} can't be booked for this visit: ${blocked}`
        : `${b.place} visit allowed for ${name}`,
      ok: !blocked,
      sub: blocked
        ? undefined
        : `${t ? regionLabel(t.area) : ""}${
            needsCar && car?.expiryD !== null && car?.expiryD !== undefined
              ? ` · car insurance current until ${dayYear(car.expiryD)}`
              : " · all checks current"
          }`,
    },
    ...(wrongRegion && t
      ? [
          {
            id: "region" as const,
            label: `${suburb} is in ${regionLabel(area)}; ${name} works in ${regionLabel(t.area)}`,
            ok: false,
            warn: true,
            sub: "Tick to book outside the region",
          },
        ]
      : []),
  ];
}

/** Everyone in the same therapy who isn't offered for this visit, and why. Another region shows with a warning. */
export function notOffered(s: FlowState, b: BookingInput) {
  const patient = patientOf(s, b.patientId);
  const chosen = therapistOf(s, b.therapistId);
  const discipline = chosen?.discipline ?? patient?.discipline;
  const child = isChildVisit(s, { patientId: b.patientId, program: patient?.program });
  const area = regionOfSuburb(patient?.suburb);
  return s.therapists.flatMap((t) => {
    if (t.discipline !== discipline || t.id === b.therapistId || t.status === "inactive") return [];
    const reason =
      personBlock(t, { program: patient?.program, child, place: b.place, d: b.d }) ??
      (child && !t.children ? "doesn't work with children" : null);
    if (reason) return [{ t, reason, warn: false }];
    if (b.place !== "Telehealth" && t.area !== area)
      return [{ t, reason: `${regionLabel(t.area)} · shown with a warning`, warn: true }];
    return [];
  });
}

/** Colleagues free at the visit's own time, for a change of therapist. */
export const freeColleagues = (s: FlowState, v: Visit) => {
  const own = therapistOf(s, v.therapistId);
  return s.therapists.filter(
    (t) =>
      t.id !== v.therapistId &&
      t.discipline === own?.discipline &&
      !personBlock(t, {
        program: v.program,
        child: isChildVisit(s, v),
        place: v.place,
        d: v.d,
      }) &&
      isFree(s, t, v.d, v.start, v.length),
  );
};

/** A therapist's day around a new visit: visits, free gaps and travel, in order. */
export type DayItem =
  | { kind: "visit"; visit: Visit; isNew?: boolean }
  | { kind: "free"; start: number; end: number }
  | { kind: "travel"; min: number; km: number; note: string };

export function dayPlan(s: FlowState, therapistId: string, d: number, extra?: Visit) {
  const list = visitsOn(s, d)
    .filter((v) => v.therapistId === therapistId && v.status !== "cancelled")
    .concat(extra ? [extra] : [])
    .sort((a, b) => a.start - b.start);
  const out: DayItem[] = [];
  let cursor = OPEN_MIN;
  list.forEach((v, i) => {
    if (v.start - cursor >= 45) out.push({ kind: "free", start: cursor, end: v.start - 20 });
    if (i > 0) {
      const prev = must(list[i - 1], "previous visit");
      const gap = v.start - (prev.start + prev.length);
      out.push({
        kind: "travel",
        min: v.travel?.min ?? 14,
        km: v.travel?.km ?? 8,
        note:
          gap > (v.travel?.min ?? 14) + 30 ? `${duration(gap - (v.travel?.min ?? 14))} spare` : "",
      });
    }
    out.push({ kind: "visit", visit: v, isNew: v === extra });
    cursor = v.start + v.length;
  });
  if (CLOSE_MIN - cursor >= 60) out.push({ kind: "free", start: cursor, end: CLOSE_MIN });
  return out;
}

export const serviceName = (d: Discipline) => SERVICE_NAME[d];

/** Visits of a patient with their usual therapist, used to pick defaults. */
export const patientVisits = (s: FlowState, p: Patient) =>
  s.visits.filter((v) => v.patientId === p.id).sort((a, b) => a.d - b.d || a.start - b.start);

export const nowLabel = () => clock(nowMin());
