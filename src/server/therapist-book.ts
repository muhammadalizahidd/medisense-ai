import "server-only";
import { ObjectId } from "mongodb";
import type { AddPatientInput, AddPatientResult, BookingOptionsDto } from "@/lib/live/intake";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { addPatientAndBook, bookingOptions, searchPatients } from "./intake";
import type { UserDoc } from "./models";

/*
 * A clinician booking a visit for their own patient. It reuses the admin booking rules, but the
 * clinician and the patients are fixed to the signed-in therapist, whatever the browser sends.
 */

function ownId(user: UserDoc): ObjectId {
  if (!user.therapistId) throw new UserFacingError("Only clinicians book their own visits.", 409);
  return user.therapistId;
}

/** Only this clinician, with their free times from today. */
export async function ownBookingOptions(
  user: UserDoc,
  minutes: number,
): Promise<BookingOptionsDto> {
  return bookingOptions(user, minutes, false, null, ownId(user));
}

/** Patients with an open course of care assigned to this clinician. */
export async function searchOwnPatients(user: UserDoc, q: string) {
  return searchPatients(q, ownId(user));
}

export async function bookOwnPatient(
  user: UserDoc,
  input: AddPatientInput,
): Promise<AddPatientResult> {
  const me = ownId(user);
  if (input.mode !== "existing" || !input.clientId) {
    throw new UserFacingError("Choose one of your own patients to book.", 400);
  }
  if (input.core.therapistId !== me.toHexString()) {
    throw new UserFacingError("You can only book visits for yourself.", 409);
  }
  const { clients } = await collections();
  const mine = await clients.findOne(
    {
      _id: new ObjectId(input.clientId),
      needs: { $elemMatch: { therapistId: me, status: { $ne: "completed" } } },
    },
    { projection: { _id: 1 } },
  );
  if (!mine) throw new UserFacingError("That patient isn't on your caseload.", 409);
  return addPatientAndBook(user, input, false, { bySelf: true });
}
