import { arriveByEmail } from "@/server/admin-flow";
import { handle, UserFacingError } from "@/server/http";
import { fromMailProvider, parseInbound, REFERRALS_ADDRESS } from "@/server/referral-inbox";

export const maxDuration = 60;

/**
 * Emails sent to the referrals address, posted here by the mail provider with
 * INBOUND_EMAIL_SECRET as a bearer token. Without that set, nothing is accepted.
 */
export async function POST(request: Request) {
  if (!fromMailProvider(request)) return Response.json({ error: "Not allowed" }, { status: 401 });
  return handle(async () => {
    const { to, input } = parseInbound(await request.json());
    // Only the referrals address: nobody's own inbox is ever read.
    if (!to.toLowerCase().includes(REFERRALS_ADDRESS))
      throw new UserFacingError(`Only mail to ${REFERRALS_ADDRESS} is read.`);
    const { id } = await arriveByEmail(input);
    return { ok: true, id };
  });
}
