import "server-only";
import { randomUUID } from "node:crypto";
import { ObjectId, type Filter } from "mongodb";
import {
  pullLive,
  toPush,
  visitKey,
  type LiveState,
  type LiveVisit,
} from "@/lib/admin-flow/live-visits";
import { isoOfDay } from "@/lib/admin-flow/time";
import type { FlowState, Patient, Place, Program, Visit, VisitType } from "@/lib/admin-flow/types";
import type { FundingStream, ServiceLocation } from "@/lib/live/catalogue";
import { regionForPostcode } from "@/lib/live/intake-form";
import { ageOn } from "@/lib/live/intake";
import { programOf } from "@/lib/live/program";
import { atMinute, dayOf, kindOf, minuteOf } from "@/lib/live/schedule-view";
import type { AppointmentPurpose, SiteInput } from "@/lib/live/scheduling";
import { nextAptRef } from "./apt-ref";
import { openCareChat } from "./care-chat";
import { collections } from "./db";
import { accountEmailFor, placeholderEmail, supportForDiscipline } from "./intake";
import { adminIds, publish } from "./live";
import { serverLog } from "./log";
import type { AppointmentDoc, ClientDoc, ClientNeed, TherapistDoc } from "./models";
import { mrnAccess, mrnHash, nextMrn } from "./mrn";
import { carryIntakeFiles } from "./referral-inbox";

/*
 * Keeps the admin Calendar and the therapists' live schedules as one set of visits. The rules are
 * in lib/admin-flow/live-visits.ts; this file reads appointments, makes the records a booking
 * needs (patient, service, appointment) and writes changes back.
 */

type Change = <T>(
  run: (state: FlowState, before: FlowState) => Promise<T> | T,
) => Promise<{ result: T; before: FlowState; state: FlowState }>;
type FlowAppointment = AppointmentDoc & {
  flowKey?: string | null;
  flowVisitId?: string | null;
};

const PURPOSE: Record<VisitType, AppointmentPurpose> = {
  Assessment: "Initial Assessment",
  Session: "Treatment Session",
  Review: "Review",
  Discharge: "Discharge Visit",
  "Case conference": "Case Conference",
};
const TYPE: Record<ReturnType<typeof kindOf>, VisitType> = {
  assessment: "Assessment",
  session: "Session",
  review: "Review",
  discharge: "Discharge",
  meeting: "Case conference",
};
const LOCATION: Record<Place, ServiceLocation> = {
  Home: "Home",
  School: "School",
  Community: "Other community location",
  Telehealth: "Telehealth",
};
const FUNDING: Record<Program, FundingStream> = {
  NDIS: "NDIS",
  "Early Childhood": "NDIS",
  "Aged Care": "Aged Care",
  DVA: "DVA",
  "Workers Comp": "Workers Compensation",
  Private: "Private",
};
/** The eight weeks the Dashboard charts, and anything still to close off in them. */
const BACK_DAYS = 60;

function placeOf(a: AppointmentDoc): Place {
  if (a.modality === "Telehealth") return "Telehealth";
  const where = a.site?.location;
  if (where === "Telehealth") return "Telehealth";
  if (where === "School") return "School";
  return !where || where === "Home" || where === "Clinic" ? "Home" : "Community";
}

function stateOf(a: AppointmentDoc): LiveState {
  switch (a.status) {
    case "completed":
      return "done";
    case "no-show":
      return "dna";
    case "cancelled":
    case "late-cancelled":
    case "aborted":
      return "off";
    case "rescheduled":
      return "moved-on";
    default:
      return a.checkIn ? "started" : "open";
  }
}

