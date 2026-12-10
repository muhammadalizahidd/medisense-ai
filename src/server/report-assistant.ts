import "server-only";
import { mixSentence } from "@/lib/live/visit-mix";
import { disciplines } from "@/lib/live/catalogue";
import {
  appointmentTypes,
  defaultSystemFilters,
  systemReportById,
  visitStatusFilters,
  type SystemReportFilters,
  type SystemReportId,
} from "@/lib/live/system-reports";
import {
  asksForReport,
  matchReport,
  reportPageUrl,
  reportPdfUrl,
  resolvePeriod,
  showDay,
} from "@/lib/knowledge/report-catalog";
import type { Answer, ReportContext } from "@/lib/knowledge/state";
import { customQuerySchema, type CustomResultDto } from "@/lib/ask/contracts";
import { asksForCustom, parseCustomQuery } from "@/lib/ask/parse-query";
import { runCustomReport } from "./ask/custom-report";
import { runTraced } from "./ask/trace";
import { collections } from "./db";
import type { UserDoc } from "./models";
import { can } from "./permissions";
import { systemReportTable } from "./system-reports";

/** People read "Fri, 4 Dec", not "2026-12-04"; hours and minutes stay out of the chat card. */
const dayFmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});
const plainLabel = (v: unknown) => {
  const t = String(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? dayFmt.format(new Date(`${t}T00:00:00Z`)) : t;
};
const skipInCard = (label: string) => /hour|minute|^day$/i.test(label);

/**
 * Built-in reports from Ask Medisense. Everything here is worked out by code, not by the model:
 * which report, the dates (in Brisbane), the clinician and the totals all come from the same
 * report service the Reports pages use, so the chat card, the page and the PDF always agree.
 */

/** Follow-ups that narrow or widen the last report ("only show Sarah", "for last week instead"). */
const FOLLOW_UP =
  /\b(only|just|now|instead|also|remove|without|all therapists|everyone|same report|that report|this report)\b|^(and|what about|how about|for|show)\b/i;

export function readReportContext(value: unknown): ReportContext | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (v.kind === "custom") {
    const custom = customQuerySchema.safeParse(v.custom);
    if (!custom.success) return null;
    return {
      kind: "custom",
      custom: custom.data,
      resultId: typeof v.resultId === "string" ? v.resultId.slice(0, 24) : "",
      reportId: "custom",
      filters: { ...defaultSystemFilters() },
      therapistName: typeof v.therapistName === "string" ? v.therapistName.slice(0, 80) : "",
    };
  }
  if (typeof v.reportId !== "string" || !systemReportById(v.reportId)) return null;
  const f = (v.filters ?? {}) as Record<string, unknown>;
  const s = (k: string) => (typeof f[k] === "string" ? (f[k] as string).slice(0, 40) : "");
  return {
    reportId: v.reportId,
    filters: {
      from: s("from"),
      to: s("to"),
      region: s("region"),
      discipline: s("discipline"),
      therapist: s("therapist"),
      status: s("status"),
    },
    therapistName: typeof v.therapistName === "string" ? v.therapistName.slice(0, 80) : "",
  };
}

async function therapistIn(q: string) {
  const { therapists } = await collections();
  const all = await therapists.find({}, { projection: { name: 1 } }).toArray();
  const lower = q.toLowerCase();
  const full = all.find((t) => lower.includes(t.name.toLowerCase()));
  if (full) return full;
  // A first name alone ("only show Sarah") counts when exactly one clinician has it.
  const firsts = all.filter((t) => {
    const first = t.name.split(" ")[0]?.toLowerCase() ?? "";
    return first.length > 2 && new RegExp(`\\b${first}\\b`).test(lower);
  });
  return firsts.length === 1 ? firsts[0] : null;
}

const statusIn = (q: string) => {
  const l = q.toLowerCase();
  if (/\bcompleted?\b/.test(l) && !/\bby (appointment )?status\b/.test(l)) return "completed";
  if (/\bcancell?ed\b/.test(l)) return "cancelled";
  if (/\bdid not attend\b|\bdna\b|\bno.?shows?\b/.test(l)) return "dna";
  if (/\bbooked\b|\bupcoming\b/.test(l)) return "booked";
  return "";
};

/**
 * A report answer for a report request, or null when the question isn't one (the general
 * assistant takes it then). `context` is the last report shown in this conversation.
 */
