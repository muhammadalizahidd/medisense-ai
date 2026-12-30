import { requestCallback } from "@/lib/admin-flow/portal-actions";
import { callbackSchema } from "@/lib/live/callback";
import { changeFlow } from "@/server/admin-flow";
import { allowAttempt } from "@/server/auth";
import { handle, readJson, UserFacingError } from "@/server/http";
import { clientAddress } from "@/server/uploads";

/** Public: "Ask us to call you". It becomes a task for whoever on the admin team is free. */
export async function POST(request: Request) {
  return handle(async () => {
    if (!allowAttempt(`callback:${clientAddress(request)}`))
      throw new UserFacingError("Too many requests from this connection. Try again in a minute.");
    const input = await readJson(request, callbackSchema);
    if (!input.website) await changeFlow((s) => requestCallback(s, input));
    return { ok: true };
  });
}
