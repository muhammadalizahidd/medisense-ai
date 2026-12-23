import { uid } from "./action-kit";
import { firstName, therapistOf } from "./derive";
import { clock, dayShort, nowMin } from "./time";
import type { FlowState, MessageKey, MessageTemplate, Referral, SentMessage } from "./types";

/*
 * The six messages sent as a referral moves: an email to whoever referred, a text to the family or
 * patient. Texts can be read by anyone holding the phone, so they never carry health details.
 */

export const MESSAGE_KEYS: MessageKey[] = [
  "received",
  "info",
  "accepted",
  "booked",
  "waitlist",
  "declined",
];

export const MESSAGE_INFO: Record<MessageKey, { label: string; when: string }> = {
  received: {
    label: "Referral received",
    when: "Straight away for the website form; when admin saves an email or phone referral",
  },
  info: { label: "More information needed", when: "When a referral is saved to Needs info" },
  accepted: { label: "Accepted", when: "When a decision accepts at least one service" },
  booked: { label: "First visit booked", when: "When the therapist accepts the offer" },
  waitlist: { label: "Added to the waitlist", when: "When a decision waitlists the referral" },
  declined: { label: "Not accepted", when: "Admin checks it before it goes" },
};

/** Tags a text may use. Emails may also use the ones after it. */
export const TEXT_TAGS = [
  "Patient first name",
  "Contact first name",
  "Referrer first name",
  "Reference",
  "Visit day",
  "Visit time",
  "Therapist first name",
  "Our phone",
] as const;
export const EMAIL_TAGS = [...TEXT_TAGS, "What we need", "Reason"] as const;
export const OUR_PHONE = "07 3000 4100";

export const DEFAULT_MESSAGES: Record<MessageKey, MessageTemplate> = {
  received: {
    on: true,
    subject: "We have your referral for {Patient first name} · {Reference}",
    email:
      "Hi {Referrer first name},\n\nThank you for referring {Patient first name} to Medisense. Your reference number is {Reference}.\n\nOur team reviews every referral within 2 business days, and we'll write to you at each step. To add anything, reply to this email and keep the reference in the subject.\n\nMedisense intake team\n{Our phone}",
    text: "Hi {Contact first name}, Medisense has received the referral for {Patient first name}. Reference {Reference}. We'll call you within 2 business days. Questions: {Our phone}",
  },
  info: {
    on: true,
    subject: "A few details needed for {Patient first name} · {Reference}",
    email:
      "Hi {Referrer first name},\n\nWe've started on the referral for {Patient first name} and need a little more before we can review it:\n\n{What we need}\n\nPlease reply to this email and keep {Reference} in the subject.\n\nMedisense intake team\n{Our phone}",
    text: "Hi {Contact first name}, we need a few more details for {Patient first name}'s referral ({Reference}). Please call us on {Our phone}. Medisense",
  },
  accepted: {
    on: true,
    subject: "{Patient first name}'s referral is accepted · {Reference}",
    email:
      "Hi {Referrer first name},\n\nGood news: we've accepted the referral for {Patient first name} ({Reference}). We're matching a therapist now and will let you know when the first visit is booked.\n\nMedisense intake team\n{Our phone}",
    text: "Hi {Contact first name}, good news: {Patient first name}'s referral is accepted. We'll call you this week to book the first visit. Medisense {Our phone}",
  },
  booked: {
    on: true,
    subject: "{Patient first name}'s first visit is booked · {Reference}",
    email:
      "Hi {Referrer first name},\n\n{Patient first name}'s first visit is booked for {Visit day} at {Visit time} with {Therapist first name}. The family has the details.\n\nReference {Reference}\n\nMedisense intake team\n{Our phone}",
    text: "Hi {Contact first name}, {Patient first name}'s first visit is {Visit day} at {Visit time} with {Therapist first name} from Medisense. To change it, call {Our phone}.",
  },
  waitlist: {
    on: true,
    subject: "{Patient first name} is on our waitlist · {Reference}",
    email:
      "Hi {Referrer first name},\n\nWe'd like to help {Patient first name}, but we don't have a therapist free right now. They're on our waitlist and we'll write again as soon as that changes.\n\nIf you'd rather not wait, let us know and we'll close the referral.\n\nReference {Reference}\n\nMedisense intake team\n{Our phone}",
    text: "Hi {Contact first name}, {Patient first name} is on our waitlist. We'll contact you as soon as a place opens. Questions: Medisense {Our phone}",
  },
  declined: {
    on: true,
    subject: "About your referral for {Patient first name} · {Reference}",
    email:
      "Hi {Referrer first name},\n\nThank you for referring {Patient first name}. We aren't able to take this referral on.\n\nReason: {Reason}\n\nPlease call us if you'd like to talk it through or need help finding another provider.\n\nReference {Reference}\n\nMedisense intake team\n{Our phone}",
    text: "Hi {Contact first name}, we can't take on {Patient first name}'s referral at this time. Please call us on {Our phone} and we'll explain. Medisense",
  },
};

export const templateOf = (s: FlowState, key: MessageKey): MessageTemplate => ({
  ...DEFAULT_MESSAGES[key],
  ...s.messageSettings?.[key],
});

export type Filled = { subject: string; email: string; text: string };

