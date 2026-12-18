import "server-only";
import { ObjectId } from "mongodb";
import { collections } from "./db";

type Key = { clientId: ObjectId; needId: string };

const keyOf = (k: Key) => `${k.clientId.toHexString()}:${k.needId}`;

/**
 * The OT workspace each plan is worked in: the newest OT assessment for the same patient and
 * service, matched the way an assessment finds its plan. Plans without one (other disciplines,
 * older records) are left out and keep the standalone plan page.
 */
export async function otWorkspaces(keys: Key[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!keys.length) return out;
  const c = await collections();
  const clientIds = [...new Set(keys.map((k) => k.clientId.toHexString()))].map(
    (x) => new ObjectId(x),
  );
  const wanted = new Set(keys.map(keyOf));
  const found = await c.assessments
    .find(
      { clientId: { $in: clientIds }, status: { $ne: "Cancelled" } },
      { projection: { _id: 1, clientId: 1, needId: 1 }, sort: { createdAt: -1 } },
    )
    .toArray();
  const candidates = found.filter((a) => wanted.has(keyOf(a)));
  if (!candidates.length) return out;
  const ot = new Set(
    (
      await c.db
        .collection<{ _id: ObjectId; ot?: unknown }>("assessExt")
        .find(
          { _id: { $in: candidates.map((a) => a._id) }, ot: { $exists: true, $ne: null } },
          { projection: { _id: 1 } },
        )
        .toArray()
    ).map((e) => e._id.toHexString()),
  );
  for (const a of candidates) {
    const k = keyOf(a);
    if (!out.has(k) && ot.has(a._id.toHexString())) out.set(k, a._id.toHexString());
  }
  return out;
}

/** The workspace address for one plan, or null when it has no OT assessment. */
export async function otWorkspaceFor(planId: string) {
  if (!ObjectId.isValid(planId)) return null;
  const { plans } = await collections();
  const plan = await plans.findOne(
    { _id: new ObjectId(planId) },
    { projection: { clientId: 1, needId: 1 } },
  );
  if (!plan) return null;
  const id = (await otWorkspaces([plan])).get(keyOf(plan));
  return id ?? null;
}

export const workspaceKey = keyOf;
