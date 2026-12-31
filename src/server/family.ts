import "server-only";
import { ObjectId } from "mongodb";
import {
  accessScopes,
  type AccessRequestDto,
  type AccessScope,
  type FamilyDto,
  type FamilyPatientDto,
  type LinkRequestInput,
} from "@/lib/live/family";
import type { HistoryDto, PortalAppointment, PortalDto } from "@/lib/live/portal";
import type { ClientHomeDto } from "@/lib/live/types";
import { clearCache } from "./cache";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { audit, notify } from "./live";
import { staffWithPermission } from "./permissions";
import type { UserDoc } from "./models";

/*
 * Family accounts (Patient App & Web Portal spec, sections 5 and 6): one account, more than one
 * patient, each link verified by staff. The account's own record is always "Self". Asking to link
 * a record never reveals whether an MRN exists; staff see what matched and decide.
 */

/** Visits a family sees: one a therapist has yet to accept isn't theirs to plan around. */
const OPEN = ["booked"] as const;

/** The account's own record, whichever patient it is looking at right now. */
const ownRecord = (user: UserDoc) => user.homeClientId ?? user.clientId;

/** The same, or null for an account that isn't a patient itself. */
export const ownRecordId = (user: UserDoc) => {
  const own = ownRecord(user);
  return own && !own.equals(user._id) ? own : null;
};

/* -------------------------------------------------------------------- scope */

/**
 * Whether the person signed in may use a module for the patient they are looking at. Their own
 * record allows everything; a linked patient allows only what staff approved.
 */
export const scopeAllows = (user: UserDoc, part: AccessScope) =>
  !user.homeClientId || (user.accessScope ?? []).includes(part);

export function mustScope(user: UserDoc, part: AccessScope) {
  if (!scopeAllows(user, part)) {
    throw new UserFacingError(`${part} for this patient isn't shared with you.`, 404);
  }
}

/** Portal actions and the module each needs; anything else only the patient may do themselves. */
const ACTION_SCOPE: Record<string, AccessScope> = {
  confirm: "Appointments",
  change: "Appointments",
  cancel: "Appointments",
  pick: "Appointments",
  "pick-none": "Appointments",
  cover: "Appointments",
  booking: "Appointments",
  "booking-withdraw": "Appointments",
  contact: "Appointments",
  address: "Appointments",
  health: "Care plan",
  acknowledge: "Care plan",
  activity: "Care plan",
  questionnaire: "Care plan",
  clarify: "Care plan",
  read: "Documents",
};

/** What nobody does on another person's behalf, however much is shared. */
const OWN_ONLY = ["reveal", "consent-withdraw"];

/** The account that looks after someone: everything about their care is shared with it. */
const managesAll = (user: UserDoc) =>
  accessScopes.every((s) => (user.accessScope ?? []).includes(s));

export function mustScopeAction(user: UserDoc, type: string) {
  if (!user.homeClientId) return;
  if (
    type === "update-reply" &&
    (scopeAllows(user, "Appointments") || scopeAllows(user, "Care plan"))
  )
    return;
  const needed = ACTION_SCOPE[type];
  if (!needed && managesAll(user) && !OWN_ONLY.includes(type)) return;
  if (!needed) {
    throw new UserFacingError("Only the patient can change this. Ask them, or the care team.", 404);
  }
  mustScope(user, needed);
}

