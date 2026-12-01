import { linkRequestSchema } from "@/lib/live/family";
import { allowAttempt, requireUser } from "@/server/auth";
import { editLinkRequest, withdrawLinkRequest } from "@/server/family";
import { handle, readJson, UserFacingError } from "@/server/http";

/** Correct one of this account's pending link requests. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("client");
    if (!allowAttempt(`link:${user._id.toHexString()}`)) {
      throw new UserFacingError("Too many attempts. Wait a minute and try again.");
    }
    const { id } = await params;
    return editLinkRequest(user, id, await readJson(request, linkRequestSchema));
  });
}

/** Withdraw one of this account's pending link requests. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser("client");
    return withdrawLinkRequest(user, (await params).id);
  });
}
