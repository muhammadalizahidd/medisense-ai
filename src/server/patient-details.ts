import "server-only";
import { ObjectId } from "mongodb";
import type { FlowState } from "@/lib/admin-flow/types";
import { regionForPostcode } from "@/lib/live/intake-form";
import { collections } from "./db";

/**
 * Writes a contact detail or address admin just approved to the patient's own record. The email
 * they sign in with is separate and doesn't change.
 */
export async function savePatientDetails(s: FlowState, requestId: string) {
  const r = s.appRequests.find((x) => x.id === requestId);
  const liveId = s.patients.find((p) => p.id === r?.patientId)?.liveClientId;
  if (!r || !liveId || r.kind === "health") return;
  const _id = new ObjectId(liveId);
  const { clients, users } = await collections();
  if (r.kind === "contact") {
    if (r.field === "email") {
      await clients.updateOne({ _id }, { $set: { email: r.after } });
      return;
    }
    await clients.updateOne({ _id }, { $set: { phone: r.after } });
    await users.updateOne({ clientId: _id, role: "client" }, { $set: { phone: r.after } });
    return;
  }
  // Requests from before the address was asked for in parts can't be split safely.
  if (!r.address?.street) return;
  const client = await clients.findOne({ _id }, { projection: { profile: 1 } });
  const { street, suburb, postcode } = r.address;
  await clients.updateOne(
    { _id },
    {
      $set: {
        suburb,
        region:
          regionForPostcode(postcode) === "Brisbane South" ? "Brisbane South" : "Brisbane North",
        ...(client?.profile
          ? {
              "profile.address": {
                ...client.profile.address,
                street,
                suburb,
                state: "QLD",
                postcode,
              },
            }
          : {}),
      },
    },
  );
}
