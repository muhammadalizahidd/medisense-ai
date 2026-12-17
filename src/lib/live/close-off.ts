import { z } from "zod";
import { publicHoliday } from "./holidays";
import type { Program } from "./program";
import { addDays, brisbaneDay, isoWeekday, shortDate, timeOfDay } from "./time";

export const dnaReasons = [
  "No one home",
  "Refused at the door",
  "Patient unwell",
  "Couldn’t get access",
  "Other",
] as const;

export const cancelledBy = [
  { value: "family", label: "Patient or family" },
  { value: "me", label: "Me" },
  { value: "medisense", label: "Medisense" },
] as const;

export const toldVia = ["Phone", "SMS", "App", "Email"] as const;

export const cancelledReasons = [
  "Patient unwell",
  "Hospital admission",
  "Family event",
  "Transport",
  "Other",
] as const;

export const waitOptions = [5, 10, 15, 20, 30, 45] as const;

export const contactResults = {
  call: ["No answer · left a voicemail", "No answer", "Spoke with them", "Wrong number"],
  sms: ["Sent", "Not delivered"],
} as const;

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time");

export const closeOffSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("contact"),
    kind: z.enum(["call", "sms"]),
    result: z.string().trim().min(2).max(80),
    text: z.string().trim().max(300),
  }),
  z.object({
    action: z.literal("dna"),
    reason: z.enum(dnaReasons),
    arrived: clock,
    waitedMinutes: z.number().int().min(0).max(180),
    left: clock,
    contactIds: z.array(z.string().max(40)).max(20),
    note: z.string().trim().min(10, "Write a short note").max(1500),
    rebookTask: z.boolean(),
    tellAdmin: z.boolean(),
    safety: z.boolean(),
  }),
  z.object({
    action: z.literal("cancel"),
    by: z.enum(["family", "me", "medisense"]),
    how: z.enum(toldVia),
    /** Brisbane time, "2026-12-14T10:20". */
    toldOn: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Say when we were told"),
    toldBy: z.string().trim().max(160),
    reason: z.enum(cancelledReasons),
    askAdmin: z.boolean(),
    prefers: z.string().trim().max(160),
    note: z.string().trim().min(10, "Write a short note").max(1500),
  }),
]);
export type CloseOffInput = z.infer<typeof closeOffSchema>;

export type ContactAttempt = {
  id: string;
  kind: "call" | "sms";
  at: string;
  result: string;
  text: string;
};

export type CloseOffDto = {
  id: string;
  clientId: string;
  patient: string;
  therapist: string;
  discipline: string;
  program: Program;
  purpose: string;
  setting: string;
  address: string;
  start: string;
  minutes: number;
  /** Session number this visit would have been, and how many are still to be had. */
  session: { current: number; total: number; left: number } | null;
  flags: string[];
  /** When the therapist checked in or set off, if recorded. */
  arrivedAt: string | null;
  phone: string | null;
  contacts: string[];
  attempts: ContactAttempt[];
  isAssessment: boolean;
};

const dayKey = (at: Date) => brisbaneDay(at).toISOString().slice(0, 10);

const isBusinessDay = (day: Date) =>
  isoWeekday(day) <= 5 && !publicHoliday(day.toISOString().slice(0, 10));

/** Business days after the day we were told, up to and including the visit's day. */
export function businessDaysNotice(told: Date, visit: Date) {
  const end = brisbaneDay(visit).getTime();
  let count = 0;
  for (let d = addDays(brisbaneDay(told), 1); d.getTime() <= end; d = addDays(d, 1)) {
    if (isBusinessDay(d)) count += 1;
  }
  return count;
}

/** Less than 2 business days, and only when the patient's side cancelled. */
export const isShortNotice = (by: "family" | "me" | "medisense", told: Date, visit: Date) =>
  by === "family" && businessDaysNotice(told, visit) < 2;

export function nextBusinessDay(from: Date) {
  let day = addDays(brisbaneDay(from), 1);
  while (!isBusinessDay(day)) day = addDays(day, 1);
  return day.toISOString().slice(0, 10);
}

export const isoDay = dayKey;

/** "12:15" as "12:15 pm". */
export const clockLabel = (hm: string) => {
  const [h = 0, m = 0] = hm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

export function addMinutes(hm: string, minutes: number) {
  const [h = 0, m = 0] = hm.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** The note drafted from what was recorded, by template; the therapist edits it. */
export function dnaNote(d: {
  visit: string;
  address: string;
  telehealth: boolean;
  reason: (typeof dnaReasons)[number];
  arrived: string;
  waitedMinutes: number;
  left: string;
  attempts: ContactAttempt[];
}) {
  const what = {
    "No one home": d.telehealth ? "No one joined." : "Knocked and rang, no answer.",
    "Refused at the door": "The visit was refused at the door.",
    "Patient unwell": "Patient unwell and unable to take part.",
    "Couldn’t get access": "Couldn’t get access.",
    Other: "The visit didn’t go ahead.",
  }[d.reason];
  const tried = d.attempts.map((a) =>
    a.kind === "call"
      ? `called at ${timeOfDay(a.at)} (${a.result.toLowerCase()})`
      : `sent SMS at ${timeOfDay(a.at)}`,
  );
  const contact = tried.join(" and ");
  return [
    `Arrived ${clockLabel(d.arrived)} for ${d.visit}${d.telehealth ? "" : ` at ${d.address}`}.`,
    what,
    contact && `${contact.charAt(0).toUpperCase()}${contact.slice(1)}.`,
    `Waited ${d.waitedMinutes} min, left ${clockLabel(d.left)}. No clinical contact.`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function cancelNote(d: {
  by: "family" | "me" | "medisense";
  how: (typeof toldVia)[number];
  toldOn: string;
  toldBy: string;
  reason: string;
  visit: string;
  start: string;
  prefers: string;
}) {
  const told = d.toldOn ? new Date(`${d.toldOn}:00+10:00`) : null;
  const when = told ? `${timeOfDay(told)} ${shortDate(told)}` : "";
  const verb = {
    Phone: "called",
    SMS: "sent an SMS",
    App: "messaged in the app",
    Email: "emailed",
  };
  const who =
    d.by === "family"
      ? `${d.toldBy || "The family"} ${verb[d.how]} ${when}`.trim()
      : d.by === "me"
        ? "I cancelled"
        : "Medisense cancelled";
  const what = d.by === "family" ? "to cancel the" : "the";
  return [
    `${who} ${what} ${d.visit} on ${shortDate(d.start)} ${timeOfDay(d.start)}.`,
    `Reason: ${d.reason.toLowerCase()}.`,
    d.prefers && `Prefers ${d.prefers}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