export async function answerReportRequest(
  user: UserDoc | null,
  question: string,
  context: ReportContext | null,
): Promise<{ answer: Answer; context: ReportContext } | null> {
  const customFollowUp =
    context?.kind === "custom" && FOLLOW_UP.test(question.trim()) && !asksForReport(question);
  if (asksForCustom(question) || customFollowUp)
    return answerCustom(user, question, customFollowUp ? context : null);
  const named = asksForReport(question) ? matchReport(question) : null;
  const followUp = !named && context && FOLLOW_UP.test(question.trim()) ? context : null;
  const reportId = (named ?? followUp?.reportId ?? null) as SystemReportId | null;
  if (!reportId) return null;
  const report = systemReportById(reportId);
  if (!report) return null;

  if (!user || user.role !== "admin" || !can(user, report.permission)) {
    return {
      answer: {
        title: `${report.title} isn't available to you`,
        intro:
          "This report is for staff with reporting access. Ask a Clinical Lead or an administrator if you need it.",
        items: [],
        sources: ["Reports"],
      },
      context: context ?? {
        reportId,
        filters: { ...defaultSystemFilters() },
        therapistName: "",
      },
    };
  }

  // A follow-up keeps everything it doesn't change; a new request starts from this month.
  const base: SystemReportFilters = followUp ? { ...followUp.filters } : defaultSystemFilters();
  let therapistName = followUp?.therapistName ?? "";
  const period = resolvePeriod(question);
  if (period) Object.assign(base, period);
  const clinician = await therapistIn(question);
  if (clinician) {
    base.therapist = clinician._id.toHexString();
    therapistName = clinician.name;
  } else if (/\ball therapists\b|\beveryone\b|\bremove the therapist\b/i.test(question)) {
    base.therapist = "";
    therapistName = "";
  }
  const discipline = disciplines.find((d) => question.toLowerCase().includes(d.toLowerCase()));
  if (discipline && !reportId.startsWith("therapy-")) base.discipline = discipline;
  const status = statusIn(question);
  if (status && reportId !== "by-type") base.status = status;

  const run = await runTraced(user, "run_report", "ask", async () => {
    const t = await systemReportTable(user, reportId, base);
    return {
      status: t.rows.length ? ("ok" as const) : ("empty" as const),
      filters: [reportId, base.from, base.to].filter(Boolean),
      sources: [{ label: report.title, href: reportPageUrl(reportId, base) }],
      freshness: t.generatedAt,
      message: `${t.rows.length} rows`,
      data: t,
    };
  });
  const table = run.data;
  if (!table) {
    return {
      answer: {
        title: "The report couldn't be run",
        intro: `${run.message} Reference ${run.correlationId}.`,
        items: [],
        sources: ["Reports"],
      },
      context: { kind: "builtin", reportId, filters: base, therapistName },
    };
  }

  const filters = [
    `Dates: ${base.from === base.to ? showDay(base.from) : `${showDay(base.from)} to ${showDay(base.to)}`} (Brisbane)`,
    ...(table.type && table.type !== "All appointment types" ? [`Setting: ${table.type}`] : []),
    ...(table.therapy ? [`Therapy: ${table.therapy}`] : []),
    ...(therapistName ? [`Therapist: ${therapistName}`] : []),
    ...(base.discipline ? [`Discipline: ${base.discipline}`] : []),
    ...(base.region ? [`Region: ${base.region}`] : []),
    ...(base.status
      ? [`Status: ${visitStatusFilters.find((s) => s.id === base.status)?.label ?? base.status}`]
      : []),
  ];
  const asked = appointmentTypes.filter((t) =>
    new RegExp(`\\b${t.replace(" ", "\\s?")}`, "i").test(question),
  );
  if (reportId === "by-type" && asked.length) filters.push(`Settings shown: ${asked.join(", ")}`);
  const viewHref = reportPageUrl(reportId, base);
  const pdfHref = reportPdfUrl(reportId, base);
  const s = table.summary.current;
  const empty = table.rows.length === 0;

  // The summary report's own rows answer "by setting and status" directly.
  const rowItems =
    reportId === "by-type" || reportId === "by-therapy" || reportId === "by-day"
      ? table.rows
          .filter((r) => {
            // Only the settings the person named ("home visits and telehealth"), if any.
            if (reportId !== "by-type" || asked.length === 0) return true;
            return asked.some((t) => String(r[0]).toLowerCase().startsWith(t.toLowerCase()));
          })
          .slice(0, 6)
          .map((r) => {
            const cells = table.columns
              .map((c, i) => (i === 0 || skipInCard(c.label) ? null : `${c.label} ${r[i]}`))
              .filter(Boolean)
              .slice(0, 5);
            return { label: plainLabel(r[0]), detail: cells.join(" · ") };
          })
      : [];

  return {
    answer: {
      title: empty ? `${report.title}: nothing in this period` : report.title,
      intro: empty
        ? `No visits match these filters. That is a real zero from the records, not a missing source. Try a longer period or fewer filters.`
        : `${s.visits} visits in ${table.period}: ${s.completed} completed, ${s.cancelled} cancelled and ${s.booked} still booked.${table.mix?.length ? ` ${mixSentence(table.mix)}` : ""} Open the report for every row, or download the PDF.`,
      items: rowItems,
      sources: ["Reports", "Schedule"],
      report: {
        reportId,
        title: report.title,
        period: table.period,
        filters,
        totals: table.totals.filter((t) => !skipInCard(t.label)).slice(0, 4),
        rows: table.rows.length,
        generatedAt: table.generatedAt,
        viewHref,
        pdfHref,
        ...(table.mix?.length ? { mix: table.mix } : {}),
      },
    },
    context: { kind: "builtin", reportId, filters: base, therapistName },
  };
}

