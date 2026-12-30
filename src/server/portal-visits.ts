import "server-only";
import { ObjectId } from "mongodb";
import { bookingWhen, linkLivePatient } from "@/lib/admin-flow/portal-actions";
import { therapistOf } from "@/lib/admin-flow/derive";
import { isoOfDay } from "@/lib/admin-flow/time";
import {
  SERVICE_NAME,
  type Discipline as FlowDiscipline,
  type FlowState,
  type Patient,
} from "@/lib/admin-flow/types";
import { practiceId, isPracticeId, PRACTICE } from "@/lib/admin-flow/live-visits";
import { classifyCancellation } from "@/lib/live/cancellation";
import type { PortalAction, PortalAppointment, PortalDto } from "@/lib/live/portal";
import { ageOn } from "@/lib/live/intake";
import { programOf } from "@/lib/live/program";
import { atMinute, dayOf } from "@/lib/live/schedule-view";
import { actOnFlow, changeFlow, loadFlow, stepVisitsNow, visitsChanged } from "./admin-flow";
import { collections } from "./db";
import { UserFacingError } from "./http";
import type { ClientDoc, UserDoc } from "./models";
import { LIVE_DISCIPLINE } from "./people-live";
import { cancelVisit } from "./visits";
import { openPracticeVisit } from "./visits-live";

/*
 * The portal's side of the admin workflow. Visits asked for, changes, offered times and new contact
 * details all live in the one record the admin team works from, so both sides always read the same
 * answer. Nothing here is matched by name: only by the patient's record id.
 */

const iso = (d: number, min: number) => new Date(atMinute(isoOfDay(d), min)).toISOString();

const flowDiscipline = (live: string): FlowDiscipline =>
  (Object.keys(LIVE_DISCIPLINE) as FlowDiscipline[]).find((k) => LIVE_DISCIPLINE[k] === live) ??
  "OT";

const patientIn = (s: FlowState, clientId: ObjectId) =>
  s.patients.find((p) => p.liveClientId === clientId.toHexString());

/** Services with a therapist who said yes: the ones a new visit can be asked for. */
const bookableNeeds = (c: ClientDoc) =>
  c.discharged
    ? []
    : c.needs.filter((n) => n.therapistId && !["waiting", "completed"].includes(n.status));

export type PortalFlow = Pick<
  PortalDto,
  "bookable" | "bookingRequests" | "offers" | "questions" | "updates"
> & {
  /** Where a change asked for one appointment is up to, by appointment id. */
  changes: Map<string, NonNullable<PortalAppointment["changeRequest"]>>;
  /** Visits that so far exist only in the admin Calendar. */
  calendarOnly: Pick<
    PortalAppointment,
    "id" | "ref" | "start" | "end" | "service" | "clinician" | "mode" | "status"
  >[];
};

