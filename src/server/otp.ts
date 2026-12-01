import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { collections } from "./db";
import { demoEnabled } from "./demo-accounts";
import { UserFacingError } from "./http";
import { mailConfigured, sendMail } from "./mailer";
import type { UserDoc } from "./models";

/*
 * Email one-time codes for patients (the Patient App & Web Portal specification, section 2: an
 * account signs in with a verified email and a code; the MRN is never a password).
 * Only a hash of the code is stored. A code lasts ten minutes and allows five tries; a new code can
 * be sent once a minute. The answer never says whether an email has an account.
 */

export const OTP_MINUTES = 10;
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
  const user = await users.findOne({ email, role: "client" });
  // The same answer for anyone: no way to learn who has an account.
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
          expiresAt: new Date(now.getTime() + OTP_MINUTES * 60_000),
          attempts: 0,
          sentAt: now,
        },
      },
    },
  );
  if (demoEnabled() && isDemoAddress(email)) return { demoCode: code };
  if (!mailConfigured()) {
    throw new UserFacingError(
      "Email sign-in isn't available yet. Use your MRN, or ask your care team.",
    );
  }
  await sendMail(
    email,
    `Your Medisense sign-in code: ${code}`,
    plainText(user, code),
    htmlBody(user, code),
  );
  return {};
}

export async function verifyOtp(rawEmail: string, rawCode: string): Promise<UserDoc> {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.replace(/\D/g, "");
  const wrong = new UserFacingError("That code isn't right or has expired. Ask for a new one.");
  const { users } = await collections();
  const user = await users.findOne({ email, role: "client" });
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
  await users.updateOne({ _id: user._id }, { $set: { otp: null, lastSignInAt: new Date() } });
  return user;
}

function plainText(user: UserDoc, code: string) {
  return [
    `Hi ${user.name.split(" ")[0]},`,
    "",
    `Your Medisense sign-in code is ${code}.`,
    `It works once and expires in ${OTP_MINUTES} minutes.`,
    "",
    "If you didn't ask for this code, you can ignore this email. Medisense will never ask for this code by phone.",
  ].join("\n");
}

function htmlBody(user: UserDoc, code: string) {
  const first = user.name.split(" ")[0] ?? "";
  // Email clients need inline styles; colours match the portal's green.
  return `<!doctype html><html><body style="margin:0;background:#f3f6f4;font-family:Segoe UI,Arial,sans-serif;color:#10241c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;border:1px solid #dfe7e2">
<tr><td style="padding:28px 32px 8px"><p style="margin:0;font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#08844a;font-weight:700">Medisense</p>
<h1 style="margin:12px 0 0;font-size:24px">Your sign-in code</h1>
<p style="margin:12px 0 0;font-size:15px;line-height:1.5">Hi ${escapeHtml(first)}, use this code to sign in to your patient portal.</p></td></tr>
<tr><td style="padding:20px 32px"><div style="font-size:34px;letter-spacing:.3em;font-weight:700;text-align:center;background:#e1f5e9;color:#08844a;border-radius:12px;padding:16px 0">${code}</div></td></tr>
<tr><td style="padding:0 32px 28px;font-size:13px;line-height:1.5;color:#55635c">It works once and expires in ${OTP_MINUTES} minutes. If you didn't ask for it, ignore this email. Medisense will never ask for this code by phone.</td></tr>
</table></td></tr></table></body></html>`;
}

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
