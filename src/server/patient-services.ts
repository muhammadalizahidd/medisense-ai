import "server-only";
import type { ObjectId } from "mongodb";
import { servicesRequestedSchema } from "@/lib/live/intake";
import { z } from "zod";
import { collections } from "./db";
import { UserFacingError } from "./http";
import { adminIds, audit, publish } from "./live";
import { extraNeeds, extrasIssues } from "./intake";
import type { UserDoc } from "./models";

export const addServicesSchema = z.object({ services: servicesRequestedSchema.min(1) });
export type AddServicesInput = z.infer<typeof addServicesSchema>;

/**
 * More services for a patient already on the books. Each becomes a request waiting for a therapist,
 * the same as services asked for in the intake form; nothing is booked or allotted here.
 */
export async function addServices(admin: UserDoc, clientId: ObjectId, input: AddServicesInput) {
  const issues = extrasIssues({ services: input.services });
  if (issues.length) throw new UserFacingError(issues.join(" "), 400);
  const { clients } = await collections();
  const client = await clients.findOne({ _id: clientId });
  if (!client) throw new UserFacingError("Patient not found.", 404);
  if (client.discharged) {
    throw new UserFacingError("This patient has been discharged, so no service can be added.", 409);
  }
  const have = new Set(client.needs.map((n) => n.support));
  const fresh = extraNeeds(
    input.services.filter((s) => !have.has(s.support)),
    new Date(),
  );
  if (!fresh.length) {
    throw new UserFacingError("The patient already has every service chosen.", 409);
  }
  await clients.updateOne({ _id: clientId }, { $push: { needs: { $each: fresh } } });
  await audit(
    admin,
    `Added ${fresh.length === 1 ? "a service request" : `${fresh.length} service requests`}: ${fresh
      .map((n) => n.support)
      .join(", ")}`,
    clientId,
  );
  await publish(await adminIds(), "care", { clientId: clientId.toHexString() });
  return { added: fresh.length, supports: fresh.map((n) => n.support) };
}