/** Everything the workflow holds for one patient, in the portal's words. */
export async function portalFlow(c: ClientDoc): Promise<PortalFlow> {
  const s = await loadFlow();
  const { therapists } = await collections();
  const staff = await therapists.find({}, { projection: { name: 1, discipline: 1 } }).toArray();
  const out: PortalFlow = {
    bookable: bookableNeeds(c).map((n) => ({
      needId: n.id,
      service: n.support ?? n.discipline,
      clinician: staff.find((t) => n.therapistId?.equals(t._id))?.name ?? "Your therapist",
    })),
    bookingRequests: [],
    offers: [],
    questions: [],
    updates: [],
    changes: new Map(),
    calendarOnly: [],
  };
  const patient = patientIn(s, c._id);
  if (!patient) return out;
  const nameOf = (id: string | null | undefined) => therapistOf(s, id)?.name ?? "Your therapist";
  const visits = s.visits.filter((v) => v.patientId === patient.id);

  out.bookingRequests = (s.bookingRequests ?? [])
    .filter((b) => b.patientId === patient.id)
    .map((b) => ({
      id: b.id,
      service: SERVICE_NAME[b.discipline],
      clinician: b.therapistId ? nameOf(b.therapistId) : "",
      place: b.place,
      when: bookingWhen(b),
      note: b.note,
      status: (
        {
          new: "Requested",
          booked: "Booked",
          declined: "Declined",
          withdrawn: "Withdrawn",
        } as const
      )[b.status],
      answer: b.outcome ?? "",
      at: iso(b.receivedD, b.receivedMin),
    }));

  for (const ch of s.changes.filter((x) => x.patientId === patient.id)) {
    const visit = visits.find((v) => v.id === ch.visitId);
    if (ch.status === "waiting" && ch.offered?.length)
      out.offers.push({
        id: ch.id,
        service: SERVICE_NAME[ch.discipline],
        clinician: nameOf(ch.therapistId),
        now: iso(visit?.d ?? ch.booked.d, visit?.start ?? ch.booked.start),
        options: ch.offered.flatMap((index) => {
          const o = ch.options[index];
          return o && iso(o.d, o.start) > new Date().toISOString()
            ? [{ index, start: iso(o.d, o.start) }]
            : [];
        }),
      });
    if (!visit || ch.status === "done") continue;
    const key = visit.liveId ?? practiceId(visit.id);
    // Newest first in the workflow, so the first one found is the latest.
    if (!out.changes.has(key))
      out.changes.set(key, {
        type: ch.summary,
        reason: ch.words,
        status:
          ch.status === "new" ? "Asked" : ch.status === "waiting" ? "Times offered" : "Declined",
        answer: ch.status === "declined" ? (ch.outcome ?? "") : "",
        at: iso(ch.receivedD, ch.receivedMin),
      });
  }

  for (const l of s.leave.filter((x) => x.status === "pending"))
    for (const v of visits) {
      const plan = l.plans[v.id];
      if (plan?.family !== "asked" || v.therapistId !== l.therapistId || v.status !== "booked")
        continue;
      out.questions.push({
        visitId: v.id,
        start: iso(v.d, v.start),
        usual: nameOf(v.therapistId),
        cover: nameOf(plan.therapistId),
      });
    }

  out.updates = s.appRequests
    .filter((r) => r.patientId === patient.id)
    .map((r) => ({
      id: r.id,
      kind: r.kind,
      label:
        r.kind === "health"
          ? "Health change"
          : r.kind === "address"
            ? "Address"
            : r.field === "email"
              ? "Email"
              : "Mobile phone",
      text: r.words,
      status: (
        {
          new: "Being checked",
          asked: "Question for you",
          approved: "Approved",
          declined: "Declined",
        } as const
      )[r.status],
      question: r.status === "asked" ? (r.question ?? "Can you tell us more?") : "",
      reason: r.status === "declined" ? (r.reason ?? "") : "",
      at: iso(r.receivedD, r.receivedMin),
    }));

  out.calendarOnly = visits
    // An offer not yet accepted, or a time held while choosing, isn't a visit.
    .filter((v) => !v.liveId && v.status !== "offer" && v.status !== "held")
    .map((v) => ({
      id: practiceId(v.id),
      ref: v.ref,
      start: iso(v.d, v.start),
      end: iso(v.d, v.start + v.length),
      service: SERVICE_NAME[therapistOf(s, v.therapistId)?.discipline ?? patient.discipline],
      clinician: nameOf(v.therapistId),
      mode: v.place === "Community" ? "Community location" : v.place,
      status:
        v.status === "cancelled"
          ? ("Cancelled" as const)
          : v.status === "dna"
            ? ("Missed" as const)
            : v.status === "done" || v.d < 0
              ? ("Completed" as const)
              : ("Upcoming" as const),
    }));
  return out;
}

/* ------------------------------------------------------------------ actions */

const PROGRAM = { Other: "Private" } as const;

