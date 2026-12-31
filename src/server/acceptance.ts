import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import type { FlowAction } from "@/lib/admin-flow/actions";
import { disciplinesOf } from "@/lib/admin-flow/intake";
import type {
  Discipline as FlowDiscipline,
  FlowState,
  Patient,
  Place,
  Program,
  Referral,
} from "@/lib/admin-flow/types";
import { SERVICE_NAME } from "@/lib/admin-flow/types";
import {
  frequencies,
  supports,
  type Discipline,
  type FundingStream,
  type Support,
} from "@/lib/live/catalogue";
import type { ServiceLocation } from "@/lib/live/catalogue";
import { accessScopes } from "@/lib/live/family";
import {
  familyProblem,
  isFamilyRelationship,
  planLogin,
  planRequested,
  type AcceptedLogin,
  type EmailOwner,
  type LoginAsk,
} from "@/lib/live/family-rules";
import { ageOn } from "@/lib/live/intake";
import { regionForPostcode } from "@/lib/live/intake-form";
import { isFinal, type ReferralStatus } from "@/lib/live/referral";
import { todayInput } from "@/lib/live/time";
import { hashPassword } from "./auth";
import { collections } from "./db";
import { releaseHeldVisits } from "./held-visits";
import { keepDischarge } from "./discharge";
import { UserFacingError } from "./http";
import { placeholderEmail, supportForDiscipline } from "./intake";
import { adminIds, audit, notify, publish } from "./live";
import { serverLog } from "./log";
import type {
  ClientDoc,
  ClientNeed,
  PatientAccessDoc,
  ReferralDoc,
  ServiceRecord,
  UserDoc,
} from "./models";
import { nextMrn } from "./mrn";
import { initialRecord } from "./participants";
import { LIVE_DISCIPLINE } from "./people-live";
import { can } from "./permissions";
import { carryReferralPhoto } from "./photos";
import { carryIntakeFiles } from "./referral-inbox";
import { fundingDetailsOf, needFor, referralPath } from "./referrals";
import { temporaryPassword } from "./temp-password";

/*
 * Accepting someone in the Referrals inbox makes them a patient for real: their record, services,
 * sign-in and family link, saved together or not at all (docs/patient-access-plan.md, 3.3). The
 * record's id comes from the referral, so a double click or a retry finds the patient already made.
 */

export type Accepted = { clientId: string; login: AcceptedLogin };

/** The email is somebody's already: the admin decides who this is before anything is saved. */
export class LoginQuestion extends Error {
  constructor(readonly ask: LoginAsk) {
    super("Choose who this email belongs to.");
  }
}

const FUNDING: Record<Program, FundingStream> = {
  NDIS: "NDIS",
  "Early Childhood": "NDIS",
  "Aged Care": "Aged Care",
  DVA: "DVA",
  "Workers Comp": "Workers Compensation",
  Private: "Private",
};
const LOCATION: Partial<Record<Place, ServiceLocation>> = {
  Home: "Home",
  School: "School",
  Telehealth: "Telehealth",
  Community: "Other community location",
};
const DECISION = { accept: "Accepted", waitlist: "Waitlisted", decline: "Declined" } as const;

/** Starting-data referrals stay a sample: only one that really came in makes a real patient. */
export const isRealReferral = (r: Referral) => !!(r.liveId || r.entered);

const idFrom = (key: string) =>
  new ObjectId(createHash("sha256").update(`accepted:${key}`).digest("hex").slice(0, 24));

/** A REF number can be given out again after a failed save, so it is never the whole key. */
const keyOf = (r: Referral) => r.liveId ?? r.uid ?? [r.id, r.first, r.last, r.dob].join("|");

/** The supports typed into the staff form and how often, when the form was kept. */
function typedSupports(r: Referral): [Support, string][] {
  try {
    const kept: unknown = JSON.parse(r.form?.supports ?? "{}");
    return Object.entries(kept && typeof kept === "object" ? kept : {}).flatMap(([name, freq]) => {
      const support = supports.find((s) => s === name);
      return support ? [[support, String(freq)] as [Support, string]] : [];
    });
  } catch {
    return [];
  }
}

