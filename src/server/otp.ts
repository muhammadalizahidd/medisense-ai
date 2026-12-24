import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { collections } from "./db";
import { demoEnabled } from "./demo-accounts";
import { UserFacingError } from "./http";
import { signInCodeEmail } from "./email-template";
import { mailConfigured, sendMail } from "./mailer";
import type { UserDoc } from "./models";

/*
 * Email one-time codes for patients (the Patient App & Web Portal specification, section 2: an
 * account signs in with a verified email and a code; the MRN is never a password).
 * Only a hash of the code is stored. A code lasts one minute and allows five tries; a new code can
 * be sent once a minute, so the next one is ready as the last runs out. The answer never says whether an email has an account.
 */

/** How long a code works, in seconds. */
export const OTP_SECONDS = 60;
const MAX_TRIES = 5;
const RESEND_SECONDS = 60;

const hash = (email: string, code: string) =>
  createHash("sha256")
    .update(`${email}:${code}:${process.env.OTP_SECRET ?? "medisense"}`)
    .digest("hex");

/** Demo patients use made-up addresses; only those see their code on screen, never a real one. */
const isDemoAddress = (email: string) => /\.test$/i.test(email);

export async function requestOtp(rawEmail: string): Promise<{ demoCode?: string }> {
  const email = rawEmail.trim().toLowerCase();
  const { users } = await collections();
  const user = await users.findOne({ email, role: "client", login: { $ne: "managed" } });
  if (!user) {
    // Codes are for patients and families. Staff (admins and therapists) sign in with their
    // password, so a staff email gets no code and is told so plainly instead of waiting for one.
    const staff = await users.findOne({ email, role: { $in: ["admin", "therapist"] } });
    if (staff)
      throw new UserFacingError(
        `${email} is registered to a staff ${staff.role === "admin" ? "admin" : "therapist"} account. Staff sign in with their password: choose "Sign in another way".`,
      );
  }
  // Otherwise the same answer for anyone: no way to learn which patients have an account.
  if (!user || user.disabled) return {};
  const now = new Date();
  if (user.otp && now.getTime() - user.otp.sentAt.getTime() < RESEND_SECONDS * 1000) {
    throw new UserFacingError(
      "A code was sent less than a minute ago. Check your email, or wait a moment.",
    );
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await users.updateOne(
    { _id: user._id },
    {
      $set: {
        otp: {
          codeHash: hash(email, code),
          expiresAt: new Date(now.getTime() + OTP_SECONDS * 1000),
          attempts: 0,
          sentAt: now,
        },
      },
    },
  );
  if (demoEnabled() && isDemoAddress(email)) return { demoCode: code };
  if (!mailConfigured()) {
    throw new UserFacingError(
      "Email codes aren't available yet. Sign in with your password, or ask your care team.",
    );
  }
  const mail = signInCodeEmail(user.name.split(" ")[0] ?? "", code, OTP_SECONDS, email);
  await sendMail(
    email,
    `Your Medisense sign-in code: ${code}`,
    mail.text,
    mail.html,
    mail.attachments,
  );
  return {};
}

/**
 * Checks a code a signed-in patient asked for (to set or change their password). Same rules as
 * signing in: one use, one minute, five tries.
 */
export async function verifyOwnCode(user: UserDoc, rawCode: string) {
  const checked = await verifyOtp(user.email, rawCode, false);
  if (!checked._id.equals(user._id))
    throw new UserFacingError("That code isn't right or has expired. Ask for a new one.");
}

export async function verifyOtp(
  rawEmail: string,
  rawCode: string,
  signIn = true,
): Promise<UserDoc> {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.replace(/\D/g, "");
  const wrong = new UserFacingError("That code isn't right or has expired. Ask for a new one.");
  const { users } = await collections();
  const user = await users.findOne({ email, role: "client", login: { $ne: "managed" } });
  if (!user?.otp || user.disabled) throw wrong;
  if (user.otp.expiresAt < new Date() || user.otp.attempts >= MAX_TRIES) {
    await users.updateOne({ _id: user._id }, { $set: { otp: null } });
    throw wrong;
  }
  const a = Buffer.from(hash(email, code));
  const b = Buffer.from(user.otp.codeHash);
  if (code.length !== 6 || a.length !== b.length || !timingSafeEqual(a, b)) {
    await users.updateOne({ _id: user._id }, { $inc: { "otp.attempts": 1 } });
    throw wrong;
  }
  // A code works once.
  await users.updateOne(
    { _id: user._id },
    { $set: signIn ? { otp: null, lastSignInAt: new Date() } : { otp: null } },
  );
  return user;
}
