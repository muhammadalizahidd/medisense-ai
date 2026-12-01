import { z } from "zod";
import { allowAttempt, hashPassword, requireUser } from "@/server/auth";
import { clearCache } from "@/server/cache";
import { collections } from "@/server/db";
import { handle, readJson, UserFacingError } from "@/server/http";
import { audit } from "@/server/live";
import { verifyOwnCode } from "@/server/otp";
import { PASSWORD_MIN } from "@/lib/live/password";

/** What a patient signs in with: their email, and whether they have a password yet. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser("client");
    return { email: user.email, hasPassword: Boolean(user.passwordHash) };
  });
}

const schema = z.object({
  password: z
    .string()
    .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters for the password`)
    .max(200),
  /** A code emailed to them just now, so someone holding an unlocked device can't change it. */
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from the email"),
});

/**
 * A patient sets a password, or changes or resets it, so they can sign in with their email and
 * password instead of a code each time. A fresh emailed code confirms it's them; email codes keep
 * working too, for when the password is forgotten.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser("client");
    const { password, code } = await readJson(request, schema);
    if (!allowAttempt(`patient-sign-in:${user._id.toHexString()}`)) {
      throw new UserFacingError("Too many attempts. Wait a minute and try again.");
    }
    await verifyOwnCode(user, code);
    const first = !user.passwordHash;
    const { users } = await collections();
    await users.updateOne(
      { _id: user._id },
      { $set: { passwordHash: await hashPassword(password), mustChangePassword: false } },
    );
    // The sign-in check is cached; the next sign-in must see the new password straight away.
    clearCache();
    await audit(user, first ? "Set a password" : "Changed their password", user.clientId);
    return { email: user.email, hasPassword: true };
  });
}
