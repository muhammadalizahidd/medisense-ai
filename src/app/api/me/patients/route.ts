import { linkRequestSchema } from "@/lib/live/family";
import { allowAttempt, requireUser } from "@/server/auth";
import { familyOf, requestLink } from "@/server/family";
import { handle, readJson, UserFacingError } from "@/server/http";

/** The patients on this account (its own and verified links), and its link requests. */
export async function GET() {
  return handle(async () => familyOf(await requireUser("client")));
}

/** Ask to link an existing patient by MRN and date of birth; staff verify before any access. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("client");
    if (!allowAttempt(`link:${user._id.toHexString()}`)) {
      throw new UserFacingError("Too many attempts. Wait a minute and try again.");
    }
    return requestLink(user, await readJson(request, linkRequestSchema));
  });
}
