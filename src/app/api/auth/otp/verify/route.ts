import { z } from "zod";
import { allowAttempt, startSession } from "@/server/auth";
import { handle, readJson, UserFacingError } from "@/server/http";
import { verifyOtp } from "@/server/otp";
import { sessionUser } from "@/server/session-user";

const schema = z.object({
  email: z.string().trim().toLowerCase().max(200),
  code: z.string().trim().min(6).max(12),
});

/** Signs a patient in with the code from their email. Each code works once. */
export async function POST(request: Request) {
  return handle(async () => {
    const { email, code } = await readJson(request, schema);
    const from = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!allowAttempt(`otp-verify:${from}`)) {
      throw new UserFacingError("Too many attempts. Wait a minute and try again.");
    }
    const user = await verifyOtp(email, code);
    await startSession(user._id);
    return { user: await sessionUser(user) };
  });
}
