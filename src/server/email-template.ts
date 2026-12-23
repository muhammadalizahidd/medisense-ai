import "server-only";
import { EMAIL_LOGO_PNG_BASE64 } from "./email-logo";

/*
 * Medisense transactional email. Deliberately quiet: a neutral page, one white card with a hairline
 * border, the logo as the only colour, one typeface, and the content doing the work. Email clients
 * need tables and inline styles; the logo travels inline (cid) so it shows without remote images.
 */

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
const MONO = "'SF Mono',SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";

const C = {
  page: "#f4f5f7",
  card: "#ffffff",
  ink: "#16151f",
  body: "#434a57",
  muted: "#8a909c",
  hairline: "#e6e8ec",
  well: "#f8f9fb",
  link: "#c2124f",
};

export const LOGO_CID = "medisense-logo@medisense";

export const logoAttachment = () => ({
  filename: "medisense-logo.png",
  content: Buffer.from(EMAIL_LOGO_PNG_BASE64, "base64"),
  cid: LOGO_CID,
  contentType: "image/png",
});

export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );

const appUrl = () =>
  (process.env.APP_URL?.trim() || "https://medisense-mu.vercel.app").replace(/\/$/, "");

/** The shared frame: logo, the card, and a quiet footer. */
function layout({
  preheader,
  body,
  recipient,
}: {
  preheader: string;
  body: string;
  recipient: string;
}) {
  const site = appUrl();
  const host = site.replace(/^https?:\/\//, "");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>Medisense</title></head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;color:${C.page}">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page}">
<tr><td align="center" style="padding:48px 20px 56px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px">
    <tr><td style="padding:0 4px 24px">
      <img src="cid:${LOGO_CID}" width="96" alt="Medisense" style="display:block;border:0;outline:none;width:96px;height:auto">
    </td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.hairline};border-radius:12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="padding:44px 44px 40px;font-family:${FONT};color:${C.body}">${body}</td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:28px 4px 0;font-family:${FONT};font-size:12px;line-height:1.7;color:${C.muted}">
      Medisense Therapy Care &nbsp;&middot;&nbsp; Brisbane, Queensland<br>
      This email was sent to ${escapeHtml(recipient)}. &nbsp;<a href="${site}" style="color:${C.muted};text-decoration:underline">${escapeHtml(host)}</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

/** The one-time sign-in code email. */
export function signInCodeEmail(firstName: string, code: string, seconds: number, recipient = "") {
  const life =
    seconds >= 120
      ? `${Math.round(seconds / 60)} minutes`
      : seconds >= 60
        ? "1 minute"
        : `${seconds} seconds`;
  const name = escapeHtml(firstName || "there");
  const p = (text: string, extra = "") =>
    `<p style="margin:0;font-size:15px;line-height:1.65;color:${C.body};${extra}">${text}</p>`;
  const body = `
    <p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:${C.muted}">Patient portal</p>
    <h1 style="margin:0 0 18px;font-size:24px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:${C.ink}">Your sign-in code</h1>
    ${p(`Hi ${name}, use this code to finish signing in to your Medisense patient portal.`)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 12px">
      <tr><td style="background:${C.well};border:1px solid ${C.hairline};border-radius:10px;padding:22px 24px">
        <span style="font-family:${MONO};font-size:32px;line-height:1;font-weight:600;letter-spacing:10px;color:${C.ink}">${code}</span>
      </td></tr>
    </table>
    ${p(`The code works once and expires in ${life}. If it runs out, ask for a new one on the sign-in screen.`, `font-size:13px;color:${C.muted}`)}
    <div style="height:1px;background:${C.hairline};margin:32px 0 24px;line-height:1px;font-size:0">&nbsp;</div>
    ${p(`<strong style="color:${C.ink};font-weight:600">Didn&rsquo;t ask for this?</strong> You can ignore this email. No one can sign in without the code, and Medisense will never ask you to share it.`, "font-size:13px")}
    ${p(`Trouble signing in? <a href="${appUrl()}/login" style="color:${C.link};text-decoration:none;font-weight:600">Open Medisense</a> or contact your care team.`, "font-size:13px;margin-top:12px")}`;
  const html = layout({
    preheader: `Your Medisense sign-in code is ${code}. It expires in ${life}.`,
    body,
    recipient,
  });
  const text = [
    `Hi ${firstName || "there"},`,
    "",
    `Your Medisense sign-in code is ${code}.`,
    `It works once and expires in ${life}.`,
    "",
    "Didn't ask for this? You can ignore this email. No one can sign in without the code,",
    "and Medisense will never ask you to share it.",
    "",
    `Medisense Therapy Care · ${appUrl()}`,
  ].join("\n");
  return { html, text, attachments: [logoAttachment()] };
}

/**
 * A referral was accepted. The participant (or their booking contact) hears what was accepted and
 * what happens next; someone who referred them from their own portal hears only that it was
 * accepted, nothing about the participant's care.
 */
export function referralAcceptedEmail({
  firstName,
  reference,
  services,
  referredName,
  recipient,
}: {
  firstName: string;
  reference: string;
  services: string[];
  /** Set when writing to the person who made the referral for someone else. */
  referredName?: string;
  recipient: string;
}) {
  const name = escapeHtml(firstName || "there");
  const p = (text: string, extra = "") =>
    `<p style="margin:0;font-size:15px;line-height:1.65;color:${C.body};${extra}">${text}</p>`;
  const forOther = Boolean(referredName);
  const heading = forOther ? "Your referral was accepted" : "Your referral is accepted";
  const lead = forOther
    ? `Hi ${name}, the referral you made for ${escapeHtml(referredName ?? "")} has been accepted. Medisense will contact them directly to arrange their care.`
    : `Hi ${name}, good news: Medisense has accepted your referral. We&rsquo;re matching you with a therapist and will be in touch to book your first visit.`;
  const list =
    !forOther && services.length
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px">
      <tr><td style="background:${C.well};border:1px solid ${C.hairline};border-radius:10px;padding:18px 22px">
        <p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${C.muted}">Accepted</p>
        ${services.map((x) => `<p style="margin:0;font-size:15px;line-height:1.7;font-weight:600;color:${C.ink}">${escapeHtml(x)}</p>`).join("")}
      </td></tr>
    </table>`
      : "";
  const body = `
    <p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:${C.muted}">Referral ${escapeHtml(reference)}</p>
    <h1 style="margin:0 0 18px;font-size:24px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:${C.ink}">${heading}</h1>
    ${p(lead)}
    ${list}
    ${
      forOther
        ? p(
            "You can follow its progress under Referrals in your patient portal.",
            "font-size:13px;color:" + C.muted + ";margin-top:16px",
          )
        : p(
            `Sign in to your patient portal with this email address to see your visits, care plan and messages: <a href="${appUrl()}/login" style="color:${C.link};text-decoration:none;font-weight:600">Open Medisense</a>.`,
            "font-size:13px;margin-top:16px",
          )
    }`;
  const text = [
    `Hi ${firstName || "there"},`,
    "",
    forOther
      ? `The referral you made for ${referredName} (${reference}) has been accepted. Medisense will contact them directly.`
      : `Medisense has accepted your referral ${reference}. We're matching you with a therapist and will be in touch to book your first visit.`,
    ...(!forOther && services.length ? ["", "Accepted:", ...services.map((x) => `- ${x}`)] : []),
    "",
    `Medisense Therapy Care · ${appUrl()}`,
  ].join("\n");
  return {
    subject: forOther
      ? `Your referral for ${referredName} was accepted`
      : `Your Medisense referral is accepted (${reference})`,
    html: layout({
      preheader: forOther
        ? `Your referral for ${referredName} was accepted.`
        : "Your referral is accepted.",
      body,
      recipient,
    }),
    text,
    attachments: [logoAttachment()],
  };
}