async function personFor(c: ClientDoc): Promise<Omit<Patient, "id"> & { liveClientId: string }> {
  const { therapists, agreements } = await collections();
  const need = bookableNeeds(c)[0] ?? c.needs.find((n) => n.status !== "completed") ?? c.needs[0];
  const t =
    need?.therapistId && need.status !== "waiting"
      ? await therapists.findOne({ _id: need.therapistId }, { projection: { slug: 1 } })
      : null;
  const program = programOf(c.funding, c.dateOfBirth);
  const a = c.profile?.address;
  const contact = c.emergencyContact;
  return {
    name: c.name,
    age: c.dateOfBirth ? (ageOn(c.dateOfBirth, dayOf(new Date())) ?? 0) : 0,
    suburb: a?.suburb || c.suburb,
    address: a ? [a.street, a.suburb, a.state, a.postcode].filter(Boolean).join(", ") : "",
    postcode: a?.postcode ?? "",
    program: program === "Other" ? PROGRAM.Other : program,
    discipline: flowDiscipline(need?.discipline ?? ""),
    therapistId: t?.slug ?? null,
    contact: {
      name: contact?.name || c.name,
      relation: contact?.relationship || "patient",
      phone: c.phone || contact?.phone || "",
      method: "call",
      email: c.email || undefined,
    },
    status: c.discharged ? "closed" : t ? "active" : "needs-therapist",
    // Care only starts with consent, so it stands unless they have since refused or withdrawn it.
    consentSigned: !(c.consents ?? []).some(
      (x) => x.key === "general-care" && (x.state === "Refused" || x.state === "Withdrawn"),
    ),
    agreementSigned: !!(await agreements.findOne(
      { clientId: c._id, status: "Signed" },
      { projection: { _id: 1 } },
    )),
    liveClientId: c._id.toHexString(),
  };
}

/** The workflow's record of this patient, made or joined up the first time it is needed. */
async function ensurePatient(c: ClientDoc) {
  const { appointments } = await collections();
  const ids = (
    await appointments.find({ clientId: c._id }, { projection: { _id: 1 } }).toArray()
  ).map((a) => a._id.toHexString());
  const s = await loadFlow();
  const known = patientIn(s, c._id);
  const loose = s.visits.some((v) => v.liveId && !v.patientId && ids.includes(v.liveId));
  if (known && !loose) return known;
  const person = await personFor(c);
  const { result } = await changeFlow((next) => linkLivePatient(next, person, ids));
  return result;
}

/** The workflow visit for an appointment the patient chose, after both sides are in step. */
async function flowVisit(c: ClientDoc, appointmentId: string) {
  const find = (s: FlowState) =>
    isPracticeId(appointmentId)
      ? s.visits.find((v) => v.id === appointmentId.slice(PRACTICE.length))
      : s.visits.find((v) => v.liveId === appointmentId);
  let v = find(await loadFlow());
  if (!v && !isPracticeId(appointmentId)) {
    await stepVisitsNow();
    v = find(await loadFlow());
  }
  const patient = await ensurePatient(c);
  if (v) v = find(await loadFlow());
  if (!v) throw new UserFacingError("The schedule is being updated. Try again in a moment.", 409);
  if (v.patientId !== patient.id) throw new UserFacingError("Visit not found.", 404);
  if (v.status !== "booked" || iso(v.d, v.start) <= new Date().toISOString())
    throw new UserFacingError("Only an upcoming visit can change.", 409);
  return v;
}

/** Cancels straight away, as the notice rule on screen says, and tells everyone. */
async function cancel(u: UserDoc, c: ClientDoc, a: Extract<PortalAction, { type: "cancel" }>) {
  let id = a.appointmentId;
  if (isPracticeId(id)) {
    const patient = await ensurePatient(c);
    const opened = await openPracticeVisit(
      loadFlow,
      changeFlow,
      id.slice(PRACTICE.length),
      (v) => v.patientId === patient.id,
    );
    if (opened === "missing") throw new UserFacingError("Visit not found.", 404);
    if (opened === "finished") throw new UserFacingError("This visit has already finished.", 409);
    // Just booked, and still being copied to the therapist's schedule.
    if (opened === "busy")
      throw new UserFacingError("The schedule is being updated. Try again in a moment.", 409);
    if (typeof opened === "string")
      throw new UserFacingError("Please call us to cancel this visit.", 409);
    id = opened.appointmentId;
  }
  if (!ObjectId.isValid(id)) throw new UserFacingError("Visit not found.", 404);
  const { appointments } = await collections();
  const visit = await appointments.findOne({ _id: new ObjectId(id), clientId: c._id });
  if (!visit) throw new UserFacingError("Visit not found.", 404);
  // Time may have passed since the warning was read, so a late one needs its own yes.
  if (classifyCancellation(visit.start, new Date(), "client").late && !a.lateOk)
    throw new UserFacingError(
      "This visit is now less than 48 hours away, so it counts as a late cancellation. Check the notice and confirm again.",
      409,
    );
  const outcome = await cancelVisit(u, visit._id, { reason: a.reason, note: a.note });
  visitsChanged();
  return outcome.late
    ? "Visit cancelled. It's recorded as a late cancellation."
    : "Visit cancelled.";
}