/** Everything from today on, and recent visits that went ahead, are still open or are followed. */
async function readLive(): Promise<LiveVisit[]> {
  const { appointments, clients, therapists } = await collections();
  const today = new Date(atMinute(dayOf(new Date()), 0));
  const back = new Date(today.getTime() - BACK_DAYS * 86_400_000);
  const query = {
    $or: [
      { start: { $gte: today } },
      { start: { $gte: back }, status: { $in: ["booked", "completed"] } },
      { start: { $gte: back }, flowKey: { $type: "string" } },
    ],
  } as unknown as Filter<AppointmentDoc>;
  const [docs, staff] = await Promise.all([
    appointments
      .find(query, {
        projection: {
          therapistId: 1,
          clientId: 1,
          start: 1,
          end: 1,
          status: 1,
          modality: 1,
          "site.location": 1,
          purpose: 1,
          checkIn: 1,
          cancellation: 1,
          aborted: 1,
          flowKey: 1,
          flowVisitId: 1,
        },
      })
      .toArray() as Promise<FlowAppointment[]>,
    therapists.find({}, { projection: { slug: 1 } }).toArray(),
  ]);
  const people = await clients
    .find(
      {
        _id: {
          $in: [...new Map(docs.map((d) => [d.clientId.toHexString(), d.clientId])).values()],
        },
      },
      { projection: { name: 1, suburb: 1, funding: 1, dateOfBirth: 1 } },
    )
    .toArray();
  const slugOf = new Map(staff.map((t) => [t._id.toHexString(), t.slug]));
  const personOf = new Map(people.map((c) => [c._id.toHexString(), c]));
  const day = dayOf(new Date());
  return docs.flatMap((a) => {
    const person = personOf.get(a.clientId.toHexString());
    const slug = slugOf.get(a.therapistId.toHexString());
    if (!person || !slug) return [];
    const program = programOf(person.funding, person.dateOfBirth);
    const age = person.dateOfBirth ? ageOn(person.dateOfBirth, day) : null;
    return [
      {
        id: a._id.toHexString(),
        clientId: a.clientId.toHexString(),
        patient: person.name,
        program: program === "Other" ? "Private" : program,
        suburb: person.suburb,
        child: age !== null && age < 18,
        therapistId: slug,
        day: dayOf(a.start),
        start: minuteOf(a.start),
        length: Math.round((a.end.getTime() - a.start.getTime()) / 60_000),
        type: TYPE[kindOf(a.purpose ?? "Treatment Session")],
        place: placeOf(a),
        state: stateOf(a),
        startedMin: a.checkIn ? minuteOf(a.checkIn.at) : undefined,
        flowKey: a.flowKey ?? null,
        flowVisitId: a.flowVisitId ?? null,
        reason: a.cancellation
          ? [a.cancellation.reason, a.cancellation.note].filter(Boolean).join(": ")
          : a.aborted?.reason,
        byName: a.cancellation?.actorName ?? a.aborted?.byName,
      } satisfies LiveVisit,
    ];
  });
}

/* ------------------------------------------------------------ one sync at a time */

const LEASE = "visit-sync";
const LEASE_MS = 45_000;

/** Two servers syncing at once could each make the same new patient, so only one runs at a time. */
async function withLease<T>(run: () => Promise<T>, waitMs: number): Promise<T | null> {
  const { db } = await collections();
  const col = db.collection<{ _id: string; until: Date; by: string }>("adminFlowLocks");
  const by = randomUUID();
  const giveUp = Date.now() + waitMs;
  for (;;) {
    const now = new Date();
    try {
      await col.updateOne(
        { _id: LEASE, until: { $lt: now } },
        { $set: { until: new Date(now.getTime() + LEASE_MS), by } },
        { upsert: true },
      );
      break;
    } catch (error) {
      // The document exists with a later time: someone else holds it.
      if ((error as { code?: number }).code !== 11000) throw error;
      if (Date.now() > giveUp) return null;
      await new Promise((done) => setTimeout(done, 400));
    }
  }
  try {
    return await run();
  } finally {
    await col.updateOne({ _id: LEASE, by }, { $set: { until: new Date(0) } });
  }
}

/* ------------------------------------------------------------ the patient record */

const isoFromDob = (dob: string | undefined) => {
  const [d, m, y] = (dob ?? "").split("/");
  return d && m && y && y.length === 4 ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : null;
};

/**
 * The live record of the person a visit is for. A known date of birth must match; without one, the
 * name and the service being delivered must. Anything less makes a new record, because a visit on
 * the wrong person's record is worse than a second record someone can merge.
 */
async function findClient(
  state: FlowState,
  v: Visit,
  patient: Patient | undefined,
  t: TherapistDoc,
) {
  const { clients } = await collections();
  if (patient?.liveClientId) {
    const known = await clients.findOne({ _id: new ObjectId(patient.liveClientId) });
    if (known) return known;
  }
  const found = await clients.find({ name: v.patient }).toArray();
  const referral = state.referrals.find((r) => r.patientId && r.patientId === v.patientId);
  const dob = isoFromDob(referral?.dob);
  const same = found.filter(
    (c) =>
      !c.discharged &&
      (dob
        ? c.dateOfBirth === dob
        : c.needs.some((n) => n.discipline === t.discipline) &&
          (patient !== undefined || c.suburb === v.suburb)),
  );
  return same.length === 1 ? (same[0] ?? null) : null;
}