/** A message about a referral, in the words set on the Messages page. */
export function referralMessageEmail({
  subject,
  body,
  recipient,
  messageId,
}: {
  subject: string;
  body: string;
  recipient: string;
  messageId: string;
}) {
  const parts = body
    .split(/\n{2,}/)
    .map(
      (part) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${C.body}">${escapeHtml(part).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
  const seen = `<img src="${appUrl()}/api/inbound/opened/${encodeURIComponent(messageId)}" width="1" height="1" alt="" style="display:block;border:0">`;
  return {
    subject,
    text: `${body}\n\nMedisense Therapy Care · ${appUrl()}`,
    html: layout({ preheader: escapeHtml(subject), body: parts + seen, recipient }),
    attachments: [logoAttachment()],
  };
}

/**
 * Medisense needs more details before it can go on with a referral. Sent to whoever made the
 * referral and the participant's contact, with the list of what's needed and where to answer.
 */
export function referralInfoRequestEmail({
  firstName,
  reference,
  participantName,
  items,
  message,
  recipient,
}: {
  firstName: string;
  reference: string;
  participantName: string;
  items: string[];
  message: string;
  recipient: string;
}) {
  const name = escapeHtml(firstName || "there");
  const p = (text: string, extra = "") =>
    `<p style="margin:0;font-size:15px;line-height:1.65;color:${C.body};${extra}">${text}</p>`;
  const list = items.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px">
      <tr><td style="background:${C.well};border:1px solid ${C.hairline};border-radius:10px;padding:18px 22px">
        <p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${C.muted}">What we need</p>
        ${items.map((x) => `<p style="margin:0;font-size:15px;line-height:1.7;font-weight:600;color:${C.ink}">&bull; ${escapeHtml(x)}</p>`).join("")}
      </td></tr>
    </table>`
    : "";
  const note = message.trim()
    ? p(`&ldquo;${escapeHtml(message.trim())}&rdquo;`, "margin-top:14px;font-style:italic")
    : "";
  const body = `
    <p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:${C.muted}">Referral ${escapeHtml(reference)}</p>
    <h1 style="margin:0 0 18px;font-size:24px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:${C.ink}">We need a few more details</h1>
    ${p(`Hi ${name}, thanks for the referral for ${escapeHtml(participantName)}. Before we can go on, we need the details below.`)}
    ${list}
    ${note}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px"><tr><td style="border-radius:8px;background:${C.link}">
      <a href="${appUrl()}/login" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none">Open Medisense</a>
    </td></tr></table>
    ${p("Sign in with this email address and open <strong>Referrals</strong> to send the details. You can also use the private tracking link you got when you sent the referral, or call us on weekdays.", "font-size:13px;margin-top:12px")}`;
  const text = [
    `Hi ${firstName || "there"},`,
    "",
    `Thanks for the referral for ${participantName} (${reference}). Before we can go on, we need:`,
    ...items.map((x) => `- ${x}`),
    ...(message.trim() ? ["", message.trim()] : []),
    "",
    `Sign in at ${appUrl()}/login with this email address and open Referrals to send the details, or use your private tracking link.`,
    "",
    `Medisense Therapy Care · ${appUrl()}`,
  ].join("\n");
  return {
    subject: `Medisense needs a few details for referral ${reference}`,
    html: layout({ preheader: "We need a few more details for your referral.", body, recipient }),
    text,
    attachments: [logoAttachment()],
  };
}