const isoFromDob = (dob: string) => {
  const [d, m, y] = dob.split("/");
  return d && m && y?.length === 4 ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : null;
};

const text = (a: FlowAction, k: string) => (typeof a[k] === "string" ? a[k].trim() : "");

const frequencyOf = (freq: string) => frequencies.find((f) => f === freq) ?? "Other";

/** One service request for each accepted discipline, in the referral's own words where it has them. */
export function needsFor(r: Referral, doc: ReferralDoc | null, only?: Set<FlowDiscipline>) {
  const out: { need: ClientNeed; index: number | null }[] = [];
  const typedNeed = (support: Support, freq: string, s: Referral["services"][number]) => {
    const frequency = frequencyOf(freq);
    const need: ClientNeed = {
      id: randomUUID(),
      support,
      discipline: LIVE_DISCIPLINE[s.discipline],
      frequency,
      ...(frequency === "Other" ? { details: freq } : {}),
      location: LOCATION[s.places as Place] ?? "Home",
      status: "needs-therapist",
      therapistId: null,
      referralId: doc?._id ?? null,
      source: "referral",
      openedAt: new Date(),
    };
    return { need, index: null };
  };
  for (const s of r.services) {
    if (s.decision !== "accept" || (only && !only.has(s.discipline))) continue;
    const discipline: Discipline = LIVE_DISCIPLINE[s.discipline];
    const typed = typedSupports(r).filter(([name]) => disciplinesOf([name])[0] === s.discipline);
    const asked = (doc?.data.supports ?? []).flatMap((x, index) =>
      disciplinesOf([x.support])[0] === s.discipline &&
      (!typed.length || typed.some(([name]) => name === x.support))
        ? [{ x, index }]
        : [],
    );
    if (doc && asked.length) {
      for (const { x, index } of asked) {
        const now = typed.find(([name]) => name === x.support)?.[1];
        const changed = now && now !== x.frequency ? { ...x, frequency: frequencyOf(now) } : x;
        out.push({ need: needFor(doc, changed, discipline), index });
      }
      for (const [name, freq] of typed)
        if (!asked.some(({ x }) => x.support === name)) out.push(typedNeed(name, freq, s));
      continue;
    }
    const wanted = typed.length
      ? typed
      : [[supportForDiscipline(discipline), s.freq] as [Support, string]];
    for (const [name, freq] of wanted) out.push(typedNeed(name, freq, s));
  }
  return out;
}

/** What each requested support was decided, for the website referral's own record. */
function serviceRecords(
  r: Referral,
  doc: ReferralDoc,
  needs: { need: ClientNeed; index: number | null }[],
  byName: string,
): ServiceRecord[] {
  const now = new Date();
  return doc.data.supports.flatMap((x, index) => {
    const kept = doc.services?.find((s) => s.index === index);
    const svc = r.services.find((s) => s.discipline === disciplinesOf([x.support])[0]);
    if (!svc?.decision) return kept ? [kept] : [];
    return [
      {
        index,
        support: x.support,
        decision: DECISION[svc.decision],
        reason: svc.reason ?? "",
        needId: needs.find((n) => n.index === index)?.need.id ?? kept?.needId ?? null,
        byName,
        at: now,
      },
    ];
  });
}

/** Payer details typed into the staff form, for NDIS plans. */
function typedFunding(r: Referral): ClientDoc["fundingDetails"] {
  const f = r.form;
  if (!f?.planNumber) return null;
  const planType = (f.planType ?? "").replace("managed", "Managed");
  return {
    payer: planType === "Agency Managed" ? "NDIA" : f.pmCompany || planType,
    payerEmail: f.pmEmail ?? "",
    ndisNumber: f.planNumber,
    planEndDate: isoFromDob(f.planEnd ?? "") ?? "",
    planType,
  };
}

