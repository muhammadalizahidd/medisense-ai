import "server-only";
import { randomInt } from "node:crypto";
import { ObjectId } from "mongodb";
import type { Discipline as FlowDiscipline, FlowState, Therapist } from "@/lib/admin-flow/types";
import { isoOfDay } from "@/lib/admin-flow/time";
import type { Discipline } from "@/lib/live/catalogue";
import { hashPassword } from "./auth";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { adminIds, audit, publish } from "./live";
import type { TherapistDoc, UserDoc } from "./models";
import { ensureStaff } from "./staff";

/*
 * Leave, hours, checks and leaving are decided in the shared workflow. The therapist's own live
 * record (their schedule, matching and sign-in) is brought into step after each decision, so a
 * held day or a new finish time blocks a booking there too.
 */

const LIVE_DISCIPLINE: Record<FlowDiscipline, Discipline> = {
  OT: "Occupational Therapy",
  Speech: "Speech Pathology",
  Physio: "Physiotherapy",
  Psychology: "Psychology",
  "Exercise Phys": "Exercise Physiology",
  Nursing: "Nursing",
  Podiatry: "Podiatry",
  Dietetics: "Dietetics",
  "Trauma Therapy": "Trauma Therapy",
};

const changed = <T extends { id: string }>(before: T[], after: T[]) => {
  const old = new Map(before.map((x) => [x.id, JSON.stringify(x)]));
  return {
    kept: after.filter((x) => old.get(x.id) !== JSON.stringify(x)),
    gone: before.filter((x) => !after.some((y) => y.id === x.id)),
  };
};

/** Copies what an action changed about people to their live records. */
export async function syncPeople(before: FlowState, after: FlowState, byName: string) {
  const { therapists, users, sessions } = await collections();
  const touched = new Set<string>();
  const liveOf = (slug: string) => therapists.findOne({ slug });

  const leave = changed(before.leave, after.leave);
  for (const l of [...leave.gone, ...leave.kept]) {
    const t = await liveOf(l.therapistId);
    if (!t) continue;
    const id = `flow-${l.id}`;
    await therapists.updateOne({ _id: t._id }, { $pull: { timeOff: { id } } });
    const stands = !leave.gone.includes(l) && ["pending", "approved", "taken"].includes(l.status);
    if (stands)
      await therapists.updateOne(
        { _id: t._id },
        {
          $push: {
            timeOff: {
              id,
              from: isoOfDay(l.fromD),
              to: isoOfDay(l.toD),
              // Never the kind of leave: the reason is for HR only.
              reason: l.status === "pending" ? "Leave requested (day held)" : "On leave",
              ...(l.part === "day"
                ? {}
                : { startMin: l.fromMin ?? 9 * 60, endMin: l.toMin ?? 17 * 60 }),
            },
          },
        },
      );
    touched.add(l.therapistId);
  }

  for (const h of changed(before.hoursRequests, after.hoursRequests).kept) {
    const t = h.status === "approved" ? await liveOf(h.therapistId) : null;
    if (!t) continue;
    await therapists.updateOne(
      { _id: t._id },
      {
        $push: {
          weeklyChanges: {
            id: h.id,
            from: isoOfDay(h.fromD),
            to: h.toD === null ? null : isoOfDay(h.toD),
            weekly: h.week.map((x) => ({ weekday: x.wd, start: x.start, end: x.end })),
          },
        },
        $set: { availabilityUpdatedAt: new Date() },
      },
    );
    touched.add(h.therapistId);
  }

  for (const t of after.therapists) {
    const old = before.therapists.find((x) => x.id === t.id);
    if (!old || JSON.stringify(old) === JSON.stringify(t)) continue;
    const live = await liveOf(t.id);
    if (!live) continue;
    if (old.status === "pending" && t.status === "active" && live.staff) {
      await therapists.updateOne(
        { _id: live._id },
        {
          $set: {
            "staff.status": "Active",
            "staff.credentials": live.staff.credentials.map((c) =>
              c.required && c.status !== "Verified"
                ? { ...c, status: "Verified" as const, reviewedBy: byName, reviewedAt: new Date() }
                : c,
            ),
          },
        },
      );
      touched.add(t.id);
    }
    if (t.leaving?.status === "confirmed" && old.leaving?.status !== "confirmed") {
      // Sign-in stops after the last day; the record and everything they wrote stay.
      await users.updateOne({ _id: live.userId }, { $set: { lastDay: isoOfDay(t.leaving.lastD) } });
      await sessions.updateMany(
        { userId: live.userId },
        { $min: { expiresAt: new Date(`${isoOfDay(t.leaving.lastD)}T17:00:00+10:00`) } },
      );
      touched.add(t.id);
    }
  }
  if (touched.size) await publish(await adminIds(), "care", {});
}

const temporaryPassword = () => {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from({ length: 14 }, () => alphabet[randomInt(alphabet.length)]).join("");
};

/** The sign-in for someone just invited. They can't be offered work until they're verified. */
export async function createInvited(admin: UserDoc, t: Therapist) {
  const { users, therapists, db } = await collections();
  if (await users.findOne({ email: t.email }))
    throw new UserFacingError("An account already uses this email.", 409);
  if (await therapists.findOne({ slug: t.id }))
    throw new UserFacingError("Someone with this name is already on the team.", 409);
  const temporary = temporaryPassword();
  const userId = new ObjectId();
  const therapistId = new ObjectId();
  await users.insertOne({
    _id: userId,
    email: t.email,
    name: t.name,
    role: "therapist",
    passwordHash: await hashPassword(temporary),
    mustChangePassword: true,
    createdBy: admin._id,
    invite: null,
    therapistId,
    clientId: null,
    phone: t.phone || null,
    createdAt: new Date(),
  });
  const doc: TherapistDoc = {
    _id: therapistId,
    slug: t.id,
    name: t.name,
    discipline: LIVE_DISCIPLINE[t.discipline],
    region: t.area === "North" ? "Brisbane North" : "Brisbane South",
    seniority: t.level,
    capacity: t.limit,
    activeClients: 0,
    caseloadScore: 30,
    sessionMinutes: t.sessionMin,
    weekly: t.week.map((x) => ({ weekday: x.wd, start: x.start, end: x.end })),
    timeOff: [],
    active: true,
    availabilityUpdatedAt: null,
    userId,
  };
  await therapists.insertOne(doc);
  const saved = await ensureStaff(db, doc, true);
  await audit(admin, `Invited therapist ${t.name}`, null);
  await publish(await adminIds(), "care", {});
  return {
    email: t.email,
    temporaryPassword: temporary,
    staffId: saved.staff?.staffId ?? t.staffId,
  };
}