/** The portal with only what this person may see for a linked patient. */
export function scopePortal(user: UserDoc, d: PortalDto): PortalDto {
  if (!user.homeClientId) return d;
  const has = (m: AccessScope) => scopeAllows(user, m);
  const tabScope = (tab: string): AccessScope | null =>
    tab === "visits" ? "Appointments" : tab === "care" ? "Care plan" : null;
  const updates = d.updates.filter((x) => has(x.kind === "health" ? "Care plan" : "Appointments"));
  return {
    ...d,
    appointments:
      has("Appointments") || has("Telehealth")
        ? d.appointments
            .filter((a) => has("Appointments") || /tele|video/i.test(a.mode))
            .map((a) => (has("Telehealth") ? a : { ...a, telehealthJoinOpen: false }))
        : [],
    bookingRequests: has("Appointments") ? d.bookingRequests : [],
    bookable: has("Appointments") ? d.bookable : [],
    offers: has("Appointments") ? d.offers : [],
    questions: has("Appointments") ? d.questions : [],
    updates,
    plans: has("Care plan") ? d.plans : [],
    discharge: has("Care plan") ? d.discharge : null,
    questionnaires: has("Care plan") ? d.questionnaires : [],
    documents: has("Documents") ? d.documents : [],
    uploads: has("Documents") ? d.uploads : [],
    funding: has("Payments") ? d.funding : null,
    actions: d.actions.filter((a) => {
      if (a.kind === "Update") return updates.some((x) => x.status === "Question for you");
      const m = tabScope(a.tab);
      return m ? has(m) : false;
    }),
    // Representatives and the request history are the patient's own business.
    representatives: [],
    requests: [],
  };
}

/** The history with only what this person may see; a therapy with nothing left is dropped. */
export function scopeHistory(user: UserDoc, d: HistoryDto): HistoryDto {
  if (!user.homeClientId) return d;
  const has = (m: AccessScope) => scopeAllows(user, m);
  const visits = (list: PortalAppointment[]) =>
    has("Appointments")
      ? list
      : has("Telehealth")
        ? list.filter((a) => /tele|video/i.test(a.mode))
        : [];
  const plan = has("Care plan");
  return {
    therapies: d.therapies
      .map((t) => ({
        ...t,
        about: plan ? t.about : "",
        discharge: plan ? t.discharge : null,
        goals: plan ? t.goals : [],
        plans: plan ? t.plans : [],
        visits: visits(t.visits),
        documents: has("Documents") ? t.documents : [],
      }))
      .filter((t) => t.discharge || t.plans.length + t.visits.length + t.documents.length > 0),
    other: {
      visits: visits(d.other.visits),
      documents: has("Documents") ? d.other.documents : [],
    },
    sent: has("Documents") ? d.sent : [],
  };
}

/** The app's home summary with only what this person may see for a linked patient. */
export function scopeHome(user: UserDoc, d: ClientHomeDto): ClientHomeDto {
  if (!user.homeClientId) return d;
  const has = (m: AccessScope) => scopeAllows(user, m);
  return {
    ...d,
    upcoming: has("Appointments") ? d.upcoming : [],
    toRate: has("Appointments") ? d.toRate : [],
    progress: has("Care plan") ? d.progress : { plans: [], reports: [] },
    dischargeAdvice: has("Care plan") ? d.dischargeAdvice : null,
    team: d.team.map((t) => (has("Messages") ? t : { ...t, conversationId: null })),
  };
}

const cleanScope = (scope: readonly string[]) => accessScopes.filter((s) => scope.includes(s));

