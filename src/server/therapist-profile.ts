import "server-only";
import { Binary, ObjectId } from "mongodb";
import { DOCUMENT_MAX_BYTES, DOCUMENT_TYPES } from "@/lib/live/catalogue";
import type {
  AdminRequestInput,
  ClinicalContextInput,
  PatientSummaryDto,
} from "@/lib/live/patient-summary";
import { assertMyPatient } from "./care-therapist";
import { createTask, taskCol } from "./coord";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { adminIds, audit, publish } from "./live";
import type { UserDoc } from "./models";
import { participantProfile } from "./participants";

/** Contacts, consents, details and what is waiting, for a patient the therapist treats. */
export async function therapistSummary(user: UserDoc, id: ObjectId): Promise<PatientSummaryDto> {
  await assertMyPatient(user, id);
  const db = await collections();
  const tasks = await taskCol();
  const [p, client, visits, mine] = await Promise.all([
    participantProfile(id),
    db.clients.findOne({ _id: id }, { projection: { clinicalContext: 1 } }),
    db.appointments
      .find(
        {
          clientId: id,
          therapistId: user.therapistId ?? new ObjectId(),
          $or: [{ "changeRequests.resolved": false }, { moved: { $type: "object" } }],
        },
        { projection: { start: 1, changeRequests: 1, moved: 1 } },
      )
      .toArray(),
    tasks
      .find(
        { clientId: id, assigneeId: user._id, status: { $nin: ["Completed", "Cancelled"] } },
        { projection: { title: 1, dueAt: 1 } },
      )
      .sort({ dueAt: 1 })
      .limit(20)
      .toArray(),
  ]);
  const context = client?.clinicalContext;
  const d = p.details;
  return {
    completeness: p.completeness,
    contacts: p.contacts
      .filter((c) => c.state !== "Revoked")
      .map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        relationship: c.relationship,
        phone: c.phone,
        responsibilities: c.responsibilities,
        state: c.state,
        authorityExpires: c.authorityExpires,
      })),
    consents: p.consents.map((c) => ({
      key: c.key,
      label: c.label,
      state: c.state,
      respondent: c.respondent,
      at: c.at,
    })),
    details: {
      preferredName: d.preferredName,
      pronouns: d.pronouns,
      street: d.address.street,
      suburb: d.address.suburb,
      postcode: d.address.postcode,
      language: d.language,
      interpreter: d.interpreter,
      accessibility: d.accessibility,
      accessibilityNotes: d.accessibilityNotes,
      contactMode: d.contactMode,
      contactTime: d.contactTime,
    },
    clinical: {
      diagnosis: p.clinical.reportedDiagnosis?.text ?? "",
      medicines: context?.medicines ?? "",
      allergies: context?.allergies ?? "",
      risksReviewed: context?.risksReviewed
        ? {
            byName: context.risksReviewed.byName,
            at: context.risksReviewed.at.toISOString(),
          }
        : null,
      updated: context ? { byName: context.byName, at: context.at.toISOString() } : null,
    },
    tasks: mine.map((t) => ({
      id: t._id.toHexString(),
      title: t.title,
      dueAt: t.dueAt?.toISOString() ?? null,
      overdue: Boolean(t.dueAt && t.dueAt.getTime() < Date.now()),
    })),
    changeRequests: visits.flatMap((v) =>
      (v.changeRequests ?? [])
        // What the clinician asked scheduling for is not a request to answer.
        .filter((r) => !r.resolved && !r.note.startsWith("Clinician:"))
        .slice(0, 1)
        .map((r) => ({
          appointmentId: v._id.toHexString(),
          start: v.start.toISOString(),
          by: r.by ?? "Patient",
          reason: r.reason ?? r.note,
          setting: r.setting ?? "",
        })),
    ),
    moved: visits.filter((v) => v.moved).map((v) => v._id.toHexString()),
    referrals: p.referrals.map((r) => ({
      id: r.id,
      reference: r.reference,
      status: r.status,
      createdAt: r.createdAt,
      from: r.submitter,
    })),
  };
}