function recordFor(
  r: Referral,
  patient: Patient,
  doc: ReferralDoc | null,
  ids: { clientId: ObjectId; userId: ObjectId; by: ObjectId; mrn: string; email: string },
): ClientDoc {
  const contact = r.bookingContact;
  const missed = (doc?.data.supports ?? [])
    .filter((x) => !disciplinesOf([x.support]).length)
    .map((x) => x.details || x.support);
  const asked = doc?.request?.request.form;
  const base: ClientDoc = {
    _id: ids.clientId,
    mrn: ids.mrn,
    name: `${r.first} ${r.last}`.trim(),
    dateOfBirth: isoFromDob(r.dob),
    email: ids.email,
    phone: r.form?.phone || doc?.data.participant.phone || contact.phone || null,
    suburb: r.suburb || "To confirm",
    region:
      regionForPostcode(r.postcode) === "Brisbane South" ? "Brisbane South" : "Brisbane North",
    funding: FUNDING[r.program],
    needs: [],
    notes: [
      r.diagnosis && `Diagnosis (reported): ${r.diagnosis}`,
      r.goals && `Goals: ${r.goals}`,
      r.comments && `Comments: ${r.comments}`,
      patient.access && `Access: ${patient.access}`,
      r.present && `Must be present: ${r.present}`,
      missed.length && `Also asked for, not decided yet: ${missed.join(", ")}`,
    ]
      .filter(Boolean)
      .join("\n"),
    // The request form asks who to phone, not how they're related.
    emergencyContact: asked?.emergencyName.trim()
      ? {
          name: asked.emergencyName.trim(),
          relationship: "Emergency contact",
          phone: asked.emergencyMobile.trim(),
        }
      : null,
    precautions:
      [r.behaviours, r.risk, r.clinicalCheck && `Clinical check: ${r.clinicalCheck.note}`]
        .filter(Boolean)
        .join("\n") || null,
    fundingDetails: typedFunding(r) ?? (doc ? fundingDetailsOf(doc.data) : null),
    discharged: null,
    userId: ids.userId,
    createdBy: ids.by,
    createdAt: new Date(),
  };
  const record = { ...base, ...initialRecord(base, doc) };
  // What staff corrected in the form wins over what the website was sent.
  if (record.profile && (r.form || !doc))
    record.profile.address = {
      street: r.form?.street ?? r.address.split(",")[0]?.trim() ?? "",
      suburb: r.suburb,
      state: "QLD",
      postcode: r.postcode,
    };
  if (!doc && contact.name && contact.name.toLowerCase() !== base.name.toLowerCase()) {
    record.contacts.push({
      id: randomUUID(),
      role: "Other",
      name: contact.name,
      organisation: "",
      relationship: contact.relation,
      phone: contact.phone,
      email: contact.email ?? "",
      responsibilities: ["Booking", "General Communication"],
      primaryFor: ["Booking"],
      authorityType: "None",
      authorityScope: [],
      authorityExpires: "",
      restrictions: "",
      contactAllowed: true,
      state: "Unverified",
      verifiedBy: null,
      verifiedAt: null,
      revoked: null,
      source: `Referral ${r.id}`,
      createdAt: base.createdAt,
    });
  }
  return record;
}

/**
 * Makes the accepted referral a real patient. `state` already holds the decision; nothing in it is
 * saved until this has worked, so a failure here leaves the referral undecided.
 */
