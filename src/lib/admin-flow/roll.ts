import {
  businessDaysBetween,
  dayFromIso,
  flowDay,
  mondayOf,
  monthName,
  nowMin,
  yearOf,
} from "./time";
import type { FlowState, Visit } from "./types";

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
    const id = closeOffId(v.id);
    if (waiting.has(id)) continue;
    next.closeOff.push({
      id,
      therapistId: v.therapistId,
      patient: v.patient,
      bdAgo: businessDaysBetween(v.d, 0),
      type: v.type,
      place: v.place,
      startedNotEnded: v.startedMin !== undefined,
    });
  }
  return next;
}

/** An example visit as it stands now, or the same object when nothing changed. */
function played(v: Visit): Visit {
  if (!v.example || v.status !== "booked" || v.d > 0) return v;
  if (v.d < 0 || v.start + v.length <= nowMin()) return { ...v, status: "done", closedOff: true };
  if (v.start <= nowMin() && v.startedMin === undefined) return { ...v, startedMin: v.start };
  return v;
}

/**
 * The saved state as it stands at this moment: moved to today, with the example visits up to date.
 * Returns the same object when there is nothing to change.
 */
export function rollForward(state: FlowState): FlowState {
  const by = state.seededFor ? dayFromIso(state.seededFor) : 0;
  const today = by === 0 ? state : toToday(state, by);
  const visits = today.visits.map(played);
  return visits.every((v, i) => v === today.visits[i]) ? today : { ...today, visits };
}
