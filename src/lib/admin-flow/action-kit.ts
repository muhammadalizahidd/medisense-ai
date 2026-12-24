import { therapistOf } from "./derive";
import { nowMin } from "./time";
import type { AuditEvent, FlowState, Referral, Visit } from "./types";

/* The small tools every workflow action is written with. */

/** Who acts: the signed-in person's name and role in the workflow. */
export type Actor = {
  name: string;
  role: "admin" | "therapist" | "family" | "lead";
  therapistId?: string;
  /** May verify registration and checks: the clinical lead only. */
  canVerify?: boolean;
  /** May record the clinical check on a referral that reports a risk. */
  canTriage?: boolean;
};

export type FlowAction = { type: string } & Record<string, unknown>;

export class FlowError extends Error {}

export const str = (a: FlowAction, k: string) => {
  const v = a[k];
  if (typeof v !== "string") throw new FlowError(`Missing ${k}`);
  return v;
};
export const optStr = (a: FlowAction, k: string) =>
  typeof a[k] === "string" ? (a[k] as string) : undefined;
/** Who sent it from their own account, when the website says somebody did. */
export function requestIn(v: unknown): Referral["request"] {
  if (!v || typeof v !== "object") return undefined;
  const x = v as Record<string, unknown>;
  if (x.origin !== "self" && x.origin !== "family") return undefined;
  const say = (k: string) => (typeof x[k] === "string" ? x[k] : undefined);
  return {
    origin: x.origin,
    by: say("by") ?? "",
    email: say("email") ?? "",
    relationship: say("relationship"),
    previousLiveId: say("previousLiveId"),
  };
}
export const num = (a: FlowAction, k: string) => {
  const v = a[k];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new FlowError(`Missing ${k}`);
  return v;
};
export const bool = (a: FlowAction, k: string) => a[k] === true;

let counter = 0;
export const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}`;

export function audit(
  s: FlowState,
  actor: Actor,
  action: string,
  tone: AuditEvent["tone"],
  record: string,
  patient: string,
  details: string,
) {
  s.audit.unshift({
    id: uid("AU"),
    d: 0,
    min: nowMin(),
    who: actor.name,
    role:
      actor.role === "admin"
        ? "Admin"
        : actor.role === "family"
          ? "Family · app"
          : actor.role === "lead"
            ? "Clinical lead"
            : (therapistOf(s, actor.therapistId)?.discipline ?? "Therapist"),
    action,
    tone,
    record,
    patient,
    details,
  });
}

export function notify(s: FlowState, to: string, title: string, body: string) {
  s.notices.unshift({ id: uid("N"), to, title, body, d: 0, min: nowMin() });
}

export function task(s: FlowState, title: string, owner: string, dueD: number, source: string) {
  s.tasks.unshift({ id: uid("T"), title, owner, dueD, done: false, source });
}

export const refOf = (s: FlowState, id: string) => {
  const r = s.referrals.find((x) => x.id === id);
  if (!r) throw new FlowError("Referral not found");
  return r;
};
export const visitOf = (s: FlowState, id: string) => {
  const v = s.visits.find((x) => x.id === id);
  if (!v) throw new FlowError("Visit not found");
  return v;
};

let nextRef = 1003000;
export function newVisit(s: FlowState, v: Omit<Visit, "id" | "ref">): Visit {
  nextRef = Math.max(nextRef, ...s.visits.map((x) => Number(x.ref.slice(4)) || 0)) + 1;
  const visit = { id: `v${nextRef}`, ref: `APT-${nextRef}`, ...v };
  s.visits.push(visit);
  return visit;
}

/** A therapist may act only on their own offers, visits and close-offs. */
export function mine(actor: Actor, therapistId: string | undefined) {
  if (actor.role === "therapist" && therapistId !== actor.therapistId)
    throw new FlowError("This isn't yours");
}
