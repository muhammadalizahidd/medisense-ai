import "server-only";
import type { ObjectId } from "mongodb";
import { z } from "zod";
import { dischargeReasons } from "@/lib/live/catalogue";
import type { UnsharedPlansDto } from "@/lib/live/types";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { adminIds, audit, notify, publish } from "./live";
import type { ClientDoc, UserDoc } from "./models";
import type { PlanExtDoc } from "./tplan";

/** For an update that takes a patient back into care: the discharge moves to their history. */
export const keepDischarge = (c: Pick<ClientDoc, "discharged">) =>
  c.discharged ? { pastDischarges: { $each: [c.discharged] } } : {};

export const dischargeSchema = z.object({
  reason: z.enum(dischargeReasons),
  outcomes: z.string().trim().min(10, "Summarise the outcomes").max(3000),
  outstandingRisks: z.string().trim().max(2000),
  advice: z.string().trim().max(2000),
  handover: z.string().trim().max(2000),
  /** Signed plans the patient hasn't seen, which their therapist chose to share on leaving. */
  sharePlans: z
    .array(z.string().regex(/^[a-f0-9]{24}$/))
    .max(50)
    .default([]),
  signed: z.literal(true, "Sign the discharge summary"),
});

/** Signed plans the patient was never shown. A therapist may share their own; others are counted. */
export async function unsharedPlans(user: UserDoc, clientId: ObjectId): Promise<UnsharedPlansDto> {
  const db = await collections();
  const client = await db.clients.findOne({ _id: clientId });
  if (!client) throw new UserFacingError("Patient not found.", 404);
  if (
    user.role === "therapist" &&
    !client.needs.some((n) => user.therapistId?.equals(n.therapistId))
  )
    throw new UserFacingError("Patient not found.", 404);
  const plans = await db.plans
    .find({ clientId, approved: { $ne: null } })
    .sort({ createdAt: -1 })
    .toArray();
  const exts = await db.db
    .collection<PlanExtDoc>("planExt")
    .find({ _id: { $in: plans.map((p) => p._id) } }, { projection: { sharing: 1 } })
    .toArray();
  const hidden = plans.filter((p) => {
    const x = exts.find((e) => e._id.equals(p._id));
    // `by` is kept when sharing is taken back, and that choice stands.
    return x && !x.sharing.shared && !x.sharing.by;
  });
  const own = hidden.filter((p) => user.therapistId?.equals(p.therapistId));
  return {
    plans: own.map((p) => ({
      id: p._id.toHexString(),
      service: p.support,
      version: p.version,
      goals: p.goals.length,
    })),
    others: hidden.length - own.length,
  };
}

/**
 * Ends a patient's care: future visits are cancelled by Medisense (never charged), open requests
 * are withdrawn, each therapist's caseload drops by one, and everyone involved is told.
 */