export async function acceptPatient(
  admin: UserDoc,
  state: FlowState,
  r: Referral,
  action: FlowAction,
): Promise<Accepted> {
  if (!can(admin, "referrals.process"))
    throw new UserFacingError("Your role can't accept referrals.");
  const patient = state.patients.find((p) => p.id === r.patientId);
  if (!patient) throw new UserFacingError("Accept at least one service first.");
  if (r.pills.some((p) => p.label === "Possible duplicate"))
    throw new UserFacingError(
      "This person may already be known. Check the possible duplicate before accepting.",
      409,
    );

  const db = await collections();
  const doc = r.liveId ? await db.referrals.findOne({ _id: new ObjectId(r.liveId) }) : null;
  if (r.liveId && !doc) throw new UserFacingError("The website referral no longer exists.", 409);
  if (doc && isFinal(doc.status))
    throw new UserFacingError(`This referral is ${doc.status.toLowerCase()} on the website.`, 409);

  const ownId = idFrom(keyOf(r));
  const known =
    r.liveClientId ??
    patient.liveClientId ??
    doc?.clientId?.toHexString() ??
    doc?.duplicateDecision?.clientId?.toHexString();
  // Someone who asked for themselves and became a patient meanwhile keeps the one record.
  const asker = doc?.requestedBy
    ? await db.users.findOne({ _id: doc.requestedBy.userId, role: "client" })
    : null;
  const theirs = doc?.origin === "self" ? asker?.clientId?.toHexString() : undefined;
  const existing = await db.clients.findOne({
    _id: known || theirs ? new ObjectId(known ?? theirs) : ownId,
  });
  if (known && !existing) throw new UserFacingError("The matched patient record is missing.", 409);

  const accepted = existing
    ? await addServices(admin, r, doc, existing, existing._id.equals(ownId))
    : await createPatient(admin, r, patient, doc, asker, ownId, action);
  // Files, funding and notices can be repeated, and none of them undoes the patient.
  await afterAccepting(admin, r, doc, accepted).catch((e: unknown) =>
    serverLog(`[accept] follow-up for ${r.id} failed: ${e instanceof Error ? e.message : e}`),
  );
  return accepted;
}

/** The website referral's move to Accepted, with every stage it passes through. */
function referralUpdate(
  doc: ReferralDoc,
  clientId: ObjectId,
  services: ServiceRecord[],
  byName: string,
) {
  const at = new Date();
  const steps: ReferralStatus[] = referralPath(doc.status, "Accepted");
  if (doc.status !== "Accepted" && !steps.length)
    throw new UserFacingError(`A referral that is ${doc.status} can't be accepted.`, 409);
  return {
    $set: {
      status: "Accepted" as const,
      clientId,
      services,
      outcome: { reason: "Ready for booking", byName, at },
      updatedAt: at,
    },
    $push: {
      history: {
        $each: steps.map((status) => ({
          status,
          byName,
          note: status === "Accepted" ? "Accepted in Referrals" : "Decided in Referrals",
          at,
        })),
      },
    },
  };
}

const changedMeanwhile = () =>
  new UserFacingError("Someone else just changed this referral. Refresh and try again.", 409);

async function addServices(
  admin: UserDoc,
  r: Referral,
  doc: ReferralDoc | null,
  client: ClientDoc,
  madeHere: boolean,
): Promise<Accepted> {
  const db = await collections();
  const open = client.discharged
    ? []
    : client.needs.filter((n) => n.status !== "completed").map((n) => n.discipline);
  const fresh = needsFor(r, doc).filter((n) => !open.includes(n.need.discipline));
  const session = db.db.client.startSession();
  try {
    await session.withTransaction(async () => {
      if (fresh.length)
        await db.clients.updateOne(
          { _id: client._id },
          {
            $push: { needs: { $each: fresh.map((n) => n.need) }, ...keepDischarge(client) },
            $set: { discharged: null },
          },
          { session },
        );
      if (!doc) return;
      const moved = await db.referrals.updateOne(
        { _id: doc._id, status: doc.status },
        referralUpdate(doc, client._id, serviceRecords(r, doc, fresh, admin.name), admin.name),
        { session },
      );
      if (moved.matchedCount !== 1) throw changedMeanwhile();
    });
  } finally {
    await session.endSession();
  }
  const clientId = client._id.toHexString();
  if (madeHere) {
    // Made by an earlier try whose answer never arrived: nobody has seen its password.
    const user = await db.users.findOne({ _id: client.userId });
    if (user?.login === "own" && user.mustChangePassword && !user.lastSignInAt) {
      const password = temporaryPassword();
      await db.users.updateOne(
        { _id: user._id },
        { $set: { passwordHash: await hashPassword(password), credentials: issued(admin) } },
      );
      return {
        clientId,
        login: {
          kind: "own",
          name: client.name,
          email: user.email,
          temporaryPassword: password,
        },
      };
    }
  }
  return { clientId, login: { kind: "existing", name: client.name } };
}