export async function familyOf(user: UserDoc): Promise<FamilyDto> {
  const { patientAccess, clients, appointments, therapists } = await collections();
  const own = ownRecord(user);
  const [links, main] = await Promise.all([
    patientAccess.find({ userId: user._id }).sort({ requestedAt: -1 }).toArray(),
    managesFamily(user),
  ]);
  const approved = links.filter((l) => l.status === "Approved" && l.clientId);
  const ids = [...(own ? [own] : []), ...approved.map((l) => l.clientId as ObjectId)];
  const [records, visits] = await Promise.all([
    clients.find({ _id: { $in: ids } }, { projection: { name: 1, mrn: 1 } }).toArray(),
    appointments
      .find(
        { clientId: { $in: ids }, status: { $in: [...OPEN] }, start: { $gte: new Date() } },
        {
          projection: {
            clientId: 1,
            start: 1,
            discipline: 1,
            therapistId: 1,
            modality: 1,
            site: 1,
          },
        },
      )
      .sort({ start: 1 })
      .toArray(),
  ]);
  const staff = await therapists
    .find({ _id: { $in: visits.map((v) => v.therapistId) } }, { projection: { name: 1 } })
    .toArray();
  const patients: FamilyPatientDto[] = ids.flatMap((id) => {
    const record = records.find((r) => r._id.equals(id));
    if (!record) return [];
    const link = approved.find((l) => l.clientId?.equals(id));
    const shared = own?.equals(id) || cleanScope(link?.scope ?? []).includes("Appointments");
    const theirs = shared ? visits.filter((v) => v.clientId.equals(id)) : [];
    const next = theirs[0];
    const nameOf = (t: ObjectId) => staff.find((x) => x._id.equals(t))?.name ?? "";
    return [
      {
        clientId: id.toHexString(),
        name: record.name,
        mrn: record.mrn ?? "",
        relationship: own?.equals(id) ? "Self" : (link?.relationship ?? "Parent or guardian"),
        scope: own?.equals(id) ? null : cleanScope(link?.scope ?? []),
        active: Boolean(user.clientId?.equals(id)),
        nextVisit: next
          ? {
              start: next.start.toISOString(),
              discipline: next.discipline,
              therapistName: nameOf(next.therapistId),
            }
          : null,
        upcoming: theirs.length,
        visits: theirs.slice(0, 10).map((v) => ({
          id: v._id.toHexString(),
          start: v.start.toISOString(),
          service: v.discipline,
          clinician: nameOf(v.therapistId),
          mode: v.modality === "Telehealth" ? "Telehealth" : (v.site?.location ?? "Home"),
        })),
      },
    ];
  });
  return {
    main,
    patients,
    requests: links
      .filter((l) => l.status !== "Approved")
      .map((l) => ({
        id: l._id.toHexString(),
        patientName: l.entered.patientName,
        relationship: l.relationship,
        status: l.status,
        requestedAt: l.requestedAt.toISOString(),
        reason: l.reason,
        mrn: l.entered.mrn,
        dob: l.entered.dob,
        note: l.note,
      })),
  };
}

/** Whether this account may add family: anyone except someone else's family member. */
export async function managesFamily(user: UserDoc) {
  const own = ownRecordId(user);
  if (!own) return true;
  const { clients } = await collections();
  const record = await clients.findOne({ _id: own }, { projection: { familyOf: 1 } });
  return !record?.familyOf;
}

/** Someone's family member can't add family or look at other patients. */
export async function mustBeMain(user: UserDoc) {
  if (!(await managesFamily(user)))
    throw new UserFacingError(
      "Your care is managed from a family account, so family can only be added from there.",
      409,
    );
}

export async function requestLink(user: UserDoc, input: LinkRequestInput) {
  await mustBeMain(user);
  const { patientAccess, clients } = await collections();
  const pending = await patientAccess.countDocuments({ userId: user._id, status: "Pending" });
  if (pending >= 5)
    throw new UserFacingError("You have 5 requests waiting. We'll review those first.");
  const match = await clients.findOne(
    { mrn: input.mrn, dateOfBirth: input.dob },
    { projection: { _id: 1 } },
  );
  const own = ownRecord(user);
  if (match && own?.equals(match._id)) {
    throw new UserFacingError("That's your own record: it's already on your account.");
  }
  if (match) {
    const existing = await patientAccess.findOne({
      userId: user._id,
      clientId: match._id,
      status: { $in: ["Pending", "Approved"] },
    });
    if (existing) {
      throw new UserFacingError(
        existing.status === "Approved"
          ? "This patient is already linked to your account."
          : "You've already asked to link this patient. We'll be in touch.",
      );
    }
  }
  await patientAccess.insertOne({
    _id: new ObjectId(),
    userId: user._id,
    clientId: match?._id ?? null,
    relationship: input.relationship,
    scope: ["Appointments", "Care plan", "Documents", "Messages", "Payments"],
    status: "Pending",
    method: "MRN",
    entered: { mrn: input.mrn, dob: input.dob, patientName: input.patientName },
    note: input.note,
    requestedAt: new Date(),
    decidedBy: null,
    decidedAt: null,
    reason: "",
  });
  await audit(user, `Asked to link a patient record (${input.relationship})`, match?._id ?? null);
  // The staff who can approve it hear about it straight away, so the family isn't left waiting.
  await notify(await staffWithPermission("patient-requests.process"), {
    title: "New family access request",
    body: `${user.name} asked to link ${input.patientName} as ${input.relationship.toLowerCase()}.`,
    href: "/care/patient-requests",
  });
  // The same answer whether or not the details matched a record.
  return {
    message:
      "Request sent. Medisense will check the details and your relationship to the patient, then let you know.",
  };
}