export async function dischargePatient(
  user: UserDoc,
  clientId: ObjectId,
  input: z.infer<typeof dischargeSchema>,
) {
  const db = await collections();
  const client = await db.clients.findOne({ _id: clientId });
  if (!client) throw new UserFacingError("Patient not found.", 404);
  if (client.discharged)
    throw new UserFacingError("This patient has already been discharged.", 409);
  const assignedTo = client.needs.flatMap((n) =>
    n.status === "assigned" && n.therapistId ? [n.therapistId] : [],
  );
  if (user.role === "therapist" && !assignedTo.some((id) => user.therapistId?.equals(id))) {
    throw new UserFacingError("Only this patient's therapist or an admin can discharge them.", 409);
  }

  const now = new Date();
  const future = await db.appointments
    .find({ clientId, status: "booked", start: { $gt: now } })
    .toArray();
  const pending = await db.assignments.find({ clientId, status: "pending" }).toArray();
  const therapists = await db.therapists
    .find({ _id: { $in: assignedTo } }, { projection: { userId: 1, name: 1 } })
    .toArray();

  const plans = await db.plans.find({ clientId }).toArray();
  const signedPlans = plans.filter((p) => p.approved).map((p) => p._id);
  const draftPlans = plans.filter((p) => !p.approved).map((p) => p._id);
  const mine = (await unsharedPlans(user, clientId)).plans.map((p) => p.id);
  if (input.sharePlans.some((id) => !mine.includes(id)))
    throw new UserFacingError(
      "Only the treating therapist can share a plan. Reload and try again.",
    );
  const toShare = plans.filter((p) => input.sharePlans.includes(p._id.toHexString()));

  const session = db.db.client.startSession();
  try {
    await session.withTransaction(async () => {
      for (const v of future) {
        await db.appointments.updateOne(
          { _id: v._id },
          {
            $set: {
              status: "cancelled",
              holdsSlot: false,
              cancellation: {
                by: "medisense",
                reason: "Discharged",
                noticeHours: Math.max(
                  0,
                  Math.floor((v.start.getTime() - now.getTime()) / 3_600_000),
                ),
                chargeable: false,
                actorName: user.name,
                at: now,
              },
            },
          },
          { session },
        );
      }
      for (const a of pending) {
        await db.assignments.updateOne(
          { _id: a._id },
          { $set: { status: "withdrawn", respondedAt: now } },
          { session },
        );
        await db.appointments.updateOne(
          { _id: a.appointmentId },
          { $set: { status: "cancelled", holdsSlot: false } },
          { session },
        );
      }
      for (const t of therapists) {
        await db.therapists.updateOne({ _id: t._id }, { $inc: { activeClients: -1 } }, { session });
      }
      await db.clients.updateOne(
        { _id: clientId },
        {
          $set: {
            discharged: {
              at: now,
              reason: input.reason,
              byName: user.name,
              outcomes: input.outcomes,
              outstandingRisks: input.outstandingRisks,
              advice: input.advice,
              handover: input.handover,
              signedBy: user.name,
            },
            needs: client.needs.map((n) =>
              n.status === "assigned" ? { ...n, status: "completed" as const } : n,
            ),
          },
        },
        { session },
      );
      // Only a signed plan was ever followed, so only a signed plan is completed.
      const open = ["Active", "Under Review", "Revised", "Draft"] as const;
      for (const [approved, status] of [
        [{ $ne: null }, "Completed"],
        [null, "Discontinued"],
      ] as const)
        await db.plans.updateMany(
          { clientId, status: { $in: [...open] }, approved },
          { $set: { status, updatedAt: now } },
          { session },
        );
      const planExt = db.db.collection<PlanExtDoc>("planExt");
      for (const [ids, state] of [
        [signedPlans, "Completed"],
        [draftPlans, "Discontinued"],
      ] as const)
        await planExt.updateMany(
          { _id: { $in: ids }, state: { $nin: ["Completed", "Discontinued", "Superseded"] } },
          {
            $set: { state },
            $push: {
              timeline: {
                at: now,
                by: user.name,
                action: `${state} at discharge`,
                reason: input.reason,
              },
            },
          },
          { session },
        );
      for (const p of toShare)
        await planExt.updateOne(
          { _id: p._id },
          {
            $set: {
              sharing: {
                shared: true,
                recipients: ["Participant"],
                goalIds: p.goals.map((g) => g.id),
                by: user.name,
                at: now,
                acknowledged: null,
              },
            },
            $push: {
              timeline: { at: now, by: user.name, action: "Shared at discharge", reason: "" },
            },
          },
          { session },
        );
      await db.referrals.updateMany(
        { clientId, status: "Accepted" },
        {
          $set: { status: "Closed", updatedAt: now },
          $push: { history: { status: "Closed", byName: user.name, note: "Discharged", at: now } },
        },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  const cancelled = future.length ? `${future.length} upcoming visits were cancelled. ` : "";
  await notify([client.userId], {
    title: "Your care with Medisense has finished",
    body: `${input.reason}. ${cancelled}${input.advice ? `Advice: ${input.advice.slice(0, 120)} ` : ""}You can still rate your visits and read your history in the app.`,
    href: "/mobile/patient",
  });
  await notify(
    therapists.map((t) => t.userId).filter((id) => !id.equals(user._id)),
    {
      title: `${client.name} has been discharged`,
      body: `${input.reason}, by ${user.name}.`,
      href: "/therapist",
    },
  );
  await notify(
    (await adminIds()).filter((id) => !id.equals(user._id)),
    {
      title: `${client.name} has been discharged`,
      body: `${input.reason}, by ${user.name}. ${future.length} future visits cancelled.`,
      href: `/care/${clientId.toHexString()}`,
    },
  );
  await audit(user, `Discharged: ${input.reason}`, clientId);
  await publish(
    [...(await adminIds()), client.userId, ...therapists.map((t) => t.userId)],
    "care",
    { clientId: clientId.toHexString() },
  );
  return { cancelledVisits: future.length, withdrawn: pending.length };
}

export const patientProfileSchema = z
  .object({
    emergencyContact: z
      .object({
        name: z.string().trim().min(2, "Enter their name").max(80),
        relationship: z.string().trim().min(2, "Enter how they know the patient").max(40),
        phone: z.string().trim().min(6, "Enter their phone number").max(30),
      })
      .nullable(),
  })
  .strict();

/** The patient keeps their emergency contact up to date. Their own number is checked by admin first. */
export async function savePatientProfile(
  user: UserDoc,
  input: z.infer<typeof patientProfileSchema>,
) {
  const { clients } = await collections();
  if (!user.clientId)
    throw new UserFacingError("No patient record is linked to this account.", 404);
  await clients.updateOne(
    { _id: user.clientId },
    { $set: { emergencyContact: input.emergencyContact } },
  );
  await audit(user, "Updated the emergency contact", user.clientId);
  await publish(await adminIds(), "care", { clientId: user.clientId.toHexString() });
}