/** What a message is filled in from, so one can be previewed before the referral is saved. */
export type MessageAbout = Pick<
  Referral,
  "id" | "first" | "referrer" | "offer" | "declineReason" | "services"
> & { bookingContact: Pick<Referral["bookingContact"], "name"> };

export function tagValues(s: FlowState, r: MessageAbout, items: string[] = []) {
  const visit = s.visits.find((v) => v.id === r.offer?.visitId);
  const therapist = therapistOf(s, r.offer?.therapistId);
  return {
    "Patient first name": r.first,
    "Contact first name": firstName(r.bookingContact.name) || r.first,
    "Referrer first name": firstName(r.referrer.name) || "there",
    Reference: r.id,
    "Visit day": visit ? dayShort(visit.d) : "the day we agree",
    "Visit time": visit ? clock(visit.start) : "the time we agree",
    "Therapist first name": therapist ? firstName(therapist.name) : "your therapist",
    "Our phone": OUR_PHONE,
    "What we need": items.length ? items.map((i) => `• ${i}`).join("\n") : "• The missing details",
    Reason: r.declineReason ?? r.services.find((x) => x.reason)?.reason ?? "to be added",
  } satisfies Record<(typeof EMAIL_TAGS)[number], string>;
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{([^{}]+)\}/g, (whole, name: string) => values[name.trim()] ?? whole);

export function fillMessage(
  s: FlowState,
  key: MessageKey,
  r: MessageAbout,
  items: string[] = [],
): Filled {
  const t = templateOf(s, key);
  const values = tagValues(s, r, items);
  return {
    subject: fill(t.subject, values),
    email: fill(t.email, values),
    text: fill(t.text, values),
  };
}

const HEALTH =
  /\b(diagnos\w*|autis\w*|adhd|dementia|stroke|disab\w*|therap(?:y|ies)\b|occupational|speech|physio\w*|psycholog\w*|mental|medicat\w*|behaviou?r\w*|ndis|dva|risk|injur\w*|cancer|falls?)\b/i;

/** The word in a text that gives away a health detail, or null when it is safe to send. */
export function healthWordIn(text: string) {
  return HEALTH.exec(text.replace(/\{[^{}]*\}/g, ""))?.[0] ?? null;
}

/** Why a template can't be saved, or null. */
export function templateProblem(t: Pick<MessageTemplate, "subject" | "email" | "text">) {
  if (!t.subject.trim() || !t.email.trim() || !t.text.trim())
    return "The subject, email and text each need some words.";
  const unknown = (body: string, allowed: readonly string[]) =>
    [...body.matchAll(/\{([^{}]+)\}/g)]
      .map((m) => (m[1] ?? "").trim())
      .find((n) => !allowed.includes(n));
  const inText = unknown(t.text, TEXT_TAGS);
  if (inText) return `A text can't use {${inText}}.`;
  const inEmail = unknown(`${t.subject} ${t.email}`, EMAIL_TAGS);
  if (inEmail) return `{${inEmail}} isn't a tag we can fill in.`;
  const word = healthWordIn(t.text);
  return word ? `Texts can't include health details. Take out “${word}”.` : null;
}

/** Records a message as a referral moves. The server sends the email afterwards. */
export function queueMessage(
  s: FlowState,
  key: MessageKey,
  r: Referral,
  options: { items?: string[]; text?: string; email?: string } = {},
) {
  if (!templateOf(s, key).on) {
    r.activity.push({
      text: `${MESSAGE_INFO[key].label} message is turned off: nothing sent`,
      d: 0,
      min: nowMin(),
    });
    return null;
  }
  const filled = fillMessage(s, key, r, options.items);
  const text = options.text?.trim() || filled.text;
  const to = r.referrer.email?.trim() ?? "";
  // The website referral's own email carries its tracking link, so it isn't sent twice.
  const tracked = !!r.liveId && (key === "info" || key === "accepted");
  const message: SentMessage = {
    id: `MSG-${crypto.randomUUID()}`,
    key,
    referralId: r.id,
    patient: `${r.first} ${r.last}`,
    d: 0,
    min: nowMin(),
    state: key === "declined" ? "to-check" : "going",
    email: {
      name: r.referrer.name,
      to,
      subject: filled.subject,
      // The reference isn't known while the reply is being written, so it is filled in here.
      body: fill(options.email?.trim() || filled.email, { Reference: r.id }),
      status: !r.entered ? "example" : tracked ? "tracked" : to ? "waiting" : "no-address",
    },
    text: {
      name: r.bookingContact.name,
      to: r.bookingContact.phone,
      // An edited text is held to the same rule as a template.
      body: healthWordIn(text) ? filled.text : text,
      status: r.bookingContact.phone ? "no-service" : "no-number",
    },
  };
  s.sentMessages = [message, ...(s.sentMessages ?? [])].slice(0, 400);
  r.activity.push({
    text:
      key === "declined"
        ? "Not accepted message is ready to check"
        : `${MESSAGE_INFO[key].label} message · ${r.referrer.name || "referrer"}${message.email.status === "no-address" ? " has no email" : ""}`,
    d: 0,
    min: nowMin(),
  });
  return message;
}

export const messagesToCheck = (s: FlowState) =>
  (s.sentMessages ?? []).filter((m) => m.state === "to-check");

/** One id for an email read from the inbox or added by hand. */
export const newEmailId = () => uid("EM");
