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

/** Stored scopes narrowed to the ones the portal knows, so an old value never grants anything. */
const knownScopes = (scope: string[]): AccessScope[] =>
  accessScopes.filter((s) => scope.includes(s));
import { clearCache } from "./cache";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { audit } from "./live";
import type { UserDoc } from "./models";

/*
 * Family accounts (Patient App & Web Portal spec, sections 5 and 6): one account, more than one
 * patient, each link verified by staff. The account's own record is always "Self". Asking to link
 * a record never reveals whether an MRN exists; staff see what matched and decide.
 */

const OPEN = ["tentative", "booked"] as const;

/** The account's own record, whichever patient it is looking at right now. */
const ownRecord = (user: UserDoc) => user.homeClientId ?? user.clientId;

export async function familyOf(user: UserDoc): Promise<FamilyDto> {
  const { patientAccess, clients, appointments, therapists } = await collections();
  const own = ownRecord(user);
  const links = await patientAccess.find({ userId: user._id }).sort({ requestedAt: -1 }).toArray();
  const approved = links.filter((l) => l.status === "Approved" && l.clientId);
  const ids = [...(own ? [own] : []), ...approved.map((l) => l.clientId as ObjectId)];
  const [records, visits] = await Promise.all([
    clients.find({ _id: { $in: ids } }, { projection: { name: 1, mrn: 1 } }).toArray(),
    appointments
      .find(
        { clientId: { $in: ids }, status: { $in: [...OPEN] }, start: { $gte: new Date() } },
        { projection: { clientId: 1, start: 1, discipline: 1, therapistId: 1 } },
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
    const theirs = visits.filter((v) => v.clientId.equals(id));
    const next = theirs[0];
    const link = approved.find((l) => l.clientId?.equals(id));
    return [
      {
        clientId: id.toHexString(),
        name: record.name,
        mrn: record.mrn ?? "",
        relationship: own?.equals(id) ? "Self" : (link?.relationship ?? "Parent or guardian"),
        // The patient's own record has everything; a linked person only what was granted.
        scope: own?.equals(id) ? null : knownScopes(link?.scope ?? []),
        active: Boolean(user.clientId?.equals(id)),
        nextVisit: next
          ? {
              start: next.start.toISOString(),
              discipline: next.discipline,
              therapistName: staff.find((t) => t._id.equals(next.therapistId))?.name ?? "",
            }
          : null,
        upcoming: theirs.length,
      },
    ];
  });
  return {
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
      })),
  };
}

export async function requestLink(user: UserDoc, input: LinkRequestInput) {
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
  // The same answer whether or not the details matched a record.
  return {
    message:
      "Request sent. Medisense will check the details and your relationship to the patient, then let you know.",
  };
}

/** Choose which linked patient this session looks at; null goes back to the account's own record. */
export async function switchPatient(user: UserDoc, sessionId: string, clientId: string | null) {
  const { patientAccess, sessions } = await collections();
  const own = ownRecord(user);
  const target = clientId ? new ObjectId(clientId) : own;
  if (!target) throw new UserFacingError("No patient to show.");
  if (!own?.equals(target)) {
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
      scope: r.scope ?? [],
      note: r.note,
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
  scope: AccessScope[] = [],
) {
  const { patientAccess } = await collections();
  const row = await patientAccess.findOne({ _id: new ObjectId(id) });
  if (!row) throw new UserFacingError("Request not found.", 404);
  // Changing what an approved link may use; the link itself stays approved.
  if (decision === "Scope") {
    if (row.status !== "Approved")
      throw new UserFacingError("Only an approved link can have its access changed.");
    await patientAccess.updateOne(
      { _id: row._id },
      { $set: { scope, decidedBy: { id: admin._id, name: admin.name }, decidedAt: new Date() } },
    );
    clearCache();
    await audit(
      admin,
      `Changed what a family access link may use (${scope.join(", ") || "nothing"})`,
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
        decidedBy: { id: admin._id, name: admin.name },
        decidedAt: new Date(),
      },
    },
  );
  // Sessions read access afresh, so a revoked link closes at once.
  clearCache();
  await audit(admin, `${status} a family access link (${row.relationship})`, row.clientId);
  return { message: `Access ${status.toLowerCase()}.` };
}
