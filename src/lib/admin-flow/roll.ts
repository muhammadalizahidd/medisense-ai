import {
  businessDaysBetween,
  dayFromIso,
  flowDay,
  mondayOf,
  monthName,
  nowMin,
  yearOf,
} from "./time";
import type { CloseOffItem, FlowState, Referral, Visit } from "./types";

const DAY_KEY = /^(d|[a-z][A-Za-z]*D)$/;

/** Moves every day field by `by` days, so a record keeps its calendar date under a new day 0. */
function shift<T>(value: T, by: number): T {
  const walk = (v: unknown, key: string | null): unknown => {
    if (typeof v === "number") return key !== null && DAY_KEY.test(key) ? v + by : v;
    if (Array.isArray(v)) return v.map((x) => walk(x, null));
    if (v && typeof v === "object")
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
    return v;
  };
  return walk(value, null) as T;
}

/** The close-off queue entry for a visit whose day ended without one. */
export const closeOffId = (visitId: string) => `CO-${visitId}`;

/** What is left to finish on a past visit nobody closed off. */
export const closeOffFor = (v: Visit): CloseOffItem => ({
  id: closeOffId(v.id),
  therapistId: v.therapistId,
  patient: v.patient,
  bdAgo: businessDaysBetween(v.d, 0),
  type: v.type,
  place: v.place,
  startedNotEnded: v.startedMin !== undefined,
});

/** The state under today's day 0. Nothing is reset except the counts of one day, week or month. */
function toToday(state: FlowState, by: number): FlowState {
  const next = shift(state, by);
  next.seededFor = flowDay();
  if (by >= 0) return next;
  const passed = businessDaysBetween(by, 0);
  next.doneToday = 0;
  next.closeOff = next.closeOff.map((c) => ({ ...c, bdAgo: c.bdAgo + passed }));
  next.incidents = next.incidents.map((i) =>
    i.status === "closed" ? i : { ...i, openDays: i.openDays - by },
  );
  if (mondayOf(by) !== mondayOf(0)) next.month.rebookedWeek = 0;
  if (monthName(by) !== monthName(0) || yearOf(by) !== yearOf(0))
    Object.assign(next.month, { dna: 0, cancelled: 0, shortNotice: 0 });
  const waiting = new Set(next.closeOff.map((c) => c.id));
  for (const v of next.visits) {
    if (v.example || v.d >= 0 || v.status !== "booked" || v.closedOff) continue;
    if (!waiting.has(closeOffId(v.id))) next.closeOff.push(closeOffFor(v));
  }
  chase(next, passed);
  return next;
}

/** Business days past the visit when a close-off is late, and when the clinical lead is told. */
const LATE_AFTER = 2;
const LEAD_AFTER = 7;

/** Once a visit is late its therapist is reminded; after five more business days the lead is told. */
function chase(s: FlowState, passed: number) {
  const crossed = (bdAgo: number, line: number) => bdAgo > line && bdAgo - passed <= line;
  const say = (id: string, to: string, title: string, body: string) => {
    if (!s.notices.some((n) => n.id === id))
      s.notices.unshift({ id, to, title, body, d: 0, min: nowMin() });
  };
  const day = flowDay();
  for (const t of s.therapists) {
    const theirs = s.closeOff.filter((c) => c.therapistId === t.id);
    const late = theirs.filter((c) => crossed(c.bdAgo, LATE_AFTER));
    if (late.length) {
      const what = `${late.length} visit${late.length === 1 ? "" : "s"} late`;
      s.reminders.push({
        therapistId: t.id,
        text: "Automatic reminder",
        sub: what,
        d: 0,
        by: "auto",
      });
      say(
        `N-late-${t.id}-${day}`,
        t.id,
        "Visits to close off",
        `${what}: ${late.map((c) => c.patient).join(", ")}.`,
      );
    }
    const old = theirs.filter((c) => crossed(c.bdAgo, LEAD_AFTER - 1));
    if (old.length) {
      const what = `${old.length} visit${old.length === 1 ? "" : "s"} 5 or more business days late`;
      s.reminders.push({
        therapistId: t.id,
        text: "Clinical lead told",
        sub: what,
        d: 0,
        by: "lead",
      });
      say(`N-lead-${t.id}-${day}`, "lead", `${t.name}: visits not closed off`, `${what}.`);
    }
  }
}

/** An example visit as it stands now, or the same object when nothing changed. */
function played(v: Visit): Visit {
  if (!v.example || v.status !== "booked" || v.d > 0) return v;
  if (v.d < 0 || v.start + v.length <= nowMin()) return { ...v, status: "done", closedOff: true };
  if (v.start <= nowMin() && v.startedMin === undefined) return { ...v, startedMin: v.start };
  return v;
}

/** An offer nobody answered in time goes back to admin, and the time held for it is let go. */
function lapse(s: FlowState): FlowState {
  const late = (r: Referral) =>
    r.offer?.status === "waiting" &&
    (r.offer.answerByD < 0 || (r.offer.answerByD === 0 && r.offer.answerByMin <= nowMin()));
  if (!s.referrals.some(late)) return s;
  const next = structuredClone(s);
  for (const r of next.referrals.filter(late)) {
    const o = r.offer;
    if (!o) continue;
    const t = next.therapists.find((x) => x.id === o.therapistId);
    next.visits = next.visits.filter((v) => v.id !== o.visitId);
    r.pastOffers = [
      { therapistId: o.therapistId, outcome: "no-answer", sentD: o.sentD, endedD: 0 },
      ...(r.pastOffers ?? []),
    ];
    r.offer = undefined;
    r.stage = "ready";
    const pt = next.patients.find((p) => p.id === r.patientId);
    if (pt?.status === "offered") pt.status = "needs-therapist";
    const text = `${t?.name ?? "The therapist"} didn't answer the offer. Back with admin.`;
    r.activity.push({ text, d: 0, min: nowMin() });
    // The same id wherever this runs, so the notice is never there twice.
    const id = `N-lapsed-${r.id}-${o.visitId ?? o.therapistId}`;
    if (!next.notices.some((n) => n.id === id))
      next.notices.unshift({
        id,
        to: "admin",
        title: "Offer not answered",
        body: `${r.first} ${r.last}: ${text}`,
        d: 0,
        min: nowMin(),
      });
  }
  return next;
}

/**
 * The saved state as it stands at this moment: moved to today, with the example visits up to date.
 * Returns the same object when there is nothing to change.
 */
export function rollForward(state: FlowState): FlowState {
  const by = state.seededFor ? dayFromIso(state.seededFor) : 0;
  const today = lapse(by === 0 ? state : toToday(state, by));
  const visits = today.visits.map(played);
  return visits.every((v, i) => v === today.visits[i]) ? today : { ...today, visits };
}
