"use client";

import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  Download,
  FileDown,
  Clock,
  ShieldCheck,
  Medal,
  RefreshCw,
  Search,
  Stethoscope,
  UserPlus,
  UserRoundSearch,
  UserX,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { Tabs, useTab, type TabDef } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import { PLACES, visitStatusLabel, type Place } from "@/lib/ops-audit/daily";
import {
  type OperationalReport as Report,
  type OpsAttention,
  type OpsModule,
  type OpsNewPatient,
} from "@/lib/ops-audit/operational";
import { DateRangePicker } from "../live/date-range-picker";
import { Card, IconTile, PlaceChip } from "./bits";
import { MODULE_LOOK, compareRange, type CompareMode, type Range } from "./compare-modal";
import { AssessmentsWaiting, DarkKpis, PatientLists, VisitCharts } from "./audit-sections";
import { CompareSections, ComparePeriods, Summary } from "./compare-modal";
import { VisitsDialog } from "./visits-dialog";
import { comparison } from "@/lib/ops-audit/compare";

const iso = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

function brisbaneToday() {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" })
    .format(new Date())
    .split("-")
    .map(Number);
  const year = y ?? 2026;
  const month = (m ?? 1) - 1;
  const day = d ?? 1;
  return { y: year, m: month, d: day, wd: new Date(Date.UTC(year, month, day)).getUTCDay() };
}

/** The quick periods: each is compared with the same number of days just before it. */
export function quickPeriods() {
  const { y, m, d, wd } = brisbaneToday();
  const monday = d - ((wd + 6) % 7);
  return [
    { label: "Today", range: { from: iso(y, m, d), to: iso(y, m, d) } },
    { label: "Yesterday", range: { from: iso(y, m, d - 1), to: iso(y, m, d - 1) } },
    { label: "This week", range: { from: iso(y, m, monday), to: iso(y, m, d) } },
    { label: "Last 7 days", range: { from: iso(y, m, d - 6), to: iso(y, m, d) } },
    { label: "This month", range: { from: iso(y, m, 1), to: iso(y, m, d) } },
    { label: "Last 30 days", range: { from: iso(y, m, d - 29), to: iso(y, m, d) } },
  ] as const;
}

const dayFmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  weekday: "short",
  day: "numeric",
  month: "short",
});
const timeFmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  hour: "numeric",
  minute: "2-digit",
});
const when = (v: string) => `${dayFmt.format(new Date(v))}, ${timeFmt.format(new Date(v))}`;

/** "▲ 3 (+25%)" in green or red, depending on whether up is good news here. */
function Change({ now, then, upIsBad = false }: { now: number; then: number; upIsBad?: boolean }) {
  const d = now - then;
  const good = d === 0 ? null : d > 0 !== upIsBad;
  return (
    <span
      title={`Before ${then}, now ${now}`}
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold whitespace-nowrap tabular-nums",
        good === null
          ? "bg-sunken text-ink-700"
          : good
            ? "bg-healthy-bg text-healthy"
            : "bg-over-bg text-over",
      )}
    >
      <span className="font-medium text-ink-700">{then}</span>
      <ArrowRight className="size-3 text-ink-500" aria-label="to" />
      <span>{now}</span>
      <span className="font-medium">
        {d === 0 ? "(same)" : `(${d > 0 ? "+" : "−"}${Math.abs(d)})`}
      </span>
    </span>
  );
}

export function Pill({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-9 rounded-full border px-3.5 text-small font-semibold transition-[background-color,border-color,color,transform] duration-(--duration-fast) active:scale-[0.98]",
        on
          ? "border-accent-fill bg-accent-fill text-on-accent"
          : "border-border bg-surface text-ink-700 hover:border-accent-fill hover:text-accent",
      )}
    >
      {children}
    </button>
  );
}

