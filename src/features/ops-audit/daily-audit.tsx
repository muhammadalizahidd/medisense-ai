"use client";

import {
  CalendarClock,
  ChevronDown,
  Download,
  Eye,
  FileText,
  History,
  LayoutGrid,
  ListTodo,
  MessageSquareText,
  RefreshCw,
  SlidersHorizontal,
  Sunrise,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AiOnly } from "@/components/ai/ai-switch";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, ApiError, useResource } from "@/lib/live/client";
import {
  AREAS,
  timeLabel,
  type DailyReport,
  type DailyReportSummary,
  type DailySettings,
} from "@/lib/ops-audit/daily";
import { ErrorNote, Skeleton } from "@/features/live/bits";
import { IconTile, fmtTime, fmtWhen } from "./bits";
import { SummaryView } from "./summary-view";
import { AreasView } from "./areas-view";
import { ActionsView } from "./actions-view";
import { HistoryView } from "./history-view";
import { SettingsView } from "./settings-view";

export type DailyData = {
  report: DailyReport | null;
  reports: DailyReportSummary[];
  settings: DailySettings;
  owners: { teams: string[]; people: string[] };
  canManage: boolean;
};

export type View = "summary" | "areas" | "actions" | "history" | "settings";

const BASE = "/care/daily-audit";
const VIEWS: { id: View; label: string; icon: LucideIcon; href: string }[] = [
  { id: "summary", label: "Daily report", icon: Sunrise, href: BASE },
  { id: "areas", label: "Areas checked", icon: LayoutGrid, href: `${BASE}/areas` },
  { id: "actions", label: "To-do list", icon: ListTodo, href: `${BASE}/actions` },
  { id: "history", label: "Report history", icon: History, href: `${BASE}/history` },
  { id: "settings", label: "Settings", icon: SlidersHorizontal, href: `${BASE}/settings` },
];

const TITLE: Record<View, { title: string; line: string }> = {
  summary: {
    title: "Daily operations report",
    line: "Every morning Medisense reviews yesterday: what happened, what changed and what needs doing.",
  },
  areas: {
    title: "Areas checked",
    line: "Ten parts of the care journey, from referral to billing, and whether each was fully checked.",
  },
  actions: {
    title: "To-do list",
    line: "Everything the report found, most urgent first. Open one to give it an owner or a task.",
  },
  history: {
    title: "Report history",
    line: "Every daily report is kept as it was made. Open an old one or compare two days.",
  },
  settings: {
    title: "Report settings",
    line: "Who gets the morning message, which areas are in the report and how long people have to act.",
  },
};

