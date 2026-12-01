import { z } from "zod";
import { allowAttempt } from "@/server/auth";
import { handle, readJson, UserFacingError } from "@/server/http";
import { OTP_SECONDS, requestOtp } from "@/server/otp";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
});

/**
 * A patient asks for a one-time sign-in code by email. The reply is the same whether or not the
 * email has an account; demo addresses (ending .test) get their code back to show on screen.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const { email } = await readJson(request, schema);
    const from = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!allowAttempt(`otp-request:${from}`) || !allowAttempt(`otp-request:${email}`)) {
      throw new UserFacingError("Too many requests. Wait a minute and try again.");
    }
    const { demoCode } = await requestOtp(email);
    return {
      message: `If ${email} has a Medisense account, a 6-digit code is on its way. It expires in 1 minute.`,
      expiresIn: OTP_SECONDS,
      ...(demoCode ? { demoCode } : {}),
    };
  });
}
