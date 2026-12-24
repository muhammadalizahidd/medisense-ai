import { z } from "zod";
import { allowAttempt, hashPassword, inviteMatches, startSession } from "@/server/auth";
import { collections } from "@/server/db";
import { handle, readJson, UserFacingError } from "@/server/http";
import { claimMrnTry, clearMrnTries } from "@/server/mrn-tries";
import { referralByCode } from "@/server/referrals";
import { sessionUser } from "@/server/session-user";
import { PASSWORD_MIN } from "@/lib/live/password";

const schema = z.object({
  /** Required: MRNs run in order, so one on its own proves nothing. */
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter the email address the referral or your record uses.")
    .max(200),
  /** The patient's MRN (MRN-DDMMYYYY-0001), or an older 8-character code. */
  code: z.string().trim().min(6).max(24),
  /** Optional. A patient can also set a password to sign in with email later. */
  password: z.string().max(200).default(""),
});

/** How long an MRN keeps working after each sign-in with it. */
const CODE_DAYS = 365;

/**
 * A patient signs in with their email and the code from their referral or the care team. Once the
 * referral is accepted it opens the patient app; before that it shows the referral's progress.
 * Wrong tries are counted for each email in the database, so they can't be spread across servers.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const { email, code, password } = await readJson(request, schema);
    const from = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!allowAttempt(`activate:${from}`)) {
      throw new UserFacingError("Too many attempts. Wait a minute and try again.");
    }
    const { users } = await collections();
    const now = new Date();

    await claimMrnTry(email);
    const user = await users.findOne({ email, role: "client", login: { $ne: "managed" } });

    if (!user || !inviteMatches(user, code)) {
      // Their account may be for someone else, such as a parent following a child's referral.
      const pending = await referralByCode(email, code);
      if (pending) {
        await clearMrnTries(email);
        return { pending: true, referral: pending };
      }
      throw new UserFacingError(
        "That email and MRN don't match a referral or a patient record. Check both, or ask your care team.",
      );
    }
    await clearMrnTries(email);
    if (user.disabled) throw new UserFacingError("This account is closed. Ask your care team.");
    if (password && password.length < PASSWORD_MIN) {
      throw new UserFacingError(
        `A password needs at least ${PASSWORD_MIN} characters, or leave it blank.`,
      );
    }

    await users.updateOne(
      { _id: user._id },
      {
        $set: {
          ...(password ? { passwordHash: await hashPassword(password) } : {}),
          "invite.expiresAt": new Date(now.getTime() + CODE_DAYS * 86_400_000),
        },
      },
    );
    await startSession(user._id);
    return { user: await sessionUser(user) };
  });
}
