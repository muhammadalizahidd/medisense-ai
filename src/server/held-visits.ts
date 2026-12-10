import "server-only";
import { ObjectId } from "mongodb";
import type { AcceptanceKind } from "@/lib/live/acceptance";
import { slotLabel } from "@/lib/live/time";
import { collections } from "./db";
import { notify } from "./live";
import type { AppointmentDoc, AssignmentDoc, UserDoc } from "./models";

/** The request that asks the clinician to accept a held visit. */
export function acceptanceRequest(
  visit: Pick<AppointmentDoc, "_id" | "clientId" | "therapistId" | "discipline" | "needId">,
  kind: AcceptanceKind,
  createdBy: ObjectId,
  at: Date,
): AssignmentDoc {
  return {
    _id: new ObjectId(),
    clientId: visit.clientId,
    needId: visit.needId ?? "",
    therapistId: visit.therapistId,
    discipline: visit.discipline,
    status: "pending",
    appointmentId: visit._id,
    declineReason: null,
    createdBy,
    createdAt: at,
    respondedAt: null,
    kind,
  };
}

/**
 * Visits held while a referral was reviewed. Once it is accepted, a visit that needs the clinician's
 * yes asks them now; any other is confirmed. Nothing is confirmed on a clinician's behalf.
 */
export async function releaseHeldVisits(referralId: ObjectId, admin: UserDoc) {
  const db = await collections();
  const held = await db.appointments.find({ referralId, status: "tentative" }).toArray();
  let confirmed = 0;
  let requested = 0;
  for (const visit of held) {
    if (!visit.needsAcceptance) {
      await db.appointments.updateOne({ _id: visit._id }, { $set: { status: "booked" } });
      confirmed += 1;
      continue;
    }
    const open = await db.assignments.findOne({ appointmentId: visit._id, status: "pending" });
    if (open) continue;
    await db.assignments.insertOne(
      acceptanceRequest(visit, visit.needsAcceptance, admin._id, new Date()),
    );
    requested += 1;
    const therapistUser = await db.users.findOne(
      { therapistId: visit.therapistId },
      { projection: { _id: 1 } },
    );
    if (therapistUser)
      await notify([therapistUser._id], {
        title: `${visit.needsAcceptance === "case" ? "New patient" : "Visit"} request: ${slotLabel(visit.start)}`,
        body: "The referral was accepted. Accept or decline it from your requests.",
        href: "/therapist",
      });
  }
  return { confirmed, requested };
}
