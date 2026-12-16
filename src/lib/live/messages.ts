import type { Program } from "./program";

/** Who the other person is, which drives the small icon and the filters. */
export type ThreadKind = "patient" | "family" | "coordinator" | "team";

export type ThreadDto = {
  id: string;
  kind: ThreadKind;
  name: string;
  /** "Mum of Harper · NDIS", "Bookings". */
  link: string;
  clientId: string | null;
  /** False for a contact without an account: messages are kept on the record only. */
  onApp: boolean;
  phone: string | null;
  lastMessage: string | null;
  lastAt: string | null;
  lastMine: boolean;
  unread: number;
  needsReply: boolean;
};

export type ThreadPersonDto = {
  /** Sent back to start the chat. */
  key: string;
  name: string;
  kind: ThreadKind;
  detail: string;
  conversationId: string | null;
};

export type ThreadVisitDto = {
  id: string;
  at: string;
  /** "Home", "Telehealth", "Clinic". */
  setting: string;
  index: number | null;
  total: number | null;
  request: {
    index: number;
    by: string;
    summary: string;
    /** Set when accepting means a change of setting or time the app can make. */
    target: string | null;
  } | null;
};

export type ThreadContextDto = {
  patient: {
    id: string;
    name: string;
    age: string;
    mrn: string;
    suburb: string;
    program: Program;
    therapy: string;
  } | null;
  contactMode: string | null;
  visit: ThreadVisitDto | null;
  plan: {
    id: string;
    label: string;
    goals: { id: string; label: string; progress: string; share: number | null }[];
  } | null;
  followUps: { id: string; title: string; dueAt: string | null }[];
  people: { name: string; role: string; kind: ThreadKind }[];
};

export type SuggestionDto = { reply: string; change: "telehealth" | "home" | null };

export const quickReplies = [
  "Running late",
  "Telehealth link",
  "Confirm visit",
  "Send home program",
  "Ask for a photo",
] as const;
export type QuickReply = (typeof quickReplies)[number];

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const FILE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
