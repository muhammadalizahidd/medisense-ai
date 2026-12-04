import "server-only";
import { z } from "zod";
import {
  customQuerySchema,
  TOOL_VERSION,
  type ToolResult,
  type ToolStatus,
} from "@/lib/ask/contracts";
import { bookingTasks } from "@/lib/live/booking";
import {
  defaultSystemFilters,
  systemReportById,
  systemReports,
  type SystemReportId,
} from "@/lib/live/system-reports";
import {
  matchReport,
  reportPageUrl,
  reportPdfUrl,
  resolvePeriod,
} from "@/lib/knowledge/report-catalog";
import "../agent-tools";
import { decide } from "../agent";
import { liveTools } from "../assistant-live";
import { bookingAgentAction, bookingAgentView } from "../booking-agent";
import { UserFacingError } from "../http";
import type { UserDoc } from "../models";
import { can } from "../permissions";
import { systemReportTable } from "../system-reports";
import { customResultDto, customResultRows, runCustomReport } from "./custom-report";
import { getAuditRun } from "./audit-job";
import { buildEvidence, createReviewDraft } from "./patient-review";
import { searchGuidance } from "./policies";
import { getAutomationRun } from "./referral-automation";
import { ObjectId } from "mongodb";
import { runTraced } from "./trace";

/**
 * The typed Ask Medisense tools (spec §2), shared by the MCP endpoint and the chat. Every tool has
 * a versioned zod input, returns the common envelope, runs as the signed-in person (identity and
 * access never come from input) and is traced. Tools that change records only prepare a proposal;
 * a separate confirm call carries it out.
 */

type Body<T> = Omit<ToolResult<T>, "tool" | "version" | "correlationId">;

export type AskTool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodType;
  /** True for tools that only read. Writes are proposals until confirm_action. */
  readOnly: boolean;
  run: (user: UserDoc, input: never) => Promise<Body<unknown>>;
};

const now = () => new Date().toISOString();
const ok = <T>(
  data: T,
  filters: string[],
  sources: Body<T>["sources"],
  message: string,
  status: ToolStatus = "ok",
): Body<T> => ({
  status,
  filters,
  sources,
  freshness: now(),
  message,
  data,
});

function tool<S extends z.ZodType>(
  t: Omit<AskTool, "input" | "run"> & {
    input: S;
    run: (user: UserDoc, input: z.infer<S>) => Promise<Body<unknown>>;
  },
): AskTool {
  return t as unknown as AskTool;
}

const reportIds = systemReports.map((r) => r.id) as [SystemReportId, ...SystemReportId[]];
const dayStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hex = z.string().regex(/^[a-f0-9]{24}$/);

const liveTopics = [
  "live_overview",
  "live_my_work",
  "live_referrals",
  "live_patients",
  "live_staff",
  "live_schedule",
  "live_funding",
  "live_finance",
  "live_operations",
  "live_assessments",
  "live_coordination",
  "live_progress",
  "live_documentation",
  "live_sessions",
  "live_plans",
] as const;

