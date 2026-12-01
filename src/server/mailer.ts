import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

/*
 * Outgoing email through SMTP (nodemailer). Set in the environment:
 *   SMTP_HOST, SMTP_PORT (587 by default; 465 uses TLS), SMTP_USER, SMTP_PASS, MAIL_FROM
 * Without SMTP_HOST nothing is sent, and callers say so.
 */

let transport: Transporter | null = null;

export const mailConfigured = () => Boolean(process.env.SMTP_HOST);

function transporter() {
  if (transport) return transport;
  const port = Number(process.env.SMTP_PORT ?? 587);
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" }
      : undefined,
  });
  return transport;
}

export async function sendMail(to: string, subject: string, text: string, html: string) {
  if (!mailConfigured()) throw new Error("Email isn't set up on this server.");
  await transporter().sendMail({
    from: process.env.MAIL_FROM ?? process.env.SMTP_USER,
    to,
    subject,
    text,
    html,
  });
}
