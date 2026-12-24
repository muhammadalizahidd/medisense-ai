import "server-only";
import { createHash } from "node:crypto";
import { collections } from "./db";
import { UserFacingError } from "./http";

/*
 * Limits guessing at MRNs, which run in order. Each email gets five tries an hour, counted in the
 * database so that every server sees the same number. A right answer clears the count.
 */

export const MRN_TRIES = 5;
const HOUR = 3_600_000;

type Tries = { _id: string; count: number; until: Date };

const idOf = (email: string) => createHash("sha256").update(email).digest("hex");

const triesCol = async () => (await collections()).db.collection<Tries>("mrnTries");

/** Counts this try before the MRN is checked, so tries sent at the same moment all count. */
export async function claimMrnTry(email: string, now = new Date()) {
  const col = await triesCol();
  await col.deleteMany({ until: { $lte: now } });
  const row = await col.findOneAndUpdate(
    { _id: idOf(email) },
    { $inc: { count: 1 }, $setOnInsert: { until: new Date(now.getTime() + HOUR) } },
    { upsert: true, returnDocument: "after" },
  );
  if ((row?.count ?? 1) > MRN_TRIES) {
    throw new UserFacingError(
      "Too many tries with this email. Wait an hour, or ask your care team.",
    );
  }
}

export async function clearMrnTries(email: string) {
  await (await triesCol()).deleteOne({ _id: idOf(email) });
}
