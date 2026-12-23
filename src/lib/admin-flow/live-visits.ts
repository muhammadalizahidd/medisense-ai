import { applyAction } from "./actions";
import { newVisit } from "./action-kit";
import { closeOffId } from "./roll";
import { dayFromIso, isoOfDay } from "./time";
import type { FlowState, Place, Program, Visit, VisitType } from "./types";

/*
 * The admin Calendar and the therapists' live schedules hold the same visits. Each appointment
 * remembers the version both sides last agreed on (its flowKey), so comparing it with each side
 * shows which one changed. Everything here is pure; src/server/visits-live.ts reads and writes.
 */

export type LiveState = "open" | "started" | "done" | "dna" | "off" | "moved-on";

/** An appointment as the workflow needs it. */
export type LiveVisit = {
  id: string;
  clientId: string;
  patient: string;
  program: Program;
  suburb: string;
  child: boolean;
  therapistId: string;
  /** Brisbane calendar day, YYYY-MM-DD. */
  day: string;
  start: number;
  length: number;
  type: VisitType;
  place: Place;
  state: LiveState;
  /** The version both sides last agreed on; null when they never have. */
  flowKey: string | null;
  /** The workflow visit this appointment was made from. */
  flowVisitId: string | null;
  bookedBy?: string;
  startedMin?: number;
  /** Why it didn't go ahead, and who said so. */
  reason?: string;
  byName?: string;
};

type Keyed = Pick<LiveVisit, "day" | "start" | "length" | "therapistId" | "place" | "state">;
/** A started visit reads as open: starting is recorded on the day, not agreed between the two. */
export const liveKey = (v: Keyed) =>
  [
    v.day,
    v.start,
    v.length,
    v.therapistId,
    v.place === "Telehealth" ? "tele" : "in",
    v.state === "started" ? "open" : v.state,
  ].join("|");

const stateOf = (v: Visit): LiveState =>
  v.status === "done"
    ? "done"
    : v.status === "dna"
      ? "dna"
      : v.status === "cancelled"
        ? "off"
        : "open";

/** The same version line for the workflow's own visit. */
export const visitKey = (v: Visit) =>
  liveKey({
    day: isoOfDay(v.d),
    start: v.start,
    length: v.length,
    therapistId: v.therapistId,
    place: v.place,
    state: stateOf(v),
  });

/** A visit that exists only as starting data still counts on someone's plan or request. */
function inUse(s: FlowState, v: Visit) {
  return (
    s.leave.some((l) => l.plans[v.id]) ||
    s.changes.some((c) => c.visitId === v.id) ||
    s.referrals.some((r) => r.offer?.visitId === v.id)
  );
}

/** Starting-data visits give way to a real one in the same place in the day. */
function makeRoom(s: FlowState, real: Visit) {
  s.visits = s.visits.filter((v) => {
    if (v === real || !v.example || v.liveId || v.d !== real.d || v.status !== "booked")
      return true;
    const overlaps =
      v.therapistId === real.therapistId &&
      v.start < real.start + real.length &&
      real.start < v.start + v.length;
    const samePerson = v.patient === real.patient && v.therapistId === real.therapistId;
    return !(overlaps || samePerson) || inUse(s, v);
  });
}

/**
 * Brings what changed in the live schedules into the workflow. Returns the appointments both sides
 * now agree on, and whether the workflow changed at all.
 */