async function makeClient(
  state: FlowState,
  v: Visit,
  patient: Patient | undefined,
  by: ObjectId,
): Promise<ClientDoc> {
  const { db, clients, users, documents } = await collections();
  const referral = state.referrals.find((r) => r.patientId && r.patientId === v.patientId);
  const contact = patient?.contact;
  const now = new Date();
  const _id = new ObjectId();
  const userId = new ObjectId();
  const mrn = await nextMrn(db, now);
  // An address already used by another account can't be this patient's sign-in.
  const email = await accountEmailFor(contact?.email ?? "", _id).catch(() => placeholderEmail(_id));
  const postcode = patient?.postcode ?? "";
  const doc: ClientDoc = {
    _id,
    mrn,
    name: v.patient,
    dateOfBirth: isoFromDob(referral?.dob),
    email: contact?.email ?? "",
    phone: contact?.phone || null,
    suburb: patient?.suburb ?? v.suburb ?? "To confirm",
    region: regionForPostcode(postcode) === "Brisbane South" ? "Brisbane South" : "Brisbane North",
    funding: FUNDING[patient?.program ?? v.program ?? "Private"],
    needs: [],
    notes: [
      patient?.diagnosis && `Diagnosis (reported): ${patient.diagnosis}`,
      referral?.goals && `Goals: ${referral.goals}`,
      patient?.access && `Access: ${patient.access}`,
    ]
      .filter(Boolean)
      .join("\n"),
    emergencyContact: contact?.name
      ? { name: contact.name, relationship: contact.relation, phone: contact.phone }
      : null,
    precautions:
      [referral?.behaviours, referral?.risk].filter(Boolean).join("; ") || patient?.safety || null,
    fundingDetails: null,
    discharged: null,
    userId,
    createdBy: by,
    createdAt: now,
  };
  await users.insertOne({
    _id: userId,
    email,
    name: v.patient,
    role: "client",
    passwordHash: null,
    invite: { codeHash: mrnHash(mrn), ...mrnAccess(now) },
    therapistId: null,
    clientId: _id,
    phone: contact?.phone || null,
    createdAt: now,
  });
  await clients.insertOne(doc);
  if (referral?.liveId && ObjectId.isValid(referral.liveId)) {
    // What the referrer sent follows the patient to their record.
    await documents.updateMany(
      { referralId: new ObjectId(referral.liveId) },
      { $set: { clientId: _id } },
    );
  }
  await carryIntakeFiles(referral?.emailId, _id);
  return doc;
}

/** The service the visit delivers, opened or allotted to its therapist when nobody has it. */
async function serviceFor(
  client: ClientDoc,
  v: Visit,
  t: TherapistDoc,
  appointmentId: ObjectId,
  by: ObjectId,
) {
  const { clients, assignments, therapists } = await collections();
  const open = client.needs.filter(
    (n) => n.discipline === t.discipline && n.status !== "completed",
  );
  const own = open.find((n) => n.therapistId?.equals(t._id)) ?? open.find((n) => n.therapistId);
  if (own) return own.id;
  const waiting = open[0];
  const now = new Date();
  const need: ClientNeed = waiting
    ? { ...waiting, therapistId: t._id, status: "assigned" }
    : {
        id: randomUUID(),
        support: supportForDiscipline(t.discipline),
        discipline: t.discipline,
        frequency: "Fortnightly",
        location: LOCATION[v.place],
        status: "assigned",
        therapistId: t._id,
        referralId: null,
        openedAt: now,
      };
  if (waiting) {
    await clients.updateOne(
      { _id: client._id, "needs.id": need.id },
      { $set: { "needs.$.therapistId": t._id, "needs.$.status": "assigned" } },
    );
  } else {
    await clients.updateOne({ _id: client._id }, { $push: { needs: need } });
  }
  await assignments.insertOne({
    _id: new ObjectId(),
    clientId: client._id,
    needId: need.id,
    therapistId: t._id,
    discipline: t.discipline,
    status: "accepted",
    appointmentId,
    declineReason: null,
    createdBy: by,
    createdAt: now,
    respondedAt: now,
  });
  await therapists.updateOne({ _id: t._id }, { $inc: { activeClients: 1 } });
  await openCareChat(client, t._id);
  return need.id;
}

const siteOf = (v: Visit, patient: Patient | undefined): SiteInput => ({
  location: LOCATION[v.place],
  locationChangeReason: "",
  address: v.place === "Home" ? (patient?.address ?? "") : "",
  accessNotes: patient?.access ?? "",
  parking: "",
  pets: "",
  supportPerson: patient?.contact.name ?? "",
  siteName: "",
  siteContact: "",
  sitePhone: "",
  room: "",
  permission: false,
  deviceCheck: false,
  consentPlan: patient?.consentSigned ?? false,
  attendees: "",
});