const issued = (admin: UserDoc) => ({
  issuedAt: new Date(),
  issuedBy: { id: admin._id, name: admin.name },
  passedOn: null,
});

async function createPatient(
  admin: UserDoc,
  r: Referral,
  patient: Patient,
  doc: ReferralDoc | null,
  /** The account that sent the request, when it came from one. */
  asker: UserDoc | null,
  clientId: ObjectId,
  action: FlowAction,
): Promise<Accepted> {
  const db = await collections();
  const origin = asker ? doc?.origin : undefined;
  const typed = text(action, "email") || r.form?.email || doc?.data.participant.email;
  const email = (
    asker && origin === "self"
      ? asker.email
      : origin === "family"
        ? // Blank means they have none, so it is never filled in with the account's own.
          typeof action.email === "string"
          ? action.email
          : (typed ?? "")
        : typed || doc?.data.booking.email || r.bookingContact.email || ""
  )
    .trim()
    .toLowerCase();
  const holder = email ? await db.users.findOne({ email }) : null;
  const owner: EmailOwner | null = holder && {
    id: holder._id.toHexString(),
    name: holder.name,
    role: holder.role,
    isPatient: !!holder.clientId,
    disabled: !!holder.disabled,
  };
  const dob = isoFromDob(r.dob);
  const choice = action.account;
  const age = dob ? ageOn(dob, todayInput()) : null;
  const adultConsent = action.adultConsent === true;
  /** Who manages this person, the account they join, and the email of a sign-in of their own. */
  let manager: UserDoc | null = null;
  let joins: UserDoc | null = null;
  let ownEmail = "";
  if (asker && origin) {
    const askerOwn = asker.clientId
      ? await db.clients.findOne({ _id: asker.clientId }, { projection: { familyOf: 1 } })
      : null;
    const plan = planRequested({
      origin,
      requester: {
        email: asker.email,
        disabled: !!asker.disabled,
        isMember: !!askerOwn?.familyOf,
      },
      email,
      taken: !!holder,
      age,
      adultConsent,
    });
    if (plan.kind === "stop") throw new UserFacingError(plan.why);
    if (plan.kind === "connect") joins = asker;
    else {
      manager = asker;
      ownEmail = plan.email;
    }
  } else {
    const plan = planLogin({
      email,
      owner,
      choice: choice === "family" || choice === "connect" ? choice : null,
      chosenEmail: text(action, "accountEmail").toLowerCase(),
      age,
      adultConsent,
    });
    if (plan.kind === "ask") throw new LoginQuestion(plan.ask);
    if (plan.kind === "stop") throw new UserFacingError(plan.why);
    if (plan.kind === "connect") joins = holder;
    else if (plan.kind === "family") manager = holder;
    else ownEmail = email;
  }

  const name = `${r.first} ${r.last}`.trim();
  const now = new Date();
  const userId = joins?._id ?? new ObjectId();
  const mrn = doc?.mrn ?? (await nextMrn(db.db, now));
  const needs = needsFor(r, doc);
  const client: ClientDoc = {
    ...recordFor(r, patient, doc, {
      clientId,
      userId,
      by: admin._id,
      mrn,
      email: joins ? joins.email : ownEmail,
    }),
    needs: needs.map((n) => n.need),
  };

  let link: PatientAccessDoc | null = null;
  if (manager) {
    const relationship = isFamilyRelationship(action.relationship)
      ? action.relationship
      : doc?.relationship;
    if (!relationship)
      throw new UserFacingError("Choose how this person is related to the account.");
    const managerId = manager._id;
    const managerOwn = manager.clientId
      ? await db.clients.findOne({ _id: manager.clientId }, { projection: { familyOf: 1 } })
      : null;
    const problem = familyProblem({
      managerIsMember: !!managerOwn?.familyOf,
      personManagesFamily: false,
      personHasOtherManager: false,
      samePerson: false,
    });
    if (problem) throw new UserFacingError(problem, 409);
    client.familyOf = managerId;
    const by = { id: admin._id, name: admin.name };
    link = {
      _id: new ObjectId(),
      userId: managerId,
      clientId,
      relationship,
      scope: [...accessScopes],
      status: "Approved",
      method: "Family",
      entered: { mrn: "", dob: "", patientName: name },
      note: "",
      requestedAt: now,
      decidedBy: by,
      decidedAt: now,
      reason: "Added as family when accepted",
      ...(adultConsent ? { adultConsent: { recordedBy: admin.name, at: now } } : {}),
    };
  }

  const password = ownEmail ? temporaryPassword() : null;
  const user: UserDoc | null = joins
    ? null
    : {
        _id: userId,
        email: ownEmail || placeholderEmail(clientId),
        name,
        role: "client",
        login: ownEmail ? "own" : "managed",
        passwordHash: password ? await hashPassword(password) : null,
        ...(password ? { mustChangePassword: true, credentials: issued(admin) } : {}),
        invite: null,
        therapistId: null,
        clientId,
        phone: client.phone,
        createdBy: admin._id,
        createdAt: now,
      };

  const session = db.db.client.startSession();
  try {
    await session.withTransaction(async () => {
      if (user) await db.users.insertOne(user, { session });
      else {
        const joined = await db.users.updateOne(
          { _id: userId, clientId: null },
          { $set: { clientId, login: "own" } },
          { session },
        );
        if (joined.matchedCount !== 1) throw changedMeanwhile();
      }
      await db.clients.insertOne(client, { session });
      if (link) await db.patientAccess.insertOne(link, { session });
      if (doc) {
        const moved = await db.referrals.updateOne(
          { _id: doc._id, status: doc.status },
          referralUpdate(doc, clientId, serviceRecords(r, doc, needs, admin.name), admin.name),
          { session },
        );
        if (moved.matchedCount !== 1) throw changedMeanwhile();
      }
    });
  } catch (e) {
    if ((e as { code?: number }).code === 11000)
      throw new UserFacingError(
        "This was accepted a moment ago, or the email was just taken. Refresh and check.",
        409,
      );
    throw e;
  } finally {
    await session.endSession();
  }

  const login: AcceptedLogin = password
    ? {
        kind: "own",
        name,
        email: ownEmail,
        temporaryPassword: password,
        ...(manager ? { by: manager.name } : {}),
      }
    : joins
      ? { kind: "connected", name, email: joins.email }
      : { kind: "managed", name, by: manager?.name ?? "" };
  return { clientId: clientId.toHexString(), login };
}