export function OperationalReport() {
  const periods = useMemo(() => quickPeriods(), []);
  const today = periods[0].range.to;
  const [range, setRange] = useState<Range>(periods[0].range);
  // Two quick periods can cover the same days (on a Sunday, This week is Last 7 days), so the
  // button that was pressed is remembered rather than worked out from the dates.
  const [preset, setPreset] = useState<string | null>(periods[0].label);
  const [mode, setMode] = useState<CompareMode>("before");
  const [custom, setCustom] = useState<Range | null>(null);
  const compare = compareRange(mode, range, custom);
  const query = `from=${range.from}&to=${range.to}${compare ? `&cfrom=${compare.from}&cto=${compare.to}` : ""}`;
  const { data, error, loading, reload } = useResource<{ report: Report }>(
    `/api/care/system-audit?${query}`,
  );
  const report = data?.report ?? null;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-4 rounded-card border border-border bg-surface px-5 py-5 md:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <IconTile icon={BarChart3} tone="bg-accent-tint text-accent" size="lg" />
            <div className="min-w-0">
              <p className="label-caps text-ink-500">Operations and audits</p>
              <h1 className="mt-1 type-display text-h2 leading-tight text-ink-900">
                System comparison
              </h1>
              <p className="mt-1 text-small text-ink-700">
                Two periods side by side: earlier on the left, new on the right. Pick any dates for
                either side.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-72">
              <DateRangePicker
                id="ops-range"
                variant="field"
                max={today}
                value={range}
                onChange={(r) => {
                  const next = { from: r.from || range.from, to: r.to || r.from || range.to };
                  setRange(next);
                  setPreset(
                    periods.find((p) => p.range.from === next.from && p.range.to === next.to)
                      ?.label ?? null,
                  );
                }}
              />
            </div>
            <a
              href={`/api/care/system-audit/pdf?${query}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({ variant: "secondary" })}
            >
              <FileDown className="size-4" aria-hidden="true" />
              View PDF
            </a>
            <a
              href={`/api/care/system-audit/pdf?${query}&download=1`}
              className={buttonClasses({ variant: "primary" })}
            >
              <Download className="size-4" aria-hidden="true" />
              Download PDF
            </a>
            <Button variant="secondary" onClick={reload} aria-label="Refresh the report">
              <RefreshCw className={cn("size-4", loading && "animate-spin")} aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {periods.map((p) => (
            <Pill
              key={p.label}
              on={p.label === preset}
              onClick={() => {
                setRange(p.range);
                setPreset(p.label);
              }}
            >
              {p.label}
            </Pill>
          ))}
        </div>
      </header>

      {report && (
        <ComparePeriods
          report={report}
          range={range}
          mode={mode}
          today={today}
          onRange={(r) => {
            setRange(r);
            setPreset(
              periods.find((p) => p.range.from === r.from && p.range.to === r.to)?.label ?? null,
            );
          }}
          onCompare={(m, c) => {
            setMode(m);
            if (c) setCustom(c);
          }}
        />
      )}

      {error && !report ? (
        <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
          <p className="text-small text-ink-700">{error}</p>
          <Button variant="secondary" onClick={reload}>
            Try again
          </Button>
        </div>
      ) : !report ? (
        <Skeleton />
      ) : (
        <ReportBody report={report} busy={loading} />
      )}
    </div>
  );
}

const money = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});

const levelTone = {
  alert: "bg-over-bg text-over",
  watch: "bg-watch-bg text-watch",
  calm: "bg-sunken text-ink-700",
} as const;

/** "10 → 8 (−2)": before, now and the difference, in plain counts. */
function ChangeLine({
  now,
  then,
  upIsBad = false,
  money: isMoney = false,
}: {
  now: number;
  then: number;
  upIsBad?: boolean;
  money?: boolean;
}) {
  const d = now - then;
  const show = (n: number) => (isMoney ? money.format(n) : String(n));
  const good = d === 0 ? null : d > 0 !== upIsBad;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-caption tabular-nums">
      <span className="text-ink-500">{show(then)}</span>
      <ArrowRight className="size-3 text-ink-400" aria-label="to" />
      <span className="font-semibold text-ink-900">{show(now)}</span>
      <span
        className={cn(
          "font-semibold",
          good === null ? "text-ink-500" : good ? "text-healthy" : "text-over",
        )}
      >
        {d === 0 ? "(same)" : `(${d > 0 ? "+" : "−"}${show(Math.abs(d))})`}
      </span>
    </span>
  );
}

const DOT = { alert: "bg-over-dot", watch: "bg-watch-dot", calm: "bg-ink-400" } as const;

/** One part of the system: its figures for the period as tiles, then what is waiting now. */
function ModuleCard({ mod }: { mod: OpsModule }) {
  const look = MODULE_LOOK[mod.id];
  const urgent = mod.open.filter((o) => o.level === "alert").reduce((n, o) => n + o.count, 0);
  const watch = mod.open.filter((o) => o.level === "watch").reduce((n, o) => n + o.count, 0);
  const cols =
    mod.metrics.length >= 4
      ? "grid-cols-2"
      : mod.metrics.length === 3
        ? "grid-cols-3"
        : mod.metrics.length === 2
          ? "grid-cols-2"
          : "grid-cols-1";
  return (
    <li className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface transition-shadow duration-(--duration-fast) hover:shadow-lift">
      <div className="flex items-center gap-3 px-4 pt-4">
        <IconTile icon={look.icon} tone={look.tone} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-section font-semibold text-ink-900">{mod.name}</h3>
          <Link
            href={mod.href}
            className="inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline"
          >
            Open
            <ArrowRight className="size-3" aria-hidden="true" />
          </Link>
        </div>
        <span
          className={cn(
            "inline-flex h-7 flex-none items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold",
            urgent ? levelTone.alert : watch ? levelTone.watch : "bg-healthy-bg text-healthy",
          )}
        >
          {urgent ? (
            <AlertTriangle className="size-3.5" aria-hidden="true" />
          ) : watch ? (
            <Clock className="size-3.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
          )}
          {urgent ? `${urgent} need action` : watch ? `${watch} to watch` : "All clear"}
        </span>
      </div>

      <dl className={cn("grid gap-2 p-4", cols)}>
        {mod.metrics.map((x) => (
          <div
            key={x.label}
            className="flex min-w-0 flex-col gap-1 rounded-control bg-sunken px-3 py-2.5"
          >
            <dt className="truncate text-caption font-medium text-ink-700">{x.label}</dt>
            <dd className="text-h2 leading-none font-semibold text-ink-900 tabular-nums">
              {x.money ? money.format(x.now) : x.now}
            </dd>
            <dd>
              <ChangeLine now={x.now} then={x.then} upIsBad={x.upIsBad} money={x.money} />
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-auto border-t border-border px-4 py-3">
        <p className="label-caps text-ink-500">Waiting right now</p>
        {mod.open.length === 0 ? (
          <p className="mt-2 flex items-center gap-1.5 text-small text-healthy">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            Nothing waiting here
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1.5">
            {mod.open.map((o) => (
              <li key={o.label} className="flex items-center gap-2.5 text-small">
                <span
                  className={cn(
                    "size-2 flex-none rounded-full",
                    o.count ? DOT[o.level] : "bg-healthy-dot",
                  )}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 text-ink-700">{o.label}</span>
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    !o.count
                      ? "text-ink-500"
                      : o.level === "alert"
                        ? "text-over"
                        : o.level === "watch"
                          ? "text-watch"
                          : "text-ink-900",
                  )}
                >
                  {o.count}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/** Every part of Medisense on one grid: what happened in the period, and what is waiting now. */
export function SystemGrid({ modules }: { modules: OpsModule[] }) {
  const [only, setOnly] = useState<"all" | "action">("all");
  const needs = (m: OpsModule) => m.open.some((o) => o.level !== "calm" && o.count > 0);
  const urgent = modules
    .flatMap((m) => m.open)
    .filter((o) => o.level === "alert")
    .reduce((n, o) => n + o.count, 0);
  const soon = modules
    .flatMap((m) => m.open)
    .filter((o) => o.level === "watch")
    .reduce((n, o) => n + o.count, 0);
  const shown = only === "all" ? modules : modules.filter(needs);
  return (
    <Card
      title="Every part of the system"
      hint="Each part of Medisense: what happened, compared with before, and what is waiting now"
      icon={ShieldCheck}
      action={
        <span className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold",
              levelTone.alert,
            )}
          >
            <AlertTriangle className="size-3.5" aria-hidden="true" />
            {urgent} need action now
          </span>
          <span
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold",
              levelTone.watch,
            )}
          >
            <Clock className="size-3.5" aria-hidden="true" />
            {soon} to keep an eye on
          </span>
          <span className="mx-1 h-6 w-px bg-border" aria-hidden="true" />
          <Pill on={only === "all"} onClick={() => setOnly("all")}>
            Show all {modules.length}
          </Pill>
          <Pill on={only === "action"} onClick={() => setOnly("action")}>
            Only what needs attention ({modules.filter(needs).length})
          </Pill>
        </span>
      }
      className="bg-page"
    >
      <ul className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((mod) => (
          <ModuleCard key={mod.id} mod={mod} />
        ))}
      </ul>
    </Card>
  );
}

export function Skeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading the report">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-card border border-border bg-sunken" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-card border border-border bg-sunken" />
        <div className="h-72 animate-pulse rounded-card border border-border bg-sunken" />
      </div>
    </div>
  );
}

type TabId = "sessions" | "therapists" | "new" | "waiting" | "attention";

function ReportBody({ report, busy }: { report: Report; busy: boolean }) {
  const [visits, setVisits] = useState<{ place?: Place; therapy?: string } | null>(null);
  const multiDay = report.days > 1;
  const tabs: TabDef<TabId>[] = [
    { id: "sessions", label: "Sessions", count: report.visits.length },
    { id: "therapists", label: "Therapists", count: report.therapists.length },
    { id: "new", label: "New patients", count: report.newPatients.length },
    {
      id: "waiting",
      label: "Need a therapist",
      count: report.waiting.length,
      alert: report.waiting.length > 0,
    },
    {
      id: "attention",
      label: "Need attention",
      count: report.attention.length,
      alert: report.attention.length > 0,
    },
  ];
  const [tab, setTab] = useTab(tabs);

  return (
    <div className={cn("flex flex-col gap-5 transition-opacity", busy && "opacity-60")}>
      <Summary report={report} all={comparison(report).all} />

      <DarkKpis report={report} />

      <CompareSections
        report={report}
        extra={{
          visits: {
            action: (
              <Button variant="secondary" size="sm" onClick={() => setVisits({})}>
                View all {report.now.visits} visits
              </Button>
            ),
            body: <VisitCharts report={report} onOpenPlace={(place) => setVisits({ place })} />,
          },
          patients: { body: <PatientLists report={report} /> },
          assessments: { body: <AssessmentsWaiting report={report} /> },
        }}
      />

      <TherapyTable report={report} onOpen={(therapy) => setVisits({ therapy })} />

      <div className="grid items-stretch gap-5 lg:grid-cols-2">
        <TopTherapists report={report} />
        <TopTherapies report={report} onOpen={(therapy) => setVisits({ therapy })} />
      </div>

      <SystemGrid modules={report.system} />

      <div>
        <Tabs tabs={tabs} value={tab} onChange={setTab} label="Report details" />
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === "sessions" && <SessionsList report={report} multiDay={multiDay} />}
          {tab === "therapists" && <TherapistTable report={report} />}
          {tab === "new" && <NewPatients rows={report.newPatients} />}
          {tab === "waiting" && <Waiting report={report} />}
          {tab === "attention" && <Attention rows={report.attention} />}
        </div>
      </div>

      {visits && (
        <VisitsDialog
          visits={report.visits}
          dayLabel={report.label}
          title={`Visits · ${report.label}`}
          multiDay={multiDay}
          place={visits.place ?? "all"}
          therapy={visits.therapy ?? "all"}
          onClose={() => setVisits(null)}
        />
      )}
    </div>
  );
}

function Empty({ children }: { children: string }) {
  return (
    <p className="m-5 rounded-card border border-dashed border-border-strong px-4 py-8 text-center text-small text-ink-500">
      {children}
    </p>
  );
}

/** Where visits happened: home, school, telehealth and the rest, with the therapies at each. */
export function TopTherapies({
  report,
  onOpen,
}: {
  report: Report;
  onOpen: (therapy: string) => void;
}) {
  const rows = [...report.therapies]
    .sort((a, b) => b.done - a.done || b.visits - a.visits)
    .slice(0, 6);
  const max = Math.max(1, ...rows.map((t) => t.visits));
  return (
    <Card
      title="Top therapies"
      hint="Most sessions done in this period"
      icon={Medal}
      tone="bg-kind-orange/12 text-kind-orange"
      flush
      className="h-full"
    >
      {rows.length === 0 ? (
        <Empty>No therapies in this period.</Empty>
      ) : (
        <ol className="divide-y divide-border">
          {rows.map((t, i) => (
            <li key={t.therapy}>
              <button
                type="button"
                onClick={() => onOpen(t.therapy)}
                className="group flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-sunken"
              >
                <span
                  className={cn(
                    "flex size-8 flex-none items-center justify-center rounded-full text-small font-bold tabular-nums",
                    i === 0 ? "bg-accent-fill text-on-accent" : "bg-sunken text-ink-700",
                  )}
                >
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-3">
                    <span className="truncate text-small font-semibold text-ink-900">
                      {t.therapy}
                    </span>
                    <span className="text-caption text-ink-500 tabular-nums">
                      <span className="text-small font-semibold text-ink-900">{t.done}</span> of{" "}
                      {t.visits} done
                    </span>
                  </span>
                  <span className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-sunken">
                    <span
                      className="h-full bg-healthy-dot"
                      style={{ width: `${(t.done / max) * 100}%` }}
                    />
                    <span
                      className="h-full bg-accent-fill/40"
                      style={{ width: `${((t.visits - t.done) / max) * 100}%` }}
                    />
                  </span>
                  <span className="mt-1.5 block text-caption text-ink-500">
                    {plural(t.patients, "patient")} · {plural(t.therapists, "therapist")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

const th = "px-4 py-2.5 text-left label-caps text-ink-500";
const td = "px-4 py-3 text-small";

/** Each therapy: how many visits, where, and how that compares with before. */
export function TherapyTable({
  report,
  onOpen,
  compare = true,
}: {
  report: Report;
  onOpen: (therapy: string) => void;
  /** Off on pages that show one period only. */
  compare?: boolean;
}) {
  return (
    <Card
      title="Therapy types"
      hint="Every therapy in this period, where it happened and how it went"
      icon={Stethoscope}
      tone="bg-kind-blue/12 text-kind-blue"
      flush
    >
      {report.therapies.length === 0 ? (
        <Empty>No therapies in this period.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem]">
            <thead className="bg-sunken">
              <tr>
                <th className={th}>Therapy</th>
                <th className={th}>Where</th>
                <th className={cn(th, "text-right")}>Visits</th>
                <th className={cn(th, "text-right")}>Done</th>
                <th className={cn(th, "text-right")}>Cancelled</th>
                <th className={cn(th, "text-right")}>Did not attend</th>
                <th className={cn(th, "text-right")}>Patients</th>
                {compare && <th className={th}>Compared with before</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.therapies.map((t) => (
                <tr key={t.therapy}>
                  <td className={td}>
                    <button
                      type="button"
                      onClick={() => onOpen(t.therapy)}
                      className="font-semibold text-accent hover:underline"
                    >
                      {t.therapy}
                    </button>
                  </td>
                  <td className={td}>
                    <span className="flex flex-wrap gap-1.5">
                      {PLACES.filter((p) => t.places[p]).map((p) => (
                        <PlaceChip key={p} place={p} count={t.places[p]} />
                      ))}
                    </span>
                  </td>
                  <td className={cn(td, "text-right font-semibold text-ink-900 tabular-nums")}>
                    {t.visits}
                  </td>
                  <td className={cn(td, "text-right text-healthy tabular-nums")}>{t.done}</td>
                  <td className={cn(td, "text-right text-ink-700 tabular-nums")}>{t.cancelled}</td>
                  <td className={cn(td, "text-right text-ink-700 tabular-nums")}>
                    {t.didNotAttend}
                  </td>
                  <td className={cn(td, "text-right text-ink-700 tabular-nums")}>{t.patients}</td>
                  {compare && (
                    <td className={td}>
                      <span className="flex items-center gap-2">
                        <Change now={t.visits} then={t.before} />
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The therapists with the most sessions done, as a ranked list beside the top therapies. */
export function TopTherapists({ report }: { report: Report }) {
  const top = report.therapists.slice(0, 6);
  return (
    <Card
      title="Top therapists"
      hint="Most sessions done in this period"
      icon={Medal}
      tone="bg-healthy-bg text-healthy"
      flush
      className="h-full"
    >
      {top.length === 0 ? (
        <Empty>No visits in this period.</Empty>
      ) : (
        <ol className="divide-y divide-border">
          {top.map((t, i) => (
            <li key={t.id} className="flex items-center gap-4 px-5 py-3.5">
              <span
                className={cn(
                  "flex size-8 flex-none items-center justify-center rounded-full text-small font-bold tabular-nums",
                  i === 0 ? "bg-accent-fill text-on-accent" : "bg-sunken text-ink-700",
                )}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-3">
                  <span className="truncate text-small font-semibold text-ink-900">{t.name}</span>
                  <span className="text-caption whitespace-nowrap text-ink-500 tabular-nums">
                    <span className="text-small font-semibold text-ink-900">{t.done}</span> of{" "}
                    {t.visits} done
                  </span>
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-caption font-semibold text-accent">{t.therapy}</span>
                  <span className="text-caption text-ink-500">{plural(t.patients, "patient")}</span>
                  {PLACES.filter((p) => t.places[p]).map((p) => (
                    <PlaceChip key={p} place={p} count={t.places[p]} />
                  ))}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

const statusTone = {
  done: "bg-healthy-bg text-healthy",
  cancelled: "bg-over-bg text-over",
  "did-not-attend": "bg-watch-bg text-watch",
  booked: "bg-sunken text-ink-700",
} as const;

const noteText = { signed: "Signed", "not-signed": "Not signed yet", none: "No note yet" } as const;

export function SessionsList({ report, multiDay }: { report: Report; multiDay: boolean }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | keyof typeof statusTone>("all");
  const q = query.trim().toLowerCase();
  const rows = report.visits.filter(
    (v) =>
      (status === "all" || v.status === status) &&
      (!q || `${v.patient} ${v.therapist} ${v.therapy} ${v.ref}`.toLowerCase().includes(q)),
  );
  return (
    <Card flush>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
        {(["all", "done", "booked", "cancelled", "did-not-attend"] as const).map((s) => {
          const n =
            s === "all" ? report.visits.length : report.visits.filter((v) => v.status === s).length;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => setStatus(s)}
              className={cn(
                "h-8 rounded-full border px-3 text-caption font-semibold",
                status === s
                  ? "border-accent-fill bg-accent-tint text-accent"
                  : "border-border text-ink-700 hover:border-accent-fill",
              )}
            >
              {s === "all" ? "All" : visitStatusLabel[s]} <span className="tabular-nums">{n}</span>
            </button>
          );
        })}
        <label className="relative ml-auto">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500"
            aria-hidden="true"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search patient, therapist or therapy"
            aria-label="Search sessions"
            className="h-9 w-72 rounded-control border border-border-strong bg-surface pr-3 pl-9 text-small"
          />
        </label>
      </div>
      {rows.length === 0 ? (
        <Empty>No sessions match.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem]">
            <thead className="bg-sunken">
              <tr>
                <th className={th}>When</th>
                <th className={th}>Patient</th>
                <th className={th}>Therapy</th>
                <th className={th}>Therapist</th>
                <th className={th}>Where</th>
                <th className={th}>Visit for</th>
                <th className={th}>Status</th>
                <th className={th}>Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((v) => (
                <tr key={v.id} className="hover:bg-sunken">
                  <td className={cn(td, "whitespace-nowrap")}>
                    <span className="font-semibold text-ink-900">
                      {multiDay ? when(v.start) : timeFmt.format(new Date(v.start))}
                    </span>
                    {v.ref && (
                      <span className="block font-mono text-caption text-ink-500">{v.ref}</span>
                    )}
                  </td>
                  <td className={td}>
                    <Link
                      href={`/care/${v.patientId}`}
                      className="font-semibold text-ink-900 hover:text-accent"
                    >
                      {v.patient}
                    </Link>
                  </td>
                  <td className={cn(td, "font-semibold text-accent")}>{v.therapy}</td>
                  <td className={cn(td, "text-ink-700")}>{v.therapist}</td>
                  <td className={td}>
                    <PlaceChip place={v.place} />
                  </td>
                  <td className={cn(td, "text-ink-700")}>{v.purpose}</td>
                  <td className={td}>
                    <span
                      className={cn(
                        "inline-flex h-6 items-center rounded-full px-2.5 text-caption font-semibold",
                        statusTone[v.status],
                      )}
                    >
                      {visitStatusLabel[v.status]}
                    </span>
                  </td>
                  <td
                    className={cn(
                      td,
                      "text-caption",
                      v.note === "signed" ? "text-healthy" : "text-ink-500",
                    )}
                  >
                    {v.note ? noteText[v.note] : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function TherapistTable({ report }: { report: Report }) {
  return (
    <Card flush>
      {report.therapists.length === 0 ? (
        <Empty>No therapists had visits in this period.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem]">
            <thead className="bg-sunken">
              <tr>
                <th className={th}>Therapist</th>
                <th className={th}>Therapy type</th>
                <th className={th}>Visit types</th>
                <th className={cn(th, "text-right")}>Visits</th>
                <th className={cn(th, "text-right")}>Sessions done</th>
                <th className={cn(th, "text-right")}>Patients</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.therapists.map((t) => (
                <tr key={t.id}>
                  <td className={td}>
                    <span className="flex items-center gap-3">
                      <span className="font-semibold text-ink-900">{t.name}</span>
                    </span>
                  </td>
                  <td className={cn(td, "font-semibold text-accent")}>{t.therapy}</td>
                  <td className={td}>
                    <span className="flex flex-wrap gap-1.5">
                      {PLACES.filter((p) => t.places[p]).map((p) => (
                        <PlaceChip key={p} place={p} count={t.places[p]} />
                      ))}
                    </span>
                  </td>
                  <td className={cn(td, "text-right text-ink-700 tabular-nums")}>{t.visits}</td>
                  <td className={cn(td, "text-right font-semibold text-ink-900 tabular-nums")}>
                    {t.done}
                  </td>
                  <td className={cn(td, "text-right text-ink-700 tabular-nums")}>{t.patients}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

const newState: Record<OpsNewPatient["state"], { label: string; tone: string }> = {
  "has-therapist": { label: "Has a therapist", tone: "bg-healthy-bg text-healthy" },
  "needs-therapist": { label: "Needs a therapist", tone: "bg-watch-bg text-watch" },
  "no-service": { label: "No service asked yet", tone: "bg-sunken text-ink-700" },
};

export function NewPatients({ rows }: { rows: OpsNewPatient[] }) {
  return (
    <Card flush>
      {rows.length === 0 ? (
        <Empty>No new patients joined in this period.</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
              <IconTile icon={UserPlus} tone="bg-kind-teal/12 text-kind-teal" size="sm" />
              <span className="min-w-0 flex-1">
                <Link
                  href={`/care/${p.id}`}
                  className="text-small font-semibold text-ink-900 hover:text-accent"
                >
                  {p.name}
                </Link>
                <span className="block text-caption text-ink-500">
                  Joined {when(p.joined)}
                  {p.therapies.length > 0 && ` · ${p.therapies.join(", ")}`}
                </span>
              </span>
              <span
                className={cn(
                  "inline-flex h-6 items-center rounded-full px-2.5 text-caption font-semibold",
                  newState[p.state].tone,
                )}
              >
                {newState[p.state].label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function Waiting({ report }: { report: Report }) {
  const byTherapy = new Map<string, number>();
  for (const w of report.waiting) byTherapy.set(w.therapy, (byTherapy.get(w.therapy) ?? 0) + 1);
  return (
    <Card flush>
      {report.waiting.length === 0 ? (
        <Empty>Every patient has a therapist.</Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-sunken px-5 py-3 text-caption text-ink-700">
            <UserRoundSearch className="size-4 text-watch" aria-hidden="true" />
            <span className="font-semibold">Waiting right now:</span>
            {[...byTherapy]
              .sort((a, b) => b[1] - a[1])
              .map(([t, n]) => (
                <span
                  key={t}
                  className="rounded-full border border-border-strong bg-surface px-2.5 py-0.5"
                >
                  {t} <span className="font-semibold tabular-nums">{n}</span>
                </span>
              ))}
          </div>
          <ul className="divide-y divide-border">
            {report.waiting.map((w, i) => (
              <li
                key={`${w.id}-${w.therapy}-${i}`}
                className="flex flex-wrap items-center gap-4 px-5 py-3.5"
              >
                <IconTile icon={Users} tone="bg-watch-bg text-watch" size="sm" />
                <span className="min-w-0 flex-1">
                  <Link
                    href={`/care/${w.id}`}
                    className="text-small font-semibold text-ink-900 hover:text-accent"
                  >
                    {w.name}
                  </Link>
                  <span className="block text-caption font-semibold text-accent">{w.therapy}</span>
                </span>
                <PlaceChip place={w.place} />
                <span className="flex w-36 items-center justify-end gap-1.5 text-caption text-ink-700">
                  <Clock className="size-3.5" aria-hidden="true" />
                  {w.days === 0 ? "Since today" : `Waiting ${w.days} day${w.days === 1 ? "" : "s"}`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

const attentionLook: Record<
  OpsAttention["kind"],
  { label: string; tone: string; icon: LucideIcon }
> = {
  safety: { label: "Safety", tone: "bg-over-bg text-over", icon: AlertTriangle },
  "did-not-attend": { label: "Did not attend", tone: "bg-watch-bg text-watch", icon: UserX },
  "late-cancel": { label: "Late cancel", tone: "bg-watch-bg text-watch", icon: CalendarX2 },
  "cancelled-not-rebooked": {
    label: "Not rebooked",
    tone: "bg-watch-bg text-watch",
    icon: CalendarX2,
  },
  "no-next-visit": {
    label: "No next visit",
    tone: "bg-available-bg text-available",
    icon: CalendarClock,
  },
};
const order: OpsAttention["kind"][] = [
  "safety",
  "did-not-attend",
  "late-cancel",
  "cancelled-not-rebooked",
  "no-next-visit",
];

export function Attention({ rows }: { rows: OpsAttention[] }) {
  const sorted = [...rows].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return (
    <Card flush>
      {sorted.length === 0 ? (
        <Empty>No patients need attention in this period.</Empty>
      ) : (
        <ul className="divide-y divide-border">
          {sorted.map((a, i) => {
            const look = attentionLook[a.kind];
            return (
              <li
                key={`${a.id}-${a.kind}-${i}`}
                className="flex flex-wrap items-center gap-4 px-5 py-3.5"
              >
                <IconTile icon={look.icon} tone={look.tone} size="sm" />
                <span className="min-w-0 flex-1">
                  <Link
                    href={`/care/${a.id}`}
                    className="text-small font-semibold text-ink-900 hover:text-accent"
                  >
                    {a.name}
                  </Link>
                  <span className="block text-caption text-ink-700">{a.reason}</span>
                </span>
                {a.at && <span className="text-caption text-ink-500">{when(a.at)}</span>}
                <span
                  className={cn(
                    "inline-flex h-6 w-28 items-center justify-center rounded-full text-caption font-semibold",
                    look.tone,
                  )}
                >
                  {look.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