/** Marks a live appointment made from a workflow visit, so it is only ever made once. */
export const VISIT_KEY = "flow-visit-";

type Made = { visitId: string; patientId?: string; liveId: string; clientId: string };

/** Makes the live appointment for one workflow visit, and the patient record it needs. */
async function makeLive(state: FlowState, v: Visit): Promise<Made | "clash"> {
  const { appointments, therapists } = await collections();
  const key = VISIT_KEY + v.id;
  const already = await appointments.findOne({ idempotencyKey: key });
  if (already)
    return {
      visitId: v.id,
      patientId: v.patientId,
      liveId: already._id.toHexString(),
      clientId: already.clientId.toHexString(),
    };
  const t = await therapists.findOne({ slug: v.therapistId });
  if (!t) throw new Error(`No live record for therapist ${v.therapistId}`);
  const start = new Date(atMinute(isoOfDay(v.d), v.start));
  const end = new Date(start.getTime() + v.length * 60_000);
  // Checked before the patient record is made, so a clash leaves nothing behind.
  const taken = await appointments.findOne({
    therapistId: t._id,
    holdsSlot: true,
    start: { $lt: end },
    end: { $gt: start },
  });
  if (taken) return "clash";
  const by = (await adminIds())[0] ?? t.userId;
  const patient = state.patients.find((p) => p.id === v.patientId);
  const client =
    (await findClient(state, v, patient, t)) ?? (await makeClient(state, v, patient, by));
  const _id = new ObjectId();
  const needId = await serviceFor(client, v, t, _id, by);
  const doc: FlowAppointment = {
    _id,
    therapistId: t._id,
    clientId: client._id,
    discipline: t.discipline,
    start,
    end,
    status: "booked",
    holdsSlot: true,
    seriesId: null,
    replaces: null,
    cancellation: null,
    needId,
    modality: v.place === "Telehealth" ? "Telehealth" : "In person",
    ref: await nextAptRef(),
    site: siteOf(v, patient),
    purpose: PURPOSE[v.type],
    reason: v.note ?? null,
    confirmedByPatient: v.confirmed ? new Date() : null,
    idempotencyKey: key,
    flowVisitId: v.id,
    flowKey: visitKey(v),
    createdAt: new Date(),
  };
  await appointments.insertOne(doc);
  await publish([t.userId, client.userId], "care", { clientId: client._id.toHexString() });
  return {
    visitId: v.id,
    patientId: v.patientId,
    liveId: _id.toHexString(),
    clientId: client._id.toHexString(),
  };
}

/* ------------------------------------------------------------ changes made by admin */

async function pushChange(v: Visit, live: LiveVisit) {
  const { appointments, therapists, clients } = await collections();
  const _id = new ObjectId(live.id);
  const t = await therapists.findOne({ slug: v.therapistId });
  if (!t) return;
  const now = new Date();
  const start = new Date(atMinute(isoOfDay(v.d), v.start));
  const was = new Date(atMinute(live.day, live.start));
  const set: Partial<FlowAppointment> = { flowKey: visitKey(v) };
  if (v.status === "done") {
    set.status = "completed";
    set.checkOut = { at: now, minutes: v.length, byName: t.name };
  } else if (v.status === "dna" || v.status === "cancelled") {
    const missed = v.status === "dna";
    set.status = missed ? "no-show" : "cancelled";
    set.holdsSlot = false;
    set.cancellation = {
      by: missed ? "client" : "medisense",
      reason: missed ? "Did not attend" : "Cancelled in the Calendar",
      noticeHours: Math.max(0, Math.floor((was.getTime() - now.getTime()) / 3_600_000)),
      chargeable: false,
      actorName: "Admin",
      at: now,
    };
  } else {
    set.start = start;
    set.end = new Date(start.getTime() + v.length * 60_000);
    set.therapistId = t._id;
    set.modality = v.place === "Telehealth" ? "Telehealth" : "In person";
    set.status = "booked";
    set.holdsSlot = true;
    if (start.getTime() !== was.getTime()) {
      set.confirmedByPatient = null;
      set.moved = {
        from: was,
        reason: "Moved in the Calendar",
        byName: "Admin",
        at: now,
        notified: "",
      };
    }
  }
  const saved = await appointments.updateOne(
    { _id, flowKey: live.flowKey } as unknown as Filter<AppointmentDoc>,
    { $set: set as Partial<AppointmentDoc> },
  );
  if (!saved.matchedCount) return;
  const client = await clients.findOne({ _id: new ObjectId(live.clientId) });
  const old = await therapists.findOne({ slug: live.therapistId });
  await publish(
    [t.userId, ...(old ? [old.userId] : []), ...(client ? [client.userId] : [])],
    "care",
    { clientId: live.clientId },
  );
}

