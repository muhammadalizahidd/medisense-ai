import { allowAttempt, currentUser } from "@/server/auth";
import { collections } from "@/server/db";
import { handle, UserFacingError } from "@/server/http";
import { submitReferral } from "@/server/referrals";
import { clientAddress, readMultipart } from "@/server/uploads";

/** Public: anyone can send a referral without an account (requirements, P01). */
export async function POST(request: Request) {
  return handle(async () => {
    if (!allowAttempt(`referral:${clientAddress(request)}`)) {
      throw new UserFacingError("Too many referrals from this connection. Try again in a minute.");
    }
    const { referral, files } = await readMultipart(request);
    // A signed-in patient's referral for themselves joins their own record. A referral they make
    // for someone else (a child, say) is about that person, so it starts their record instead.
    const user = await currentUser();
    const own =
      user?.role === "client" && user.clientId
        ? await (await collections()).clients.findOne({ _id: user.clientId })
        : null;
    const p = (referral as { participant?: Record<string, unknown> } | null)?.participant ?? {};
    const same = (a: unknown, b: unknown) =>
      String(a ?? "")
        .trim()
        .toLowerCase() ===
      String(b ?? "")
        .trim()
        .toLowerCase();
    const forSelf =
      own !== null &&
      same(`${String(p.firstName ?? "").trim()} ${String(p.lastName ?? "").trim()}`, own.name) &&
      (!own.dateOfBirth || same(p.dateOfBirth, own.dateOfBirth));
    // Referring someone else: the referrer can follow its progress from their portal, nothing more.
    const referrer = !forSelf && user?.role === "client" ? user : null;
    return submitReferral(referral, files, null, forSelf ? own : null, referrer);
  });
}