export function pullLive(s: FlowState, live: LiveVisit[]) {
  const agreed: { id: string; key: string }[] = [];
  let changed = false;
  const byLive = new Map(s.visits.flatMap((v) => (v.liveId ? [[v.liveId, v] as const] : [])));
  for (const l of live) {
    const key = liveKey(l);
    const d = dayFromIso(l.day);
    let v = byLive.get(l.id);
    if (!v && l.flowVisitId) {
      // Made from this visit, but the link back was never saved.
      v = s.visits.find((x) => x.id === l.flowVisitId);
      if (v) {
        v.liveId = l.id;
        v.example = undefined;
        changed = true;
      }
    }
    if (!v) {
      const current = l.state === "open" || l.state === "started" || (l.state === "done" && d <= 0);
      if (d < 0 || !current) continue;
      const patient = s.patients.find(
        (p) =>
          p.liveClientId === l.clientId ||
          (!p.liveClientId && !p.referralId && p.name === l.patient),
      );
      if (patient) patient.liveClientId = l.clientId;
      v = newVisit(s, {
        patientId: patient?.id,
        patient: l.patient,
        program: l.program,
        therapistId: l.therapistId,
        d,
        start: l.start,
        length: l.length,
        type: l.type,
        place: l.place,
        suburb: l.suburb,
        status: l.state === "done" ? "done" : "booked",
        closedOff: l.state === "done",
        child: l.child || undefined,
        startedMin: l.state === "started" ? (l.startedMin ?? l.start) : undefined,
        bookedBy: l.bookedBy,
        liveId: l.id,
      });
      makeRoom(s, v);
      agreed.push({ id: l.id, key });
      changed = true;
      continue;
    }
    if (l.state === "started" && v.startedMin === undefined) {
      v.startedMin = l.startedMin ?? l.start;
      changed = true;
    }
    if (key === l.flowKey) continue;
    if (l.flowKey === null && visitKey(v) === key) {
      agreed.push({ id: l.id, key });
      continue;
    }
    changed = true;
    const moved = v.d !== d || v.start !== l.start || v.therapistId !== l.therapistId;
    v.d = d;
    v.start = l.start;
    v.length = l.length;
    v.therapistId = l.therapistId;
    if ((l.place === "Telehealth") !== (v.place === "Telehealth")) v.place = l.place;
    if (moved) v.changeRequested = false;
    if (l.state === "done") {
      v.status = "done";
      v.closedOff = true;
      const done = closeOffId(v.id);
      s.closeOff = s.closeOff.filter((c) => c.id !== done);
    } else if (l.state === "moved-on") {
      // Replaced by another appointment, which comes in as its own visit.
      v.status = "cancelled";
      v.closedOff = true;
    } else if (l.state === "dna" || l.state === "off") {
      if (v.status !== "dna" && v.status !== "cancelled") {
        applyAction(
          s,
          {
            type: "system.visitMissed",
            visitId: v.id,
            what: l.state === "dna" ? "dna" : "cancelled",
            reason: l.reason ?? "no reason given",
          },
          { name: l.byName ?? "Therapist", role: "therapist", therapistId: l.therapistId },
        );
      }
    } else {
      v.status = "booked";
      v.closedOff = false;
      if (moved) makeRoom(s, v);
    }
    agreed.push({ id: l.id, key });
  }
  return { agreed, changed };
}

/**
 * Workflow visits the live schedules don't have yet, or have in an older version. Starting data,
 * offers and held times stay in the workflow: nothing has been booked with a real person.
 */
export function toPush(s: FlowState, live: LiveVisit[]) {
  const byId = new Map(live.map((l) => [l.id, l]));
  const make: Visit[] = [];
  const change: { visit: Visit; live: LiveVisit }[] = [];
  for (const v of s.visits) {
    if (!v.liveId) {
      if (v.example || v.status !== "booked" || v.d < 0 || v.closedOff) continue;
      // Already refused once at this time; it's tried again when it moves.
      if (v.clash !== visitKey(v)) make.push(v);
      continue;
    }
    const l = byId.get(v.liveId);
    if (!l || liveKey(l) === visitKey(v)) continue;
    // "Moved on" reads as cancelled here, which both sides already agree about.
    if (l.state === "moved-on" && stateOf(v) === "off") continue;
    if (liveKey(l) === l.flowKey) change.push({ visit: v, live: l });
  }
  return { make, change };
}

/** Marks what must be made in the live record when it is opened from a therapist's schedule. */
export const PRACTICE = "practice-";
export const practiceId = (visitId: string) => `${PRACTICE}${visitId}`;
export const isPracticeId = (id: string) => id.startsWith(PRACTICE);

/** The visits only the workflow knows about, for the therapist's own schedule. */
export const workflowOnly = (s: FlowState, therapistId: string) =>
  s.visits.filter(
    (v) =>
      v.therapistId === therapistId &&
      !v.liveId &&
      (v.status === "booked" || v.status === "done" || v.status === "held"),
  );
