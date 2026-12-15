import type { VisitMix } from "@/lib/live/visit-mix";
import { z } from "zod";

/**
 * Ask Medisense tool contracts (product spec §2). Every tool takes a typed, versioned input and
 * returns the same envelope, so the chat, the MCP endpoint and the oversight log read one shape.
 * Identity, role and patient access always come from the signed-in session, never from input.
 */

export const TOOL_VERSION = "2026-12-05";

export const toolStatuses = [
  "ok",
  /** A real zero: the source answered and nothing matched. */
  "empty",
  /** Some source data was missing; the result says what. */
  "partial",
  "forbidden",
  "invalid",
  /** The service didn't answer: nothing was counted. Never shown as zero. */
  "unavailable",
] as const;
export type ToolStatus = (typeof toolStatuses)[number];

export type ToolResult<T = unknown> = {
  status: ToolStatus;
  tool: string;
  version: string;
  correlationId: string;
  /** The filters the tool applied, in words. */
  filters: string[];
  /** Where the facts came from: record types, report keys, document versions. */
  sources: { label: string; href?: string }[];
  /** When the data was read. */
  freshness: string;
  message: string;
  data: T | null;
};

/* ------------------------------------------------------------------ custom reports */

export const reportSettings = [
  "Home",
  "Telehealth",
  "School",
  "Daycare",
  "Day Program",
  "Community",
] as const;
export const reportStatuses = [
  "completed",
  "booked",
  "cancelled",
  "dna",
  "incomplete",
  "rescheduled",
] as const;
export const statusLabels: Record<(typeof reportStatuses)[number], string> = {
  completed: "Completed",
  booked: "Booked",
  cancelled: "Cancelled",
  dna: "Did not attend",
  incomplete: "Incomplete",
  rescheduled: "Rescheduled (replaced)",
};
export const reportPurposes = [
  "Initial Assessment",
  "Assessment Continuation",
  "Treatment Session",
  "Review",
  "Telehealth Consultation",
  "Discharge Visit",
  "Case Conference",
  "Not recorded",
] as const;
export const groupDimensions = [
  "setting",
  "status",
  "discipline",
  "purpose",
  "therapist",
  "date",
] as const;
export type GroupDimension = (typeof groupDimensions)[number];
export const dimensionLabels: Record<GroupDimension, string> = {
  setting: "Where (home, school, telehealth)",
  status: "Did it go ahead",
  discipline: "Therapy",
  purpose: "What the visit was for",
  therapist: "Therapist",
  date: "Date",
};

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** A custom visits query: the allowlist of datasets, dimensions and filters (spec §4). */
export const customQuerySchema = z.object({
  dataset: z.literal("visits"),
  from: day,
  to: day,
  timeZone: z.literal("Australia/Brisbane").default("Australia/Brisbane"),
  settings: z.array(z.enum(reportSettings)).max(6).default([]),
  disciplines: z.array(z.string().max(40)).max(10).default([]),
  purposes: z.array(z.enum(reportPurposes)).max(8).default([]),
  statuses: z.array(z.enum(reportStatuses)).max(6).default([]),
  therapistId: z
    .string()
    .regex(/^[a-f0-9]{24}$/)
    .or(z.literal(""))
    .default(""),
  groupBy: z.array(z.enum(groupDimensions)).min(1).max(2),
});
export type CustomQuery = z.infer<typeof customQuerySchema>;

/** The metric definitions every custom visits result carries, so totals are never ambiguous. */
export const metricDefinitions = [
  "Visits: appointments whose scheduled start falls in the period (Brisbane days). A rescheduled booking counts once, as its replacement; the replaced slot is shown as Rescheduled (replaced) and is not a completed visit.",
  "Completed: attendance recorded as completed. Assessment-only and therapy sessions are told apart by Visit purpose, not by status.",
  "Booked: still to happen, or the outcome isn't recorded yet (includes tentative holds).",
  "Cancelled: cancelled or late-cancelled. Did not attend: recorded no-show. Incomplete: started but ended early.",
  "Setting: telehealth when delivered by video, otherwise the visit site, otherwise the location the referral asked for.",
  "Hours: recorded check-out minutes for completed visits, else the booked length; zero for visits that didn't happen.",
];

/** One saved result (spec: result ID, filters, coverage, totals, rows). */
export type CustomResultDto = {
  id: string;
  title: string;
  generatedAt: string;
  query: CustomQuery;
  filters: string[];
  coverage: { complete: boolean; notes: string[] };
  definitions: string[];
  columns: string[];
  rows: (string | number)[][];
  totals: { label: string; value: string }[];
  detailCount: number;
  detailTruncated: boolean;
  /** Settings, therapies and visit types in the result; missing on results saved before it. */
  mix?: VisitMix;
};

export const DETAIL_LIMIT = 2000;
export const MAX_RANGE_DAYS = 366;