/** The daily operations report: one shell, five screens that share the selected report. */
export function DailyAudit({ view }: { view: View }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const chosen = params.get("report");
  const preview = params.get("preview") === "1";
  const url = `/api/care/daily-audit${preview ? "?preview=1" : chosen ? `?report=${chosen}` : ""}`;
  const r = useResource<DailyData>(url);
  const [making, setMaking] = useState(false);
  // Closing the progress dialog only hides it: the report keeps being made and a toast says when.
  const [showMaking, setShowMaking] = useState(false);

  const keep = (href: string) =>
    preview ? `${href}?preview=1` : chosen ? `${href}?report=${chosen}` : href;

  async function makeReport() {
    setMaking(true);
    setShowMaking(true);
    try {
      const out = await api<{ report: DailyReportSummary }>("/api/care/daily-audit", {
        body: { action: "generate" },
      });
      toast(`Report for ${out.report.dayLabel} is ready`, {
        detail: `${out.report.counts.open} to follow up · ${out.report.counts.urgent} urgent`,
      });
      setShowMaking(false);
      router.push(pathname);
      r.reload();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "The report couldn't be made.", { tone: "error" });
    } finally {
      setMaking(false);
      setShowMaking(false);
    }
  }

  if (r.error && !r.data) return <ErrorNote message={r.error} onRetry={r.reload} />;
  if (!r.data) return <LoadingShell />;
  const data = r.data;
  const report = data.report;
  const open = report?.counts.open ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <ReportHeader
        view={view}
        data={data}
        making={making}
        onMake={makeReport}
        onPick={(id) => id !== "preview" && router.push(`${pathname}?report=${id}`)}
      />
      <nav
        aria-label="Daily report screens"
        className="no-scrollbar sticky top-(--topbar-h) z-10 -mx-1 flex gap-1.5 overflow-x-auto bg-page px-1 py-1"
      >
        {VIEWS.map((v) => {
          const on = v.id === view;
          const count = v.id === "actions" ? open : v.id === "areas" ? AREAS.length : undefined;
          return (
            <Link
              key={v.id}
              href={keep(v.href)}
              aria-current={on ? "page" : undefined}
              className={cn(
                "group flex h-11 flex-none items-center gap-2 rounded-control border px-3.5 text-small font-semibold transition-[background-color,border-color,color,transform] duration-(--duration-fast) hover:no-underline active:scale-[0.98]",
                on
                  ? "border-accent-fill bg-accent-fill text-on-accent"
                  : "border-border bg-surface text-ink-700 hover:border-accent-fill hover:text-accent",
              )}
            >
              <v.icon className="size-4" strokeWidth={2} aria-hidden="true" />
              {v.label}
              {count !== undefined && count > 0 && (
                <span
                  className={cn(
                    "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-caption tabular-nums",
                    on
                      ? "bg-surface text-accent"
                      : v.id === "actions" && (report?.counts.urgent ?? 0) > 0
                        ? "bg-over-bg text-over"
                        : "bg-sunken text-ink-700",
                  )}
                >
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {preview && report && (
        <p className="flex flex-wrap items-center gap-3 rounded-card border border-kind-blue/40 bg-kind-blue/12 px-4 py-3 text-small text-ink-900">
          <Eye className="size-4 flex-none text-kind-blue" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="font-semibold">Preview, not saved.</span> Built from the last rule
            check and today&apos;s records. Make the report to save it, send the morning message and
            act on items.
          </span>
          <Button size="sm" variant="primary" loading={making} onClick={makeReport}>
            Make the report
          </Button>
        </p>
      )}
      {!report && view !== "settings" ? (
        <section className="flex flex-col items-center rounded-card border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-card bg-kind-orange/12 text-kind-orange">
            <Sunrise className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-section text-ink-900">No daily report yet</h2>
          <p className="mt-1 max-w-xl text-small text-ink-700">
            It is made every day at {timeLabel(data.settings.runTime)}. Make it now to see how
            yesterday went, or preview it first: a preview is built from the latest live check and
            isn&apos;t saved.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              href={`${pathname}?preview=1`}
              className="inline-flex h-10 items-center gap-2 rounded-control border border-kind-blue/40 bg-kind-blue/12 px-4 text-small font-semibold text-kind-blue transition-colors duration-(--duration-fast) hover:bg-kind-blue/20 hover:no-underline active:scale-[0.98]"
            >
              <Eye className="size-4" aria-hidden="true" /> Preview it first
            </Link>
            <Button variant="primary" loading={making} onClick={makeReport}>
              <Sunrise className="size-4" aria-hidden="true" /> Make yesterday&apos;s report
            </Button>
          </div>
        </section>
      ) : view === "summary" && report ? (
        <SummaryView report={report} owners={data.owners} keep={keep} onReload={r.reload} />
      ) : view === "areas" && report ? (
        <AreasView report={report} keep={keep} />
      ) : view === "actions" && report ? (
        <ActionsView report={report} owners={data.owners} onReload={r.reload} />
      ) : view === "history" ? (
        <HistoryView reports={data.reports} current={report?.id ?? null} />
      ) : (
        <SettingsView data={data} onSaved={r.reload} />
      )}

      {making && showMaking && <MakingDialog onHide={() => setShowMaking(false)} />}
    </div>
  );
}

/** The page title, the report being read, and what can be done with it. */
function ReportHeader({
  view,
  data,
  making,
  onMake,
  onPick,
}: {
  view: View;
  data: DailyData;
  making: boolean;
  onMake: () => void;
  onPick: (id: string) => void;
}) {
  const r = data.report;
  const t = TITLE[view];
  const ask = r
    ? `/assistant?q=${encodeURIComponent(`Using the daily operations report for ${r.day}, what needs attention first and why?`)}`
    : "/assistant";
  return (
    <header className="flex flex-col gap-4 rounded-card border border-border bg-surface px-5 py-5 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <IconTile
            icon={VIEWS.find((v) => v.id === view)?.icon ?? Sunrise}
            tone="bg-accent-tint text-accent"
            size="lg"
          />
          <div className="min-w-0">
            <p className="label-caps text-ink-500">Operations and audits</p>
            <h1 className="mt-1 type-display text-h2 leading-tight text-ink-900">{t.title}</h1>
            <p className="mt-1 max-w-3xl text-small text-ink-700">{t.line}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {r && (
            <AiOnly>
              <Link
                href={ask}
                className="inline-flex h-10 items-center gap-2 rounded-control border border-kind-violet/40 bg-kind-violet/12 px-3.5 text-small font-semibold text-kind-violet transition-[transform,background-color] duration-(--duration-fast) hover:bg-kind-violet/20 hover:no-underline active:scale-[0.98]"
              >
                <MessageSquareText className="size-4" aria-hidden="true" /> Ask about this report
              </Link>
            </AiOnly>
          )}
          {r && r.id !== "preview" && <PdfMenu id={r.id} />}
          {view !== "settings" && (
            <Button variant="primary" loading={making} onClick={onMake}>
              <RefreshCw className="size-4" aria-hidden="true" />{" "}
              {r ? "Make a fresh report" : "Make the report"}
            </Button>
          )}
        </div>
      </div>
      {r && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-4 text-small">
          <span className="flex items-center gap-2">
            <span className="text-ink-500">Day reviewed</span>
            <Select
              aria-label="Choose a report"
              value={r.id}
              onChange={(e) => onPick(e.target.value)}
              className="w-60"
            >
              {r.id === "preview" && <option value="preview">Preview · not saved</option>}
              {data.reports.map((x) => (
                <option key={x.id} value={x.id}>
                  {`${x.dayLabel}${x.revision > 1 ? ` · revision ${x.revision}` : ""}`}
                </option>
              ))}
            </Select>
          </span>
          <Fact
            icon={CalendarClock}
            label="Made"
            value={`${fmtWhen(r.generatedAt)} · Brisbane time`}
          />
          <Fact
            icon={FileText}
            label="Compared with"
            value={
              r.comparison
                ? `${r.comparison.dayLabel}${r.comparison.older ? " (older report)" : ""}`
                : "First report"
            }
          />
          <span
            className={cn(
              "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold",
              r.status === "complete"
                ? "bg-healthy-bg text-healthy"
                : r.status === "partial"
                  ? "bg-watch-bg text-watch"
                  : "bg-over-bg text-over",
            )}
          >
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {r.status === "complete"
              ? "Every check ran"
              : r.status === "partial"
                ? "Some checks didn't run"
                : "Checks failed"}
          </span>
          <span className="inline-flex h-6 items-center rounded-full border border-border-strong px-2.5 text-caption font-semibold text-ink-700">
            {r.revision > 1
              ? `Revision ${r.revision} · made again by ${r.byName}`
              : r.trigger === "schedule"
                ? "Made by the daily schedule"
                : `Made by ${r.byName}`}
          </span>
          <span className="ml-auto text-caption text-ink-500">
            Open work as at {fmtTime(r.cutoff)}
          </span>
        </div>
      )}
    </header>
  );
}

function Fact({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <span className="flex items-center gap-1.5 text-ink-700">
      <Icon className="size-4 text-ink-400" aria-hidden="true" />
      <span className="text-ink-500">{label}</span>
      <span className="font-semibold text-ink-900">{value}</span>
    </span>
  );
}

/** View or download the report as a PDF: the short summary, or every finding. */
function PdfMenu({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  const href = (kind: string, download: boolean) =>
    `/api/care/daily-audit/pdf?report=${id}&kind=${kind}${download ? "&download=1" : ""}`;
  const items: { label: string; hint: string; icon: LucideIcon; href: string; tone: string }[] = [
    {
      label: "View PDF",
      hint: "Summary, opens in a new tab",
      icon: Eye,
      href: href("summary", false),
      tone: "bg-kind-blue/12 text-kind-blue",
    },
    {
      label: "Download summary",
      hint: "One short read for leadership",
      icon: Download,
      href: href("summary", true),
      tone: "bg-accent-tint text-accent",
    },
    {
      label: "Download full report",
      hint: "Adds every open finding",
      icon: FileText,
      href: href("detail", true),
      tone: "bg-kind-orange/12 text-kind-orange",
    },
  ];
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-control border border-kind-orange/40 bg-kind-orange/12 px-3.5 text-small font-semibold text-kind-orange transition-[transform,background-color] duration-(--duration-fast) hover:bg-kind-orange/20 active:scale-[0.98]"
      >
        <FileText className="size-4" aria-hidden="true" /> PDF
        <ChevronDown
          className={cn("size-4 transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-2 w-72 overflow-hidden rounded-card border border-border bg-surface p-1.5 shadow-overlay"
        >
          {items.map((i) => (
            <a
              key={i.label}
              role="menuitem"
              href={i.href}
              target={i.label === "View PDF" ? "_blank" : undefined}
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-control px-2.5 py-2 hover:bg-sunken hover:no-underline"
            >
              <IconTile icon={i.icon} tone={i.tone} size="sm" />
              <span className="min-w-0">
                <span className="block text-small font-semibold text-ink-900">{i.label}</span>
                <span className="block text-caption text-ink-500">{i.hint}</span>
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function MakingDialog({ onHide }: { onHide: () => void }) {
  const steps = [
    "Counting yesterday's visits and referrals",
    "Checking today's records",
    "Comparing with the last report",
    "Writing the short summary",
  ];
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setStep((s) => Math.min(steps.length - 1, s + 1)), 2500);
    return () => window.clearInterval(t);
  }, [steps.length]);
  return (
    <Dialog
      title="Making the report"
      description="This takes a few seconds. You can close this and keep working; we'll tell you when it's ready."
      onRequestClose={onHide}
      size="sm"
      footer={
        <div className="flex w-full justify-end">
          <Button onClick={onHide}>Keep working, tell me when ready</Button>
        </div>
      }
    >
      <ol role="status" aria-live="polite" className="flex flex-col gap-1 px-6 py-6">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-3 py-1.5 text-small">
            <span
              className={cn(
                "flex size-6 flex-none items-center justify-center rounded-full text-caption font-semibold",
                i < step
                  ? "bg-healthy-bg text-healthy"
                  : i === step
                    ? "bg-accent-fill text-on-accent motion-safe:animate-pulse"
                    : "bg-sunken text-ink-500",
              )}
            >
              {i < step ? "✓" : i + 1}
            </span>
            <span className={i <= step ? "font-semibold text-ink-900" : "text-ink-500"}>{s}</span>
          </li>
        ))}
      </ol>
    </Dialog>
  );
}

function LoadingShell() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-40" />
      <Skeleton className="h-11" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-96" />
    </div>
  );
}