export const askTools: AskTool[] = [
  tool({
    name: "list_reports",
    title: "List reports",
    description:
      "The built-in reports this person may run, with their columns, plus the custom visits dataset and its allowed filters and groupings.",
    readOnly: true,
    input: z.object({}),
    run: async (u) => {
      const mine = systemReports.filter((r) => u.role === "admin" && can(u, r.permission));
      return ok(
        {
          builtIn: mine.map((r) => ({
            id: r.id,
            group: r.group,
            title: r.title,
            description: r.description,
            columns: r.columns,
          })),
          custom: can(u, "reports.detail.scheduling")
            ? {
                dataset: "visits",
                schema: z.toJSONSchema(customQuerySchema, { io: "input" }),
              }
            : null,
        },
        [],
        [{ label: "Report catalogue" }],
        `${mine.length} built-in reports`,
        mine.length ? "ok" : "empty",
      );
    },
  }),
  tool({
    name: "resolve_report",
    title: "Resolve a report request",
    description:
      "Turns words such as 'the visit report for last week' into a built-in report ID and Brisbane dates. Returns empty when no report matches.",
    readOnly: true,
    input: z.object({ text: z.string().trim().min(2).max(400) }),
    run: async (_u, i) => {
      const id = matchReport(i.text);
      const period =
        resolvePeriod(i.text) ??
        (() => {
          const d = defaultSystemFilters();
          return { from: d.from, to: d.to };
        })();
      return id
        ? ok(
            { reportId: id, title: systemReportById(id)?.title ?? id, ...period },
            [`Dates: ${period.from} to ${period.to}`],
            [{ label: "Report catalogue" }],
            "Matched a built-in report",
          )
        : ok(
            null,
            [],
            [],
            "No built-in report matches; a custom visits query may answer it.",
            "empty",
          );
    },
  }),
  tool({
    name: "run_report",
    title: "Run a report",
    description:
      "Runs a built-in report (reportId and filters) or a custom visits query (custom). Custom results are saved with a result ID for rows and PDF export.",
    readOnly: true,
    input: z.union([
      z.object({
        reportId: z.enum(reportIds),
        from: dayStr,
        to: dayStr,
        therapistId: hex.or(z.literal("")).default(""),
        discipline: z.string().max(40).default(""),
        region: z.string().max(40).default(""),
        status: z.enum(["", "completed", "cancelled", "dna", "booked"]).default(""),
      }),
      z.object({ custom: customQuerySchema }),
    ]),
    run: async (u, i) => {
      if ("custom" in i) {
        const r = await runCustomReport(u, i.custom);
        return ok(
          r,
          r.filters,
          [
            { label: "Appointment records" },
            { label: "Result", href: `/care/reports/results/${r.id}` },
          ],
          `${r.detailCount} visits`,
          r.detailCount === 0 ? "empty" : r.coverage.complete ? "ok" : "partial",
        );
      }
      const report = systemReportById(i.reportId);
      if (!report || u.role !== "admin" || !can(u, report.permission))
        throw new UserFacingError("You don't have access to this report.", 400);
      const f = {
        from: i.from,
        to: i.to,
        therapist: i.therapistId,
        discipline: i.discipline,
        region: i.region,
        status: i.status,
      };
      const t = await systemReportTable(u, i.reportId, f);
      return ok(
        {
          title: t.title,
          period: t.period,
          columns: t.columns.map((c) => c.label),
          rows: t.rows.slice(0, 200),
          rowCount: t.rows.length,
          totals: t.totals,
          viewHref: reportPageUrl(i.reportId, f),
          pdfHref: reportPdfUrl(i.reportId, f),
        },
        [t.period, t.filters],
        [{ label: t.title, href: reportPageUrl(i.reportId, f) }],
        `${t.rows.length} rows`,
        t.rows.length ? "ok" : "empty",
      );
    },
  }),
  tool({
    name: "get_report_rows",
    title: "Get report rows",
    description: "One page of visit rows from a saved custom result.",
    readOnly: true,
    input: z.object({ resultId: hex, page: z.number().int().min(1).default(1) }),
    run: async (u, i) => {
      const r = await customResultRows(u, i.resultId, i.page);
      return ok(
        r,
        [`Result ${i.resultId}`, `Page ${r.page}`],
        [{ label: "Result", href: `/care/reports/results/${i.resultId}` }],
        `${r.rows.length} of ${r.total} rows`,
        r.total ? (r.truncated ? "partial" : "ok") : "empty",
      );
    },
  }),
  tool({
    name: "export_report",
    title: "Export a report",
    description: "The PDF link for a saved custom result, made from that same result.",
    readOnly: true,
    input: z.object({ resultId: hex }),
    run: async (u, i) => {
      const r = await customResultDto(u, i.resultId);
      return ok(
        {
          pdfHref: `/api/care/reports/results/${r.id}/pdf`,
          title: r.title,
          generatedAt: r.generatedAt,
        },
        r.filters,
        [{ label: "Result", href: `/care/reports/results/${r.id}` }],
        "PDF ready",
      );
    },
  }),
  tool({
    name: "query_operations",
    title: "Query live operations",
    description:
      "Live operational records the person may see, by topic: overview, my work, referrals, patients, staff, schedule, funding, finance, operations, assessments, coordination, progress, documentation, sessions, plans.",
    readOnly: true,
    input: z.object({
      topic: z.enum(liveTopics),
      query: z.string().max(120).default(""),
      focus: z.string().max(40).default(""),
      when: z.string().max(20).default(""),
    }),
    run: async (u, i) => {
      const t = liveTools(u).find((x) => x.name === i.topic);
      if (!t) throw new UserFacingError("That topic isn't available to you.", 400);
      const input = Object.fromEntries(Object.entries(i).filter(([k, v]) => k !== "topic" && v));
      const r = await t.run(input);
      return ok(
        r,
        Object.entries(input).map(([k, v]) => `${k}: ${String(v)}`),
        [{ label: i.topic.replace("live_", "").replace("_", " ") }],
        `${r.items.length} items`,
        r.items.length ? "ok" : "empty",
      );
    },
  }),
  tool({
    name: "search_guidance",
    title: "Search approved guidance",
    description:
      "Searches approved, in-effect policies for this person's audience and answers only from them, with citations (document, version, section). Says so when no approved source covers it.",
    readOnly: true,
    input: z.object({ query: z.string().trim().min(2).max(300) }),
    run: async (u, i) => {
      const g = await searchGuidance(u, i.query);
      return ok(
        g,
        ["Approved and in effect", `Audience of ${u.role}`],
        g.citations.map((c) => ({
          label: `${c.title} v${c.version}, ${c.section}`,
          href: `/care/policies?version=${c.versionId}`,
        })),
        g.found ? `${g.citations.length} sections` : "No approved source",
        g.found ? "ok" : "empty",
      );
    },
  }),
  tool({
    name: "find_patient",
    title: "Find a patient",
    description: "Patients this person may book for, matched by name or MRN.",
    readOnly: true,
    input: z.object({ query: z.string().trim().min(2).max(80) }),
    run: async (u, i) => {
      const view = await bookingAgentView(u);
      const q = i.query.toLowerCase();
      const found = view.patients
        .filter((p) => p.name.toLowerCase().includes(q) || p.mrn.toLowerCase().includes(q))
        .slice(0, 10);
      return ok(
        found,
        [`Name or MRN: ${i.query}`],
        [{ label: "Patients" }],
        `${found.length} found`,
        found.length ? "ok" : "empty",
      );
    },
  }),
  tool({
    name: "find_availability",
    title: "Find free times",
    description:
      "Real free times for a booking task: the clinicians who can take it and their open slots (hours, leave and travel buffer checked).",
    readOnly: true,
    input: z.object({
      task: z.enum(bookingTasks),
      clientId: hex,
      needId: z.string().max(40).optional(),
      appointmentId: hex.optional(),
    }),
    run: async (u, i) => {
      const o = await bookingAgentAction(u, { type: "options", ...i });
      return ok(o, [`Task: ${i.task}`], [{ label: "Schedule" }], "Free times found");
    },
  }),
  tool({
    name: "prepare_booking",
    title: "Prepare a booking",
    description:
      "Prepares a booking or assignment as a proposal with its checks and an idempotency key. Nothing is booked until confirm_action.",
    readOnly: false,
    input: z.object({
      task: z.enum(["book", "assign"]),
      clientId: hex,
      needId: z.string().max(40).optional(),
      therapistId: hex,
      start: z.iso.datetime(),
      telehealth: z.boolean().default(false),
    }),
    run: async (u, i) => {
      const r = await bookingAgentAction(u, { type: "propose", ...i });
      return ok(
        r,
        [`Task: ${i.task}`, `Start: ${i.start}`],
        [{ label: "Booking agent" }],
        r && "summary" in r ? String(r.summary) : "Proposal ready",
      );
    },
  }),
  tool({
    name: "prepare_reschedule",
    title: "Prepare a reschedule",
    description:
      "Prepares moving an upcoming visit to a free time. The original booking is kept and linked; nothing changes until confirm_action.",
    readOnly: false,
    input: z.object({
      clientId: hex,
      appointmentId: hex,
      start: z.iso.datetime(),
      telehealth: z.boolean().default(false),
      reason: z.string().max(300).optional(),
    }),
    run: async (u, i) => {
      const r = await bookingAgentAction(u, { type: "propose", task: "reschedule", ...i });
      return ok(
        r,
        [`Visit ${i.appointmentId}`, `New start: ${i.start}`],
        [{ label: "Booking agent" }],
        r && "summary" in r ? String(r.summary) : "Proposal ready",
      );
    },
  }),
  tool({
    name: "confirm_action",
    title: "Confirm or decline a proposal",
    description:
      "Confirms or declines a prepared proposal by its run ID. Free times are checked again; a repeat of a completed action is reported as a duplicate, never redone.",
    readOnly: false,
    input: z.object({
      runId: hex,
      confirm: z.boolean(),
      reason: z.string().max(300).default(""),
    }),
    run: async (u, i) => {
      const r = await decide(u, i.runId, i.confirm, i.reason);
      const status: ToolStatus = r.status === "Failed" ? "invalid" : "ok";
      return ok(
        r,
        [`Run ${i.runId}`],
        [{ label: "Agent run history" }],
        `${r.status}: ${r.result}`,
        status,
      );
    },
  }),
  tool({
    name: "get_audit_run",
    title: "Get an operations audit run",
    description:
      "The latest daily operations audit (or one by ID): findings marked New or Recurring, what was Resolved since the run before, and which checks ran.",
    readOnly: true,
    input: z.object({ runId: hex.optional() }),
    run: async (u, i) => {
      const r = await getAuditRun(u, i.runId);
      return ok(
        { ...r, findings: r.findings.slice(0, 100), resolved: r.resolved.slice(0, 50) },
        [`Run ${r.id}`],
        [{ label: "Operations audit", href: `/care/audits?run=${r.id}` }],
        `${r.counts.total} findings, ${r.counts.new} new, ${r.counts.resolved} resolved`,
        r.status === "complete" ? (r.counts.total ? "ok" : "empty") : "partial",
      );
    },
  }),
  tool({
    name: "get_referral_run",
    title: "Get a referral automation run",
    description:
      "The latest referral automation run (or one by ID): which services were sent to a therapist by rule, which failed, and the exceptions left for a person.",
    readOnly: true,
    input: z.object({ runId: hex.optional() }),
    run: async (u, i) => {
      const r = await getAutomationRun(u, i.runId);
      return ok(
        r,
        [`Run ${r.id}`],
        [{ label: "Referral automation", href: "/care/referrals/automation" }],
        `${r.counts.assigned} sent, ${r.counts.failed} failed, ${r.counts.exceptions} exceptions`,
      );
    },
  }),
  tool({
    name: "get_patient_review_evidence",
    title: "Get patient review evidence",
    description:
      "The evidence packet for an Occupational Therapy progress review: signed assessments, goals with progress, signed session notes and attendance, each with an evidence ID, plus what's missing.",
    readOnly: true,
    input: z.object({ clientId: hex, needId: z.string().max(60) }),
    run: async (u, i) => {
      const e = await buildEvidence(u, new ObjectId(i.clientId), i.needId);
      return ok(
        e,
        [`${e.period.from} to ${e.period.to}`, e.service.support],
        [{ label: "Clinical record" }],
        `${e.items.length} evidence items${e.gaps.length ? `, ${e.gaps.length} gaps` : ""}`,
        e.gaps.length ? "partial" : "ok",
      );
    },
  }),
  tool({
    name: "create_patient_review_draft",
    title: "Create a patient review draft",
    description:
      "Writes a draft progress review from the evidence packet, citing evidence IDs. Treating therapist only. It stays a draft until the therapist edits and signs it on the review page.",
    readOnly: false,
    input: z.object({ clientId: hex, needId: z.string().max(60) }),
    run: async (u, i) => {
      const v = await createReviewDraft(u, new ObjectId(i.clientId), i.needId, true);
      return ok(
        v,
        [v.evidence.service.support],
        [{ label: "Progress review", href: `/therapist/patients/${i.clientId}/review` }],
        `Draft v${v.version} written; it needs the therapist's review and signature`,
      );
    },
  }),
];

/** Tools added by other modules (audits, referral automation, patient review). */
export function registerAskTool(t: AskTool) {
  if (!askTools.some((x) => x.name === t.name)) askTools.push(t);
}
export { tool as defineAskTool, ok as toolOk };

/** Validates input and runs a tool as this person, with its trace. */
export async function callAskTool(user: UserDoc, name: string, raw: unknown, route = "mcp") {
  const t = askTools.find((x) => x.name === name);
  if (!t) {
    return runTraced(user, name, route, async () => {
      throw new UserFacingError(`There is no tool called ${name}.`);
    });
  }
  return runTraced(user, name, route, async () => {
    const parsed = t.input.safeParse(raw ?? {});
    if (!parsed.success)
      throw new UserFacingError(
        `That input isn't valid: ${parsed.error.issues
          .slice(0, 3)
          .map((x) =>
            x.path.length
              ? `${x.path.join(".")}: ${x.message.toLowerCase()}`
              : "it doesn't match any allowed shape for this tool",
          )
          .join("; ")}.`,
      );
    return t.run(user, parsed.data as never);
  });
}

export const toolVersion = TOOL_VERSION;