/* ------------------------------------------------------------ the sync */

const memory = globalThis as typeof globalThis & { __medisenseVisitSync?: number };
const EVERY_MS = 20_000;

async function agree(list: { id: string; key: string }[]) {
  if (!list.length) return;
  const { appointments } = await collections();
  await appointments.bulkWrite(
    list.map(({ id, key }) => ({
      updateOne: {
        filter: { _id: new ObjectId(id) },
        update: { $set: { flowKey: key } as unknown as Partial<AppointmentDoc> },
      },
    })),
  );
}

async function linkMade(change: Change, made: Made[], clashes: Visit[]) {
  if (!made.length && !clashes.length) return;
  await change((s) => {
    for (const m of made) {
      const v = s.visits.find((x) => x.id === m.visitId);
      if (v) Object.assign(v, { liveId: m.liveId, example: undefined, clash: undefined });
      const p = m.patientId ? s.patients.find((x) => x.id === m.patientId) : undefined;
      if (p) p.liveClientId = m.clientId;
    }
    for (const c of clashes) {
      const v = s.visits.find((x) => x.id === c.id);
      if (v) v.clash = visitKey(v);
    }
  });
}

/** Brings both sides into step. `force` runs now, instead of at most every 20 seconds. */
export async function syncVisits(load: () => Promise<FlowState>, change: Change, force = false) {
  const last = memory.__medisenseVisitSync ?? 0;
  if (!force && Date.now() - last < EVERY_MS) return;
  memory.__medisenseVisitSync = Date.now();
  await withLease(
    async () => {
      const live = await readLive();
      const trial = structuredClone(await load());
      let agreed = pullLive(trial, live);
      if (agreed.changed) {
        const saved = await change((s) => {
          agreed = pullLive(s, live);
        });
        trial.visits = saved.state.visits;
      }
      await agree(agreed.agreed);
      const keyNow = new Map(agreed.agreed.map((a) => [a.id, a.key]));
      const known = live.map((l) => ({ ...l, flowKey: keyNow.get(l.id) ?? l.flowKey }));
      const state = structuredClone(await load());
      const { make, change: moved } = toPush(state, known);
      for (const m of moved) {
        try {
          await pushChange(m.visit, m.live);
        } catch (error) {
          serverLog(`[visits] could not change ${m.visit.ref}: ${String(error)}`);
        }
      }
      const made: Made[] = [];
      const clashes: Visit[] = [];
      for (const v of make) {
        try {
          const done = await makeLive(state, v);
          if (done === "clash") clashes.push(v);
          else {
            made.push(done);
            // The next visit of a new patient in this same run finds the record just made.
            const p = state.patients.find((x) => x.id === done.patientId);
            if (p) p.liveClientId = done.clientId;
          }
        } catch (error) {
          serverLog(`[visits] could not add ${v.ref} to the live schedule: ${String(error)}`);
        }
      }
      await linkMade(change, made, clashes);
    },
    force ? 8000 : 0,
  );
}

/**
 * Makes the live record of a starting-data visit when its therapist opens it, so it can be
 * started, noted and closed off like any other.
 */
export async function openPracticeVisit(
  load: () => Promise<FlowState>,
  change: Change,
  visitId: string,
  mayOpen: (v: Visit) => boolean,
): Promise<
  { appointmentId: string; clientId: string } | "missing" | "finished" | "clash" | "busy"
> {
  const done = await withLease(async () => {
    const state = await load();
    const v = state.visits.find((x) => x.id === visitId);
    if (!v || !mayOpen(v)) return "missing" as const;
    if (v.liveId) {
      const { appointments } = await collections();
      const a = await appointments.findOne({ _id: new ObjectId(v.liveId) });
      if (a) return { appointmentId: v.liveId, clientId: a.clientId.toHexString() };
    }
    if (v.status !== "booked") return "finished" as const;
    const made = await makeLive(state, v);
    if (made === "clash") return "clash" as const;
    await linkMade(change, [made], []);
    return { appointmentId: made.liveId, clientId: made.clientId };
  }, 20_000);
  return done ?? "busy";
}
