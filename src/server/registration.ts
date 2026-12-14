import "server-only";
import type { ObjectId } from "mongodb";
import { collections } from "./db";

/** A therapist's professional registration as HR holds it, for signed documents. */
export async function registrationOf(therapistId: ObjectId) {
  const { therapists } = await collections();
  const t = await therapists.findOne({ _id: therapistId }, { projection: { staff: 1 } });
  const found = t?.staff?.credentials.find((c) => c.kind === "Registration" && c.number);
  return found ? { body: found.body, number: found.number } : null;
}
