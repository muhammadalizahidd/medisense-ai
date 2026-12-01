import { z } from "zod";
import { currentSessionId, requireUser } from "@/server/auth";
import { switchPatient } from "@/server/family";
import { handle, readJson, UserFacingError } from "@/server/http";

const schema = z.object({ clientId: z.string().length(24).nullable() });

/** Switch the patient this session looks at (a parent moving between their children). */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("client");
    const session = await currentSessionId();
    if (!session) throw new UserFacingError("Sign in again.", 400);
    const { clientId } = await readJson(request, schema);
    return switchPatient(user, session, clientId);
  });
}