type FlowPortalAction = Extract<
  PortalAction,
  {
    type:
      | "booking"
      | "booking-withdraw"
      | "change"
      | "cancel"
      | "pick"
      | "pick-none"
      | "cover"
      | "contact"
      | "address"
      | "health"
      | "update-reply";
  }
>;
const FLOW_TYPES = new Set<PortalAction["type"]>([
  "booking",
  "booking-withdraw",
  "change",
  "cancel",
  "pick",
  "pick-none",
  "cover",
  "contact",
  "address",
  "health",
  "update-reply",
]);
export const isFlowAction = (a: PortalAction): a is FlowPortalAction => FLOW_TYPES.has(a.type);

/** Runs a portal action the admin team shares, for the patient being viewed. */
export async function portalFlowAction(u: UserDoc, c: ClientDoc, a: FlowPortalAction) {
  const run = async (action: Parameters<typeof actOnFlow>[1]) => {
    await ensurePatient(c);
    return (await actOnFlow(u, action, true)).message;
  };
  switch (a.type) {
    case "booking": {
      const need = bookableNeeds(c).find((n) => n.id === a.needId);
      if (!need)
        throw new UserFacingError("Choose one of the services you have now, or request therapy.");
      const { therapists } = await collections();
      const t = need.therapistId
        ? await therapists.findOne({ _id: need.therapistId }, { projection: { slug: 1 } })
        : null;
      return run({
        type: "booking.create",
        discipline: flowDiscipline(need.discipline),
        therapistId: t?.slug,
        place: a.place,
        days: a.days,
        time: a.time,
        note: a.note,
      });
    }
    case "booking-withdraw":
      return run({ type: "booking.withdraw", id: a.id });
    case "change": {
      const v = await flowVisit(c, a.appointmentId);
      return run({ type: "change.create", visitId: v.id, kind: a.kind, words: a.reason });
    }
    case "cancel":
      return cancel(u, c, a);
    case "pick":
      return run({ type: "change.pick", id: a.id, option: a.option });
    case "pick-none":
      return run({ type: "change.none", id: a.id, words: a.text });
    case "cover":
      return run({ type: "leave.answer", visitId: a.visitId, agreed: a.agreed });
    case "contact": {
      if (a.field === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.to))
        throw new UserFacingError("Enter a valid email address.");
      if (a.field === "phone" && !/^(\+?61|0)[2-478](\s?\d){8}$/.test(a.to.replace(/\s+/g, " ")))
        throw new UserFacingError("Enter an Australian phone number, like 0412 345 678.");
      const now = a.field === "email" ? c.email : (c.phone ?? "");
      if (now.replace(/\s/g, "").toLowerCase() === a.to.replace(/\s/g, "").toLowerCase())
        throw new UserFacingError("That's what we already have.");
      return run({
        type: "app.create",
        kind: "contact",
        field: a.field,
        words: a.to,
        current: now,
      });
    }
    case "address": {
      const now = c.profile?.address;
      return run({
        type: "app.create",
        kind: "address",
        words: `${a.street}, ${a.suburb} QLD ${a.postcode}`,
        street: a.street,
        suburb: a.suburb,
        postcode: a.postcode,
        current: now
          ? [now.street, now.suburb, now.state, now.postcode].filter(Boolean).join(", ")
          : "",
      });
    }
    case "health":
      return run({ type: "app.create", kind: "health", words: a.text });
    case "update-reply":
      return run({ type: "app.reply", id: a.id, text: a.text });
  }
}
