import type { Program } from "./program";

/** The therapist's telehealth screens: what the list, the call and the clips share. */

export const checkKeys = ["identity", "location", "room", "consent", "emergency"] as const;
export type CheckKey = (typeof checkKeys)[number];

export const checkLabel: Record<CheckKey, string> = {
  identity: "Name and date of birth",
  location: "Where they are now",
  room: "Who is in the room",
  consent: "Telehealth consent",
  emergency: "Emergency plan",
};

/** A clip is short on purpose: long enough to show the task, never a recording of the call. */
export const CLIP_MIN_SEC = 10;
export const CLIP_MAX_SEC = 60;
/** Stored as the goal of a clip that shows something no goal covers. */
export const OTHER_GOAL = "other";
/** How long the rejoin link stays open after a drop, before the therapist phones. */
export const REJOIN_MINUTES = 15;

const DAY = 86_400_000;

export type CallGoal = {
  id: string;
  code: string;
  title: string;
  /** Buttons 0..max for a counted goal; null when results are chosen from `options`. */
  max: number | null;
  unit: string;
  options: string[];
  baseline: string;
  last: string;
  target: string;
  /** Today's result, once tapped. */
  value: string;
};

export type ClipDto = {
  id: string;
  visitId: string;
  title: string;
  goalCode: string;
  goalShort: string;
  goalTitle: string;
  baseline: string;
  result: string;
  target: string;
  durationSec: number;
  recordedAt: string;
  byName: string;
  markers: { at: number; label: string }[];
  comment: string;
  views: { byName: string; role: string; at: string }[];
  inNote: boolean;
};

export type ConsentState = "given" | "refused" | "not-asked";
export type NoteState = "none" | "draft" | "signed";

export type TeleRow = {
  visitId: string;
  clientId: string;
  patient: string;
  age: number | null;
  suburb: string;
  companion: string;
  program: Program;
  discipline: string;
  start: string;
  end: string;
  visitLabel: string;
  visitSub: string;
  status: "booked" | "completed" | "other";
  callState: "Not started" | "Waiting" | "In call" | "Ended";
  linkSentAt: string | null;
  waitingSince: string | null;
  device: string;
  admittedAt: string | null;
  endedAt: string | null;
  drops: number;
  rejoinedSec: number | null;
  outsideHours: boolean;
  checks: { key: CheckKey; at: string | null; value: string }[];
  consent: ConsentState;
  consentBy: string;
  consentAt: string | null;
  consentHow: string;
  /** Empty when consent has been withdrawn: the clips are hidden, not listed. */
  clips: ClipDto[];
  note: NoteState;
  timeline: { at: string; text: string }[];
  dictations: number;
  dictationSec: number;
  followUps: { title: string; done: boolean }[];
};

export type TeleHubDto = { rows: TeleRow[]; therapist: string };

export type Bucket = "now" | "upcoming" | "past";

export function bucketOf(r: TeleRow, now: number): Bucket {
  if (r.callState === "Waiting" || r.callState === "In call") return "now";
  return r.status === "booked" && Date.parse(r.end) > now ? "upcoming" : "past";
}

/** A held visit whose note still needs writing or signing. */
export const needsNote = (r: TeleRow) => r.status === "completed" && r.note !== "signed";

export const daysLate = (r: TeleRow, now: number) =>
  Math.max(0, Math.floor((now - Date.parse(r.end)) / DAY));

export const checksDone = (r: TeleRow) => r.checks.filter((c) => c.at).length;

export const minutesOf = (r: TeleRow) =>
  r.admittedAt && r.endedAt
    ? Math.max(1, Math.round((Date.parse(r.endedAt) - Date.parse(r.admittedAt)) / 60_000))
    : null;

export type TeleTab = "all" | "upcoming" | "past" | "notes" | "recordings";
export const teleTabs: TeleTab[] = ["all", "upcoming", "past", "notes", "recordings"];

/** A recordings entry is a past session that has both consent and at least one clip. */
export const hasRecording = (r: TeleRow) => r.consent === "given" && r.clips.length > 0;

export function inTab(r: TeleRow, tab: TeleTab, now: number) {
  switch (tab) {
    case "all":
      return true;
    case "upcoming":
      return bucketOf(r, now) !== "past";
    case "past":
      return bucketOf(r, now) === "past";
    case "notes":
      return needsNote(r);
    case "recordings":
      return hasRecording(r);
  }
}

export function glance(rows: TeleRow[], now: number) {
  const held = rows.filter((r) => minutesOf(r) !== null && now - Date.parse(r.start) <= 30 * DAY);
  const total = held.reduce((n, r) => n + (minutesOf(r) ?? 0), 0);
  return {
    calls: held.length,
    totalMin: total,
    avgMin: held.length ? Math.round(total / held.length) : 0,
    good: held.filter((r) => r.drops === 0).length,
    drops: held.reduce((n, r) => n + r.drops, 0),
    movedToPhone: held.filter((r) => r.timeline.some((t) => /phone call/i.test(t.text))).length,
  };
}

/** One consent answer per patient: the latest one asked on any of their calls. */
export function consentByPatient(rows: TeleRow[]) {
  const map = new Map<string, TeleRow>();
  for (const r of [...rows].sort((a, b) => a.start.localeCompare(b.start))) {
    const held = map.get(r.clientId);
    if (!held || r.consent !== "not-asked") map.set(r.clientId, r);
  }
  return [...map.values()];
}

export const clipLength = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

export function hoursText(min: number) {
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60}`;
}

/** "3 of 6" counts steps; a bare small number counts too; anything else is a level. */
export function goalScale(baseline: string, target: string) {
  const of = /^(\d+)\s*of\s*(\d+)$/i.exec(target.trim());
  if (of) return { max: Number(of[2]), unit: "steps", options: [] as string[] };
  const n = Number(target.trim());
  if (Number.isInteger(n) && n > 0 && n <= 12)
    return { max: n, unit: "times", options: [] as string[] };
  const options = [...new Set([baseline, "With help", "Supervision", target].filter(Boolean))];
  return { max: null, unit: "", options };
}
