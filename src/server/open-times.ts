import "server-only";
import type { ObjectId } from "mongodb";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { allOpenSlots } from "./matching";
import type { UserDoc } from "./models";
import { mustCanAny } from "./permissions";
import { ensureStaff } from "./staff";

/** Open times for one clinician, as ISO strings. Booking rights are needed, as for the short list. */
export async function openTimesFor(user: UserDoc, therapistId: ObjectId, days: number) {
  mustCanAny(user, ["schedule.manage", "schedule.assign"]);
  const { therapists, appointments, db } = await collections();
  const found = await therapists.findOne({ _id: therapistId });
  if (!found || found.active === false) throw new UserFacingError("Clinician not found.", 404);
  const t = await ensureStaff(db, found);
  const held = await appointments
    .find({ therapistId, holdsSlot: true, start: { $gte: new Date() } })
    .toArray();
  const span = Number.isFinite(days) ? Math.min(Math.max(Math.round(days), 7), 180) : 90;
  return allOpenSlots(t, held, { days: span }).map((d) => d.toISOString());
}

/** A clinician's own open times, from today, for booking a follow-up for their own patient. */
export async function ownOpenTimes(user: UserDoc, days: number) {
  if (!user.therapistId) throw new UserFacingError("Only clinicians book their own visits.", 403);
  const { therapists, appointments, db } = await collections();
  const found = await therapists.findOne({ _id: user.therapistId });
  if (!found || found.active === false) throw new UserFacingError("Clinician not found.", 404);
  const t = await ensureStaff(db, found);
  const held = await appointments
    .find({ therapistId: t._id, holdsSlot: true, start: { $gte: new Date() } })
    .toArray();
  const span = Number.isFinite(days) ? Math.min(Math.max(Math.round(days), 7), 180) : 90;
  return allOpenSlots(t, held, { days: span }).map((d) => d.toISOString());
}
