import { z } from "zod";
import { startSession } from "@/server/auth";
import { collections } from "@/server/db";
import { DEMO_PATIENTS, demoEnabled, staffDemoAccount } from "@/server/demo-accounts";
import { handle, readJson, UserFacingError } from "@/server/http";
import { sessionUser } from "@/server/session-user";

const schema = z.object({ email: z.string().trim().toLowerCase().max(200) });

/**
 * One-click sign-in for the demo accounts (the team's private demo): any demo staff email, or one
 * of the listed demo patients by id. No password or MRN reaches the browser. Set
 * HIDE_TEST_ACCOUNTS=1 to turn this off along with the demo lists.
 */
export async function POST(request: Request) {
  return handle(async () => {
    if (!demoEnabled()) throw new UserFacingError("Not found.", 404);
    const { email: id } = await readJson(request, schema);
    const patient = DEMO_PATIENTS.find((p) => p.id === id);
    const staff = patient ? null : staffDemoAccount(id);
    if (!patient && !staff && !id.endsWith("@medisense.test"))
      throw new UserFacingError("Only demo accounts.", 404);
    const { users, clients } = await collections();
    let user = null;
    if (patient) {
      // A name can belong to more than one record; take the one with an app account.
      const records = await clients
        .find(patient.mrn ? { mrn: patient.mrn } : { name: patient.name }, {
          projection: { _id: 1 },
        })
        .toArray();
      user = await users.findOne({ clientId: { $in: records.map((r) => r._id) }, role: "client" });
    } else {
      user = await users.findOne({
        role: { $in: ["admin", "therapist"] },
        $or: [{ email: id }, ...(staff ? [{ name: staff.name }] : [])],
      });
    }
    if (!user || user.disabled) throw new UserFacingError("Demo account not found.", 404);
    await startSession(user._id);
    return { user: await sessionUser(user) };
  });
}