/** A pending request the person made themselves, or a clear error. */
async function ownPending(user: UserDoc, id: string) {
  const { patientAccess } = await collections();
  const row = ObjectId.isValid(id)
    ? await patientAccess.findOne({ _id: new ObjectId(id), userId: user._id })
    : null;
  if (!row) throw new UserFacingError("Request not found.", 404);
  if (row.status !== "Pending")
    throw new UserFacingError("Only a request that is still being checked can be changed.");
  return row;
}

/** Correct a pending request (a mistyped MRN or date of birth, say); staff see the new details. */
export async function editLinkRequest(user: UserDoc, id: string, input: LinkRequestInput) {
  const row = await ownPending(user, id);
  const { patientAccess, clients } = await collections();
  const match = await clients.findOne(
    { mrn: input.mrn, dateOfBirth: input.dob },
    { projection: { _id: 1 } },
  );
  if (match && ownRecord(user)?.equals(match._id)) {
    throw new UserFacingError("That's your own record: it's already on your account.");
  }
  await patientAccess.updateOne(
    { _id: row._id },
    {
      $set: {
        clientId: match?._id ?? null,
        relationship: input.relationship,
        entered: { mrn: input.mrn, dob: input.dob, patientName: input.patientName },
        note: input.note,
      },
    },
  );
  await audit(user, "Corrected a family access request", match?._id ?? null);
  await notify(await staffWithPermission("patient-requests.process"), {
    title: "Family access request updated",
    body: `${user.name} changed the details of their request to link ${input.patientName}.`,
    href: "/care/patient-requests",
  });
  return { message: "Request updated. Medisense will check the new details." };
}

/** Take back a request that hasn't been decided yet. */
export async function withdrawLinkRequest(user: UserDoc, id: string) {
  const row = await ownPending(user, id);
  const { patientAccess } = await collections();
  await patientAccess.deleteOne({ _id: row._id });
  await audit(user, "Withdrew a family access request", row.clientId);
  return { message: "Request withdrawn." };
}

/** Choose which linked patient this session looks at; null goes back to the account's own record. */
export async function switchPatient(user: UserDoc, sessionId: string, clientId: string | null) {
  const { patientAccess, sessions } = await collections();
  const own = ownRecord(user);
  const target = clientId ? new ObjectId(clientId) : own;
  if (!target) throw new UserFacingError("No patient to show.");
  if (!own?.equals(target)) {
    await mustBeMain(user);
    const ok = await patientAccess.findOne({
      userId: user._id,
      clientId: target,
      status: "Approved",
    });
    if (!ok) throw new UserFacingError("You don't have access to that patient.", 404);
  }
  await sessions.updateOne(
    { _id: sessionId },
    { $set: { activeClientId: own?.equals(target) ? null : target } },
  );
  clearCache();
  return { ok: true };
}

/* -------------------------------------------------------------------- staff */