async function tellStaff(clientId: ObjectId) {
  const { users } = await collections();
  const staff = await users
    .find({ role: { $in: ["admin", "therapist"] } }, { projection: { _id: 1 } })
    .toArray();
  await publish(
    staff.map((x) => x._id),
    "care",
    { clientId: clientId.toHexString() },
  );
}

export async function saveClinicalContext(
  user: UserDoc,
  id: ObjectId,
  input: ClinicalContextInput,
) {
  await assertMyPatient(user, id);
  const { clients } = await collections();
  const client = await clients.findOne(
    { _id: id },
    { projection: { clinicalContext: 1, profile: 1 } },
  );
  if (!client) throw new UserFacingError("Patient not found.", 404);
  const now = new Date();
  await clients.updateOne(
    { _id: id },
    {
      $set: {
        precautions: input.risks || null,
        clinicalContext: {
          medicines: input.medicines,
          allergies: input.allergies,
          risksReviewed: input.risksReviewed
            ? { byName: user.name, at: now }
            : (client.clinicalContext?.risksReviewed ?? null),
          byName: user.name,
          at: now,
        },
        // The diagnosis lives on the participant profile, which is built on first view.
        ...(client.profile && {
          "profile.reportedDiagnosis": input.diagnosis
            ? { text: input.diagnosis, source: user.name }
            : null,
        }),
      },
    },
  );
  await audit(
    user,
    input.risksReviewed ? "Reviewed risks and clinical context" : "Updated clinical context",
    id,
  );
  await tellStaff(id);
}

export async function uploadPatientDocument(user: UserDoc, id: ObjectId, file: File) {
  await assertMyPatient(user, id);
  const { clients, documents } = await collections();
  // The same rule that lets a therapist open a file.
  const treating = await clients.findOne(
    { _id: id, needs: { $elemMatch: { status: "assigned", therapistId: user.therapistId } } },
    { projection: { _id: 1 } },
  );
  if (!treating) throw new UserFacingError("Only the treating therapist can upload here.", 409);
  if (!(DOCUMENT_TYPES as readonly string[]).includes(file.type))
    throw new UserFacingError("Upload a PDF, Word document, JPG or PNG.");
  if (file.size > DOCUMENT_MAX_BYTES) throw new UserFacingError("Files can be up to 5 MB.");
  await documents.insertOne({
    _id: new ObjectId(),
    referralId: null,
    clientId: id,
    kind: "Other",
    name: file.name.slice(0, 160),
    mime: file.type,
    size: file.size,
    data: new Binary(Buffer.from(await file.arrayBuffer())),
    uploadedBy: user.name,
    at: new Date(),
  });
  await audit(user, `Uploaded document: ${file.name.slice(0, 160)}`, id);
  await tellStaff(id);
}

/** A task for admin: book a review, or change details only they keep. */
export async function askAdmin(user: UserDoc, id: ObjectId, input: AdminRequestInput) {
  await assertMyPatient(user, id);
  const { clients } = await collections();
  const client = await clients.findOne({ _id: id }, { projection: { name: 1, needs: 1 } });
  const need = client?.needs.find((n) => n.therapistId?.equals(user.therapistId ?? new ObjectId()));
  if (!client || !need)
    throw new UserFacingError("Only the treating therapist can ask admin here.", 409);
  const [admin] = await adminIds();
  if (!admin) throw new UserFacingError("No admin is set up to receive this.", 409);
  const review = input.kind === "review";
  const due = new Date(Date.now() + 2 * 86_400_000);
  return createTask(user, {
    title: review ? `Book a plan review for ${client.name}` : `Update details for ${client.name}`,
    category: review ? "Appointment Request" : "Administrative Handoff",
    clientId: id.toHexString(),
    needId: need.id,
    assigneeId: admin.toHexString(),
    priority: "Normal",
    dueAt: due.toISOString(),
    noDue: false,
    reminder: "At Due",
    visibility: "Admin Operational Only",
    instructions: input.note,
    checklist: [],
    open: true,
    urgentDetail: "",
  });
}
