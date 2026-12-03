import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

/*
 * Outgoing email through SMTP (nodemailer). Set in the environment:
 *   SMTP_HOST, SMTP_PORT (587 by default; 465 uses TLS), SMTP_USER, SMTP_PASS, MAIL_FROM
 * Without SMTP_HOST nothing is sent, and callers say so.
 */

let transport: Transporter | null = null;

const env = (name: string) => process.env[name]?.trim() || undefined;

export const mailConfigured = () => Boolean(env("SMTP_HOST"));

function transporter() {
  if (transport) return transport;
  const port = Number(env("SMTP_PORT") ?? 587);
  transport = nodemailer.createTransport({
    host: env("SMTP_HOST"),
    port,
    secure: port === 465,
    auth: env("SMTP_USER") ? { user: env("SMTP_USER"), pass: env("SMTP_PASS") ?? "" } : undefined,
  });
  return transport;
}

export type MailAttachment = {
  filename: string;
  content: Buffer;
  cid?: string;
  contentType?: string;
};

export async function sendMail(
  to: string,
  subject: string,
  text: string,
  html: string,
  attachments: MailAttachment[] = [],
) {
  if (!mailConfigured()) throw new Error("Email isn't set up on this server.");
  await transporter().sendMail({
    // Gmail sends only as the signed-in address; MAIL_FROM can add a display name to it.
    from: env("MAIL_FROM") ?? env("SMTP_USER"),
    to,
    subject,
    text,
    html,
    attachments,
  });
}