export async function accessRequests(): Promise<AccessRequestDto[]> {
  const { patientAccess, users, clients } = await collections();
  const rows = await patientAccess.find({}).sort({ requestedAt: -1 }).limit(200).toArray();
  const [accounts, records] = await Promise.all([
    users
      .find({ _id: { $in: rows.map((r) => r.userId) } }, { projection: { name: 1, email: 1 } })
      .toArray(),
    clients
      .find(
        { _id: { $in: rows.flatMap((r) => (r.clientId ? [r.clientId] : [])) } },
        { projection: { name: 1, mrn: 1 } },
      )
      .toArray(),
  ]);
  return rows.map((r) => {
    const account = accounts.find((a) => a._id.equals(r.userId));
    const record = r.clientId ? records.find((c) => c._id.equals(r.clientId as ObjectId)) : null;
    return {
      id: r._id.toHexString(),
      account: { name: account?.name ?? "Account", email: account?.email ?? "" },
      entered: r.entered,
      matched: record
        ? { clientId: record._id.toHexString(), name: record.name, mrn: record.mrn ?? "" }
        : null,
      relationship: r.relationship,
      note: r.note,
      scope: r.scope ?? [],
      status: r.status,
      requestedAt: r.requestedAt.toISOString(),
      decidedBy: r.decidedBy?.name ?? null,
      decidedAt: r.decidedAt?.toISOString() ?? null,
      reason: r.reason,
    };
  });
}

export async function decideAccess(
  admin: UserDoc,
  id: string,
  decision: "Approve" | "Reject" | "Revoke" | "Scope",
  reason: string,
  scope: readonly string[] = [],
) {
  const { patientAccess, clients, users } = await collections();
  const row = await patientAccess.findOne({ _id: new ObjectId(id) });
  if (!row) throw new UserFacingError("Request not found.", 404);
  if (decision === "Approve") {
    const account = await users.findOne({ _id: row.userId }, { projection: { clientId: 1 } });
    const own = account?.clientId
      ? await clients.findOne({ _id: account.clientId }, { projection: { familyOf: 1 } })
      : null;
    if (own?.familyOf)
      throw new UserFacingError(
        "This account is a family member on someone else's account, so it can't be given other patients.",
        409,
      );
  }
  const chosen = cleanScope(scope);
  if ((decision === "Approve" || decision === "Scope") && chosen.length === 0) {
    throw new UserFacingError("Choose at least one thing to share.");
  }
  if (decision === "Scope") {
    if (row.status !== "Approved")
      throw new UserFacingError("Only an approved link can be changed.");
    await patientAccess.updateOne({ _id: row._id }, { $set: { scope: chosen } });
    clearCache();
    await audit(
      admin,
      `Changed what a family access link shares: ${chosen.join(", ")}`,
      row.clientId,
    );
    return { message: "Access updated." };
  }
  if (decision === "Revoke") {
    if (row.status !== "Approved")
      throw new UserFacingError("Only an approved link can be revoked.");
    if (reason.length < 3) throw new UserFacingError("Say why access is being removed.");
  } else {
    if (row.status !== "Pending") throw new UserFacingError("This request was already decided.");
    if (decision === "Approve" && !row.clientId) {
      throw new UserFacingError(
        "The details didn't match a record, so this can't be approved. Reject it with a reason.",
      );
    }
    if (decision === "Reject" && reason.length < 3)
      throw new UserFacingError("Give a reason the person will see.");
  }
  const status =
    decision === "Approve" ? "Approved" : decision === "Reject" ? "Rejected" : "Revoked";
  await patientAccess.updateOne(
    { _id: row._id },
    {
      $set: {
        status,
        reason,
        ...(decision === "Approve" ? { scope: chosen } : {}),
        decidedBy: { id: admin._id, name: admin.name },
        decidedAt: new Date(),
      },
    },
  );
  // Someone whose family link is removed is no longer that account's to manage or hear about.
  if (status === "Revoked" && row.clientId)
    await clients.updateOne(
      { _id: row.clientId, familyOf: row.userId },
      { $set: { familyOf: null } },
    );
  // Sessions read access afresh, so a revoked link closes at once.
  clearCache();
  await audit(admin, `${status} a family access link (${row.relationship})`, row.clientId);
  return { message: `Access ${status.toLowerCase()}.` };
}
