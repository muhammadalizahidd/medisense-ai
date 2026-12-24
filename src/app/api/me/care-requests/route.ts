import { allowAttempt, requireUser } from "@/server/auth";
import { careRequests, submitCareRequest } from "@/server/care-requests";
import { handle, UserFacingError } from "@/server/http";

/** Therapy and family requests sent from this account. */
export async function GET() {
  return handle(async () => careRequests(await requireUser("client")));
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("client");
    if (!allowAttempt(`care-request:${user._id.toHexString()}`)) {
      throw new UserFacingError("Too many attempts. Wait a minute and try again.");
    }
    const body: unknown = await request.json().catch(() => {
      throw new UserFacingError("The request couldn't be read.");
    });
    return submitCareRequest(user, body);
  });
}
