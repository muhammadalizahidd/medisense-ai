import type { FlowState } from "@/lib/admin-flow/types";
import type { VisitMix } from "@/lib/live/visit-mix";
import type { ReferralStatus } from "@/data/referrals";
import type { ReportStatus } from "@/data/reports-library";
import type { Task } from "@/data/tasks";
import type { AuditEntry } from "@/data/types";
import type { Role } from "@/lib/navigation";
import type { CaseNoteMode, FormState } from "@/state/demo-store";
import type { CustomQuery } from "@/lib/ask/contracts";
import type { GuidanceCitation } from "@/lib/ask/policies";

/**
 * What has changed during the demo, sent with each question so answers reflect it. The static
 * demo data is read directly by the tools; this carries only the presenter's actions.
 */
export type LiveState = {
  role: Role;
  tasks: Task[];
  referralStatus: Record<string, ReferralStatus>;
  noteModes: Record<string, CaseNoteMode | undefined>;
  forms: Record<string, FormState>;
  suggestions: Record<string, "accepted" | "dismissed">;
  reminders: string[];
  reports: Record<string, ReportStatus>;
  reportApproved: boolean;
  automations: Record<string, boolean>;
  audit: AuditEntry[];
  /** The admin workflow, added by the server for staff who may see it. */
  flow?: FlowState;
};

export type AnswerItem = { label: string; detail: string; href?: string };

/** A built-in report run from chat: the summary card, with links to the page and the PDF. */
export type ReportCard = {
  reportId: string;
  title: string;
  period: string;
  /** Each filter applied, in words, so the person sees what was understood. */
  filters: string[];
  totals: { label: string; value: string }[];
  rows: number;
  generatedAt: string;
  viewHref: string;
  pdfHref: string;
  /** For visit reports: settings, therapies and visit types in the result. */
  mix?: VisitMix;
};

/** What a report answer was cut by; sent back with the next question so a follow-up can narrow it. */
export type ReportContext = {
  /** "custom" when the last result was a custom visits query; its query is kept for follow-ups. */
  kind?: "builtin" | "custom";
  custom?: CustomQuery;
  resultId?: string;
  reportId: string;
  filters: {
    from: string;
    to: string;
    region: string;
    discipline: string;
    therapist: string;
    status: string;
  };
  therapistName: string;
};

export type Answer = {
  title: string;
  intro: string;
  items: AnswerItem[];
  draft?: string;
  sources: string[];
  report?: ReportCard;
  /** Policy sections a guidance answer used: document, version and section. */
  citations?: GuidanceCitation[];
  /** A guidance question no approved policy answers. */
  noSource?: boolean;
  /** A booking request handed to the Booking Agent with what was understood. */
  handoff?: { href: string; summary: string };
};