async function afterAccepting(
  admin: UserDoc,
  r: Referral,
  doc: ReferralDoc | null,
  accepted: Accepted,
) {
  const db = await collections();
  const clientId = new ObjectId(accepted.clientId);
  const names = r.services.filter((s) => s.decision === "accept");
  await audit(
    admin,
    `Accepted referral ${doc?.reference ?? r.id}: ${names.map((s) => SERVICE_NAME[s.discipline]).join(", ")}`,
    clientId,
  );
  await carryIntakeFiles(r.emailId, clientId);
  for (const key of r.fileKeys ?? []) await carryIntakeFiles(key, clientId, "Intake form");
  if (doc) {
    await db.documents.updateMany({ referralId: doc._id }, { $set: { clientId } });
    await carryReferralPhoto(doc._id, clientId);
    const { planFromReferral } = await import("./funding");
    await planFromReferral(doc, clientId, admin.name);
    await releaseHeldVisits(doc._id, admin);
  }
  const client = await db.clients.findOne({ _id: clientId }, { projection: { userId: 1 } });
  if (client)
    await notify([client.userId], {
      title:
        doc?.origin === "self"
          ? "Your request was accepted"
          : doc?.origin === "family"
            ? `Your request for ${r.first} was accepted`
            : "Your referral was accepted",
      body: "We're finding the right therapist. We'll tell you as soon as the first visit is set.",
      href: "/patient/home",
    });
  await publish(await adminIds(), "care", { clientId: accepted.clientId });
}
