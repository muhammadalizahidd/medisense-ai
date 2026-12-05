import "server-only";
import { collections } from "./db";

/** The next visit reference (APT-000123), from one counter shared by every way of booking. */
export async function nextAptRef() {
  const { db } = await collections();
  const r = await db
    .collection<{ _id: string; seq: number }>("counters")
    .findOneAndUpdate(
      { _id: "appointment" },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after" },
    );
  return `APT-${String(r?.seq ?? 1).padStart(6, "0")}`;
}