/**
 * A custom visits report ("Home and Telehealth by status for 4 December"): the words become the
 * allowlisted query in code, the result is saved with its own ID, and the card opens the shared
 * viewer and the PDF made from that same result.
 */
async function answerCustom(
  user: UserDoc | null,
  question: string,
  context: ReportContext | null,
): Promise<{ answer: Answer; context: ReportContext }> {
  const base = context?.custom ?? null;
  const { query } = parseCustomQuery(question, base);
  let therapistId = base?.therapistId ?? "";
  let therapistName = context?.therapistName ?? "";
  const clinician = await therapistIn(question);
  if (clinician) {
    therapistId = clinician._id.toHexString();
    therapistName = clinician.name;
  } else if (/\ball therapists\b|\beveryone\b|\bremove the therapist\b/i.test(question)) {
    therapistId = "";
    therapistName = "";
  }
  const full = { ...query, therapistId };
  const nextContext: ReportContext = {
    kind: "custom",
    custom: full,
    reportId: "custom",
    filters: { ...defaultSystemFilters() },
    therapistName,
  };
  if (!user) {
    return {
      answer: {
        title: "Sign in to run reports",
        intro: "Reports are for signed-in staff with reporting access.",
        items: [],
        sources: ["Reports"],
      },
      context: nextContext,
    };
  }
  const run = await runTraced<CustomResultDto>(user, "run_report", "ask", async () => {
    const r = await runCustomReport(user, full);
    return {
      status: r.detailCount === 0 ? "empty" : r.coverage.complete ? "ok" : "partial",
      filters: r.filters,
      sources: [{ label: "Appointment records", href: `/care/reports/results/${r.id}` }],
      freshness: r.generatedAt,
      message: `${r.detailCount} visits`,
      data: r,
    };
  });
  const r = run.data;
  if (!r) {
    return {
      answer: {
        title:
          run.status === "forbidden"
            ? "Visit reports aren't available to you"
            : "The report couldn't be run",
        intro: `${run.message}${run.status === "unavailable" ? ` Reference ${run.correlationId}.` : ""}`,
        items: [],
        sources: ["Reports"],
      },
      context: nextContext,
    };
  }
  nextContext.resultId = r.id;
  const totalRow = r.rows.find((row) => row[0] === "Total");
  const items = r.rows
    .filter((row) => row[0] !== "Total")
    .slice(0, 8)
    .map((row) => ({
      label: plainLabel(row[0]),
      detail: r.columns
        .slice(1)
        .map((c, i) => (skipInCard(c) ? null : `${c} ${row[i + 1]}`))
        .filter(Boolean)
        .join(" · "),
    }));
  const t = (label: string) => r.totals.find((x) => x.label === label)?.value ?? "0";
  return {
    answer: {
      title: r.detailCount === 0 ? `${r.title}: nothing in this period` : r.title,
      intro:
        r.detailCount === 0
          ? "No visits match these filters. That is a real zero from the records, not a missing source."
          : `${t("Visits")} visits: ${t("Completed")} completed, ${t("Cancelled")} cancelled, ${t("Did not attend")} did not attend and ${t("Booked")} still booked.${r.mix?.length ? ` ${mixSentence(r.mix)}` : ""}${r.coverage.complete ? "" : ` ${r.coverage.notes.join(" ")}`}`,
      items,
      sources: ["Reports", "Schedule"],
      report: {
        reportId: "custom",
        title: r.title,
        period: r.filters[0]?.replace(/^Dates: /, "") ?? "",
        filters: r.filters,
        totals: r.totals.filter((t) => !skipInCard(t.label)).slice(0, 4),
        rows: totalRow ? r.rows.length - 1 : r.rows.length,
        generatedAt: r.generatedAt,
        viewHref: `/care/reports/results/${r.id}`,
        pdfHref: `/api/care/reports/results/${r.id}/pdf`,
        ...(r.mix?.length ? { mix: r.mix } : {}),
      },
    },
    context: nextContext,
  };
}
