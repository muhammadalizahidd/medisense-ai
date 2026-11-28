"use client";

import {
  ChevronDown,
  Download,
  ExternalLink,
  Info,
  RotateCcw,
  Save,
  Search,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Children, useEffect, useMemo, useState, type ReactNode } from "react";
import { DataTable, type DataColumn } from "@/components/reports/data-table";
import { KpiCard, RatePill, ReportCard } from "@/components/reports/kpi";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Field, Sheet, inputClass } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { SUMMARY_TILES, useSection } from "./reports-section";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/live/client";
import { cn } from "@/lib/cn";
import { changeBetween, columnTotal } from "@/lib/live/table";
import { disciplines, regions, supports } from "@/lib/live/catalogue";
import {
  reportById,
  runReport,
  type BuilderSpec,
  type Column,
  type ReportDef,
  type Row,
} from "@/lib/live/report-catalogue";
import {
  exportContents,
  exportFormats,
  formatLabel,
  type ExportContents,
  type ExportFormat,
  type ReportsHubDto,
} from "@/lib/live/report-dto";
import {
  appointmentModes,
  blankFilters,
  compareModes,
  datePresets,
  filterSummary,
  formatValue,
  managementModes,
  presetRange,
  rangeError,
  runMetric,
  scoped,
  serviceSettings,
  shareScopes,
  timeGrains,
  type MetricResult,
  type ReportFacts,
  type ReportFilters,
  type ShareScope,
} from "@/lib/live/reports";

export const th =
  "bg-accent-wash px-3 py-2.5 text-left text-caption font-semibold whitespace-nowrap text-ink-900";
export const td = "px-3 py-2.5 align-top text-small text-ink-900";

/* ------------------------------------------------------------------ context */

export type Ctx = {
  hub: ReportsHubDto;
  f: ReportFilters;
  facts: ReportFacts;
  names: Map<string, string>;
  run: (id: string) => MetricResult;
  reload: () => void;
  setF: (f: Partial<ReportFilters>) => void;
  /** Someone else's reports are open: no saving or downloading from here, which would use the viewer's own scope. */
  readOnly?: boolean;
};

export function useReportCtx(
  hub: ReportsHubDto,
  f: ReportFilters,
  setF: Ctx["setF"],
  reload: () => void,
  readOnly = false,
): Ctx {
  const names = useMemo(() => new Map(Object.entries(hub.names)), [hub.names]);
  const facts = useMemo(() => scoped(hub.facts, f, names), [hub.facts, f, names]);
  const ctx = useMemo(
    () => ({ today: hub.today, now: hub.now, earliest: hub.earliest }),
    [hub.today, hub.now, hub.earliest],
  );
  return {
    hub,
    f,
    facts,
    names,
    setF,
    reload,
    readOnly,
    run: (id: string) => runMetric(id, facts, f, ctx),
  };
}

/* ------------------------------------------------------------------ filters (section 3) */

const KEY = "ms-report-filters";

/** Applied filters survive drilldown and back navigation in this tab (AT-46). */
export function useReportFilters(today: string, storageKey = KEY) {
  const [f, set] = useState<ReportFilters>(() => blankFilters(today));
  useEffect(() => {
    const saved = sessionStorage.getItem(storageKey);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the applied filters once after mount
    if (saved) set({ ...blankFilters(today), ...(JSON.parse(saved) as Partial<ReportFilters>) });
  }, [today, storageKey]);
  const update = (patch: Partial<ReportFilters>) =>
    set((cur) => {
      const next = { ...cur, ...patch };
      sessionStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  return [f, update] as const;
}

export function FilterBar({
  hub,
  f,
  setF,
  patients,
}: {
  hub: ReportsHubDto;
  f: ReportFilters;
  setF: (p: Partial<ReportFilters>) => void;
  /** A therapist's own patients, to filter every figure to one of them. */
  patients?: { id: string; name: string }[];
}) {
  const [d, setD] = useState(f);
  const [more, setMore] = useState(false);
  const err = d.preset === "Custom" ? rangeError(d.from, d.to, hub.earliest, hub.today) : null;
  const dirty = JSON.stringify(d) !== JSON.stringify(f);
  const patch = (p: Partial<ReportFilters>) =>
    setD((cur) => ({
      ...cur,
      ...p,
      ...(p.preset && p.preset !== "Custom" ? presetRange(p.preset, hub.today) : {}),
    }));
  const therapists = useMemo(
    () => [...new Set(hub.facts.clinicians.map((c) => c.name))].sort(),
    [hub.facts.clinicians],
  );
  const apply = () => {
    if (err) return;
    setF(d);
  };
  const field = (label: string, node: ReactNode, width = "sm:w-48") => (
    <label className={cn("flex w-full min-w-0 flex-col gap-1.5", width)}>
      <span className="text-caption font-semibold text-ink-700">{label}</span>
      {node}
    </label>
  );
  const pick = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    opts: readonly string[],
    all: string,
    width?: string,
  ) =>
    field(
      label,
      <Select
        aria-label={label}
        className="h-10"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{all}</option>
        {opts.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </Select>,
      width,
    );
  const dateInput =
    "h-10 w-full rounded-control border border-border-strong bg-surface px-2.5 text-small aria-invalid:border-over";
  return (
    <section
      aria-label="Report filters"
      className="rounded-card border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-end gap-3">
        {field(
          "Date range",
          <Select
            aria-label="Date range"
            className="h-10"
            value={d.preset}
            onChange={(e) => patch({ preset: e.target.value as ReportFilters["preset"] })}
          >
            {datePresets.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>,
          "sm:w-44",
        )}
        {d.preset === "Custom" ? (
          <>
            {field(
              "From",
              <input
                type="date"
                aria-label="From"
                value={d.from}
                onChange={(e) => patch({ from: e.target.value })}
                aria-invalid={Boolean(err)}
                className={dateInput}
              />,
              "sm:w-40",
            )}
            {field(
              "To",
              <input
                type="date"
                aria-label="To"
                value={d.to}
                onChange={(e) => patch({ to: e.target.value })}
                aria-invalid={Boolean(err)}
                className={dateInput}
              />,
              "sm:w-40",
            )}
          </>
        ) : (
          field(
            "Dates",
            <span className="flex h-10 items-center rounded-control bg-sunken px-3 font-mono text-caption text-ink-700">
              {d.from} → {d.to}
            </span>,
            "sm:w-56",
          )
        )}
        {field(
          "Compare with",
          <Select
            aria-label="Compare with"
            className="h-10"
            value={d.compare}
            onChange={(e) => patch({ compare: e.target.value as ReportFilters["compare"] })}
          >
            {compareModes.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>,
          "sm:w-56",
        )}
        {patients &&
          field(
            "Patient",
            <Select
              aria-label="Patient"
              className="h-10"
              value={d.patient}
              onChange={(e) => patch({ patient: e.target.value })}
            >
              <option value="">All patients</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>,
            "sm:w-56",
          )}
        {pick(
          "Service setting",
          d.setting,
          (v) => patch({ setting: v as ReportFilters["setting"] }),
          serviceSettings,
          "All permitted settings",
          "sm:w-52",
        )}
        {pick(
          "Discipline",
          d.discipline,
          (v) => patch({ discipline: v }),
          disciplines,
          "All disciplines",
        )}
        {field(
          "Reference",
          <span className="relative block">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-500"
              aria-hidden="true"
            />
            <input
              aria-label="Search references"
              placeholder="Reference or ID"
              value={d.search}
              onChange={(e) => patch({ search: e.target.value })}
              className="h-10 w-full rounded-control border border-border-strong bg-surface pr-2 pl-8 text-small"
            />
          </span>,
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button variant="ghost" onClick={() => setMore((m) => !m)} aria-expanded={more}>
            More filters
            <ChevronDown
              className={cn("size-3.5 transition-transform", more && "rotate-180")}
              aria-hidden="true"
            />
          </Button>
          <Button variant="primary" disabled={Boolean(err) || !dirty} onClick={apply}>
            <Search className="size-4" aria-hidden="true" /> Apply
          </Button>
          <Button onClick={() => setF(blankFilters(hub.today))}>
            <RotateCcw className="size-4" aria-hidden="true" /> Reset
          </Button>
        </div>
      </div>
      {more && (
        <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-border pt-3">
          {pick(
            "Requested support",
            d.support,
            (v) => patch({ support: v }),
            supports,
            "All supports",
            "sm:w-56",
          )}
          {pick(
            "Appointment mode",
            d.mode,
            (v) => patch({ mode: v as ReportFilters["mode"] }),
            appointmentModes,
            "All modes",
          )}
          {pick(
            "Team or region",
            d.region,
            (v) => patch({ region: v }),
            regions,
            "All permitted regions",
          )}
          {pick(
            "Therapist",
            d.therapist,
            (v) => patch({ therapist: v }),
            ["Unassigned", ...therapists],
            "All permitted therapists",
            "sm:w-52",
          )}
          {pick(
            "Funding management",
            d.management,
            (v) => patch({ management: v as ReportFilters["management"] }),
            managementModes,
            "All funding",
          )}
          {field(
            "Group by",
            <Select
              aria-label="Group by"
              className="h-10"
              value={d.grain}
              onChange={(e) => patch({ grain: e.target.value as ReportFilters["grain"] })}
            >
              {timeGrains.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>,
            "sm:w-36",
          )}
        </div>
      )}
      {err && (
        <p role="alert" className="mt-3 text-caption font-medium text-over">
          {err} Apply is blocked until the dates are fixed.
        </p>
      )}
      {!err && dirty && (
        <p className="mt-3 text-caption text-ink-500">
          Changes aren&apos;t applied yet. Press Apply to update every figure.
        </p>
      )}
    </section>
  );
}

export function ScopeLine({ f, hub }: { f: ReportFilters; hub: ReportsHubDto }) {
  const time = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    hour: "numeric",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  }).format(new Date(hub.freshness));
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-500">
      {filterSummary(f).map((s) => (
        <span key={s} className="rounded-tag border border-border px-1.5 py-0.5">
          {s}
        </span>
      ))}
      <span>
        Australia/Brisbane business dates · data as of {time} · every card and report on this page
        uses these filters; snapshot measures read the state at the range end
      </span>
    </p>
  );
}

/* ------------------------------------------------------------------ KPI card (section 4) */

export function Kpi({
  r,
  onDrill,
  icon,
}: {
  r: MetricResult;
  onDrill?: () => void;
  icon?: LucideIcon;
}) {
  const [open, setOpen] = useState(false);
  // The page summary keeps a tile to its number, its change and its meaning.
  const compact = useSection().kind === "summary";
  const change = changeBetween(r.value, r.previous?.value ?? null, {
    percentFigure: r.def.unit === "%",
    higherIsBetter: r.def.better ? r.def.better === "up" : null,
  });
  return (
    <KpiCard
      label={r.def.label}
      icon={icon}
      tone={r.incomplete ? "watch" : "accent"}
      value={formatValue(r.value, r.def.unit)}
      unit={r.value !== null && r.def.unit !== "AUD" && r.def.unit !== "%" ? r.def.unit : undefined}
      muted={r.value === null}
      change={change}
      compare={
        r.previous && r.previous.value !== null
          ? `vs previous period (${formatValue(r.previous.value, r.def.unit)})`
          : r.compareNote
            ? `Comparison N/A · ${r.compareNote}`
            : undefined
      }
      aside={
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`How ${r.def.label} is calculated`}
          className="cursor-pointer rounded-tag p-0.5 text-ink-500 hover:text-accent"
        >
          <Info className="size-3.5" aria-hidden="true" />
        </button>
      }
      note={
        (r.sample !== undefined ||
          (r.denominator !== undefined && r.def.unit === "%") ||
          !!r.incomplete ||
          (r.value === null && r.note)) && (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {r.sample !== undefined && (
              <span>
                n = {r.sample}
                {r.sample < 5 ? " · small sample" : ""}
              </span>
            )}
            {r.denominator !== undefined && r.def.unit === "%" && (
              <span>
                {r.numerator} of {r.denominator}
              </span>
            )}
            {!!r.incomplete && <Tag tone="watch">Data incomplete: {r.incomplete}</Tag>}
            {r.value === null && r.note && <span>{r.note}</span>}
          </span>
        )
      }
      footer={
        <>
          {open && (
            <div className="mt-3 rounded-control bg-sunken p-3 text-caption text-ink-700">
              <p>
                <b className="font-semibold">Definition.</b> {r.def.definition}
              </p>
              <p className="mt-1">
                <b className="font-semibold">Unit.</b> {r.def.unit} ·{" "}
                <b className="font-semibold">Date basis.</b> {r.def.basis}
              </p>
              <p className="mt-1">
                <b className="font-semibold">Limits.</b> {r.def.limit}
              </p>
              {r.def.unit === "AUD" && r.note && <p className="mt-1">{r.note}</p>}
            </div>
          )}
          {!compact && (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
              <span className="rounded-tag border border-border-strong px-1.5 text-label font-semibold tracking-wide text-ink-500 uppercase">
                {r.def.basis}
              </span>
              <span className="flex items-center gap-3">
                {onDrill && (
                  <button
                    type="button"
                    onClick={onDrill}
                    className="cursor-pointer text-caption font-semibold text-accent hover:underline"
                  >
                    Drill down
                  </button>
                )}
                <Link
                  href={r.def.drill.href}
                  className="text-caption font-semibold text-accent hover:underline"
                  title={`Open ${r.def.drill.module}`}
                >
                  {r.def.drill.module}
                </Link>
              </span>
            </div>
          )}
        </>
      }
    />
  );
}

export function KpiGrid({ children }: { children: ReactNode }) {
  const s = useSection();
  if (s.kind === "table") return null;
  const tiles =
    s.kind === "summary" ? Children.toArray(children).slice(0, SUMMARY_TILES) : children;
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{tiles}</div>;
}

/* ------------------------------------------------------------------ cards and tables */

export function Card({
  title,
  sub,
  icon,
  action,
  children,
  flush,
}: {
  title: ReactNode;
  sub?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  flush?: boolean;
}) {
  return (
    <ReportCard title={title} sub={sub} icon={icon} action={action} flush={flush}>
      {children}
    </ReportCard>
  );
}

const fmt = (v: Row[string], kind: Column["kind"]) => {
  if (v === null || v === undefined || v === "") return "—";
  if (kind === "money" && typeof v === "number") return formatValue(v, "AUD");
  if (kind === "pct" && typeof v === "number") return `${v.toFixed(1)}%`;
  if (kind === "date" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v))
    return new Intl.DateTimeFormat("en-AU", {
      day: "numeric",
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    }).format(new Date(`${v.slice(0, 10)}T00:00:00Z`));
  return String(v);
};

/** A catalogue report (section 5). In the full-report dialog only the chosen table shows. */
export function ReportTable(props: Parameters<typeof ReportTableBody>[0]) {
  const s = useSection();
  if (s.kind === "summary" || s.kind === "measures") return null;
  if (s.kind === "table" && s.id !== props.id) return null;
  return <ReportTableBody {...props} />;
}

/** A catalogue report (section 5): sortable, row limit, permission-checked, export and drilldown. */
function ReportTableBody({
  c,
  id,
  extra,
  rows: given,
  statusOptions,
  rowAction,
}: {
  c: Ctx;
  id: string;
  extra?: ReactNode;
  rows?: Row[];
  statusOptions?: string[];
  rowAction?: { label: string; run: (r: Row) => void };
}) {
  const def = reportById.get(id) as ReportDef;
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const run = useMemo(
    () =>
      given
        ? { allowed: true as const, rows: given }
        : runReport(
            def,
            c.facts,
            c.f,
            { today: c.hub.today, now: c.hub.now },
            c.names,
            c.hub.scope,
          ),
    [def, c, given],
  );
  const rows = run.allowed ? run.rows : [];
  const numeric = (k: Column["kind"]) => k === "number" || k === "money" || k === "pct";
  // Aggregate reports get a Total row; adding up a list of records would mean nothing.
  const totals = !def.detail && rows.length > 1;
  const columns: DataColumn<Row>[] = def.columns.map((col, i) => {
    const sum =
      totals && (col.kind === "number" || col.kind === "money")
        ? columnTotal(rows.filter((r) => !r._suppressed).map((r) => r[col.key]))
        : null;
    return {
      key: col.key,
      label: col.label,
      align: numeric(col.kind) ? "right" : "left",
      priority: i < 3 ? 1 : i < 6 ? 2 : 3,
      sort: (r) => r[col.key] ?? null,
      total: totals ? (sum === null ? "" : fmt(sum, col.kind)) : undefined,
      className: cn(col.kind === "id" && "font-mono text-caption", i === 0 && "font-semibold"),
      render: (r) =>
        r._suppressed && numeric(col.kind) ? (
          <span className="text-caption text-ink-500">Suppressed</span>
        ) : col.kind === "pct" && typeof r[col.key] === "number" ? (
          <RatePill value={r[col.key] as number} />
        ) : (
          <>
            {fmt(r[col.key] ?? null, col.kind)}
            {r._suppressed && i === 0 && (
              <span className="ml-2 text-caption font-normal text-ink-500">
                (fewer than 3 records)
              </span>
            )}
          </>
        ),
    };
  });
  const hasTrailing = Boolean(rowAction) || rows.some((r) => typeof r._href === "string");
  return (
    <Card
      title={def.title}
      sub={`${def.grain} · unit: ${def.unit} · date basis: ${def.basis}`}
      flush
      action={
        <>
          {extra}
          {statusOptions && (
            <div className="w-40">
              <Select
                aria-label="Status"
                className="h-9"
                value={c.f.status}
                onChange={(e) => c.setF({ status: e.target.value })}
              >
                <option value="">All statuses</option>
                {statusOptions.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </div>
          )}
          {!c.readOnly && (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSaving(true)}
                disabled={!run.allowed}
              >
                <Save className="size-3.5" aria-hidden="true" /> Save view
              </Button>
              <Button size="sm" onClick={() => setExporting(true)}>
                <Download className="size-3.5" aria-hidden="true" /> Download
              </Button>
            </>
          )}
        </>
      }
    >
      {!run.allowed ? (
        <p className="px-5 pb-5 text-small text-ink-700">{run.reason}</p>
      ) : !rows.length ? (
        <div className="mx-5 mb-5 rounded-card border border-dashed border-border-strong px-6 py-8 text-center">
          <p className="text-small font-semibold text-ink-900">No matching records</p>
          <p className="mt-1 text-small text-ink-700">
            Nothing in this report matches the filters. Filters are kept; no sample rows are added.
          </p>
          <div className="mt-3">
            <Button size="sm" variant="secondary" onClick={() => c.setF(blankFilters(c.hub.today))}>
              Reset filters
            </Button>
          </div>
        </div>
      ) : (
        <DataTable
          label={def.title}
          rows={rows}
          columns={columns}
          rowKey={(r, i) => `${String(r._key ?? "")}-${i}`}
          searchText={(r) =>
            def.columns
              .map((col) => r[col.key])
              .filter((v) => v !== null && v !== undefined)
              .join(" ")
          }
          searchPlaceholder={`Search ${def.title.toLowerCase()}…`}
          toolbar={
            <Link href={def.drill} className="text-small font-semibold text-accent hover:underline">
              Open owning module
            </Link>
          }
          trailing={
            hasTrailing
              ? (r) => (
                  <>
                    {rowAction && (
                      <button
                        type="button"
                        onClick={() => rowAction.run(r)}
                        className="mr-3 cursor-pointer text-caption font-semibold text-accent hover:underline"
                      >
                        {rowAction.label}
                      </button>
                    )}
                    {typeof r._href === "string" && (
                      <Link
                        href={r._href}
                        className="inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline"
                      >
                        Open <ExternalLink className="size-3" aria-hidden="true" />
                      </Link>
                    )}
                  </>
                )
              : undefined
          }
          pageSizes={[10, 25, 50, 100, 250]}
          initialPageSize={25}
        />
      )}
      {exporting && <ExportSheet c={c} reportId={def.id} onClose={() => setExporting(false)} />}
      {saving && (
        <SaveViewSheet c={c} reportId={def.id} spec={null} onClose={() => setSaving(false)} />
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ export (section 7) */

export function ExportSheet({
  c,
  reportId,
  spec,
  viewId,
  onClose,
}: {
  c: Ctx;
  reportId: string | null;
  spec?: BuilderSpec | null;
  viewId?: string | null;
  onClose: () => void;
}) {
  const def = reportId ? reportById.get(reportId) : undefined;
  const domain = def?.domain ?? spec?.category ?? "";
  const detailOk = (c.hub.scope.detail as string[]).includes(domain);
  const allowed = exportContents.filter((x) =>
    x === "Permitted detail rows"
      ? detailOk && (!def || def.detail || spec)
      : x === "Aggregate with chart data"
        ? !def?.detail
        : true,
  );
  const [format, setFormat] = useState<ExportFormat>("CSV");
  const [contents, setContents] = useState<ExportContents>(
    allowed.includes("Permitted detail rows")
      ? "Permitted detail rows"
      : (allowed[allowed.length - 1] ?? "Summary only"),
  );
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; ref: string; duplicate: boolean } | null>(null);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api<{ id: string; ref: string; duplicate: boolean }>("/api/care/reports", {
        body: {
          type: "export",
          export: {
            reportId: spec ? null : reportId,
            viewId: viewId ?? null,
            spec: spec ?? null,
            filters: c.f,
            format,
            contents,
          },
        },
      });
      setDone(res);
      toast(res.duplicate ? `Same export as ${res.ref}` : `Export ${res.ref} ready`, {
        tone: "success",
        detail: res.duplicate
          ? "The identical request was already generated, so no second run was made."
          : "Logged in export history.",
      });
      c.reload();
    } catch (e) {
      toast("Couldn't export", { tone: "error", detail: e instanceof Error ? e.message : "" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      above
      title={`Download ${def ? def.title : spec?.name || "custom report"}`}
      description="Mock download from the prototype. It uses the filters on screen and only the fields your role can see."
      onClose={onClose}
      footer={
        done ? (
          <a
            href={`/api/care/reports/exports/${done.id}?format=${encodeURIComponent(format)}`}
            target={format === "PDF summary" ? "_blank" : undefined}
            rel="noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-control border border-accent-fill bg-accent-fill px-4 text-small font-semibold text-on-accent hover:bg-accent-fill-hover"
          >
            <Download className="size-4" aria-hidden="true" /> Download {done.ref}
          </a>
        ) : (
          <Button variant="primary" onClick={go} disabled={busy}>
            {busy ? "Preparing…" : "Prepare download"}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Format">
          <div role="radiogroup" className="flex flex-wrap gap-2">
            {exportFormats.map((x) => (
              <button
                key={formatLabel(x)}
                type="button"
                role="radio"
                aria-checked={format === x}
                onClick={() => setFormat(x)}
                className={cn(
                  "h-9 cursor-pointer rounded-control border px-3 text-small",
                  format === x
                    ? "border-accent bg-accent-tint font-semibold text-accent"
                    : "border-border-strong text-ink-700",
                )}
              >
                {x}
              </button>
            ))}
          </div>
        </Field>
        <Field
          label="Contents"
          hint={
            detailOk
              ? undefined
              : "Record detail is hidden: your role sees aggregate figures for this area."
          }
        >
          <div role="radiogroup" className="flex flex-col gap-2">
            {allowed.map((x) => (
              <button
                key={x}
                type="button"
                role="radio"
                aria-checked={contents === x}
                onClick={() => setContents(x)}
                className={cn(
                  "cursor-pointer rounded-control border px-3 py-2 text-left text-small",
                  contents === x
                    ? "border-accent bg-accent-tint font-semibold text-accent"
                    : "border-border-strong text-ink-700",
                )}
              >
                {x}
              </button>
            ))}
          </div>
        </Field>
        <div className="rounded-control bg-sunken p-3 text-caption text-ink-700">
          <p className="label-caps text-ink-500">Included with the file</p>
          <ul className="mt-1 list-disc pl-4">
            <li>Report ID and title, who generated it and when (Brisbane time)</li>
            <li>Filters: {filterSummary(c.f).join(" · ")}</li>
            <li>Unit, date basis and data freshness</li>
          </ul>
          <p className="mt-2">
            The export is a snapshot. The download link expires in 7 days, checks your rights each
            time it opens, and every download is audited.
          </p>
        </div>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ save view (section 6) */

export function SaveViewSheet({
  c,
  reportId,
  spec,
  onClose,
  existing,
}: {
  c: Ctx;
  reportId: string | null;
  spec: BuilderSpec | null;
  onClose: () => void;
  existing?: { id: string; name: string; description: string; scope: ShareScope };
}) {
  const def = reportId ? reportById.get(reportId) : undefined;
  const [name, setName] = useState(
    existing?.name ?? spec?.name ?? (def ? `${def.title} (${c.f.preset.toLowerCase()})` : ""),
  );
  const [description, setDescription] = useState(existing?.description ?? spec?.description ?? "");
  const [scope, setScope] = useState<ShareScope>(existing?.scope ?? "Private");
  const [overwrite, setOverwrite] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setError("");
    try {
      await api("/api/care/reports", {
        body: {
          type: "view",
          view: {
            id: existing?.id,
            name,
            description,
            scope,
            reportId,
            spec: spec ? { ...spec, name, description } : null,
            filters: c.f,
            overwrite,
          },
        },
      });
      toast("View saved", { tone: "success", detail: `${name} · ${scope}` });
      c.reload();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save");
    }
  };
  return (
    <Sheet
      above
      title={existing ? "Edit saved view" : "Save view"}
      description="Saves the report with the filters on screen."
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={save}>
          Save view
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {error && (
          <p
            role="alert"
            className="rounded-control border border-over bg-over-bg p-3 text-small text-over"
          >
            {error}
          </p>
        )}
        <Field label="Report name" hint="3 to 80 characters, unique among your views">
          <input
            className={inputClass}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Description (optional)" hint={`${description.length}/500`}>
          <textarea
            className={cn(inputClass, "h-20 py-2")}
            value={description}
            maxLength={500}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field
          label="Who can see it"
          hint="Team and organisation sharing depend on your role. Private views are never listed for anyone else."
        >
          <div role="radiogroup" className="flex flex-wrap gap-2">
            {shareScopes.map((x) => {
              const ok = c.hub.scope.share.includes(x);
              return (
                <button
                  key={x}
                  type="button"
                  role="radio"
                  aria-checked={scope === x}
                  disabled={!ok}
                  onClick={() => setScope(x)}
                  className={cn(
                    "h-9 cursor-pointer rounded-control border px-3 text-small disabled:cursor-not-allowed disabled:opacity-50",
                    scope === x
                      ? "border-accent bg-accent-tint font-semibold text-accent"
                      : "border-border-strong text-ink-700",
                  )}
                >
                  {x}
                </button>
              );
            })}
          </div>
        </Field>
        <label className="flex items-center gap-2 text-small text-ink-700">
          <input
            type="checkbox"
            checked={overwrite}
            onChange={(e) => setOverwrite(e.target.checked)}
          />{" "}
          Overwrite my view with the same name
        </label>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ drilldown (AT-08, AT-46) */

export type Drill = {
  title: string;
  reportId: string;
  filter?: (r: Row) => boolean;
  href: string;
  module: string;
  /** A permission-safe list built on screen instead of a catalogue report. */
  rows?: Row[];
  columns?: Column[];
};

export function DrillSheet({ c, d, onClose }: { c: Ctx; d: Drill; onClose: () => void }) {
  const base = reportById.get(d.reportId) as ReportDef;
  const def = d.columns ? { ...base, columns: d.columns } : base;
  const run = d.rows
    ? { allowed: true as const, rows: d.rows }
    : runReport(def, c.facts, c.f, { today: c.hub.today, now: c.hub.now }, c.names, c.hub.scope);
  const rows = run.allowed ? run.rows.filter(d.filter ?? (() => true)) : [];
  const q = new URLSearchParams({
    from: c.f.from,
    to: c.f.to,
    ...(c.f.discipline ? { discipline: c.f.discipline } : {}),
    ...(c.f.support ? { support: c.f.support } : {}),
    source: "reports",
  });
  return (
    <Sheet
      above
      title={d.title}
      description={`Same filters as the report: ${filterSummary(c.f).join(" · ")}`}
      onClose={onClose}
      footer={
        <Link
          href={`${d.href}${d.href.includes("?") ? "&" : "?"}${q}`}
          className="inline-flex h-10 items-center gap-2 rounded-control border border-border-strong px-4 text-small font-semibold text-ink-900 hover:bg-sunken"
        >
          Open in {d.module} <ExternalLink className="size-3.5" aria-hidden="true" />
        </Link>
      }
    >
      {!run.allowed ? (
        <p className="text-small text-ink-700">{run.reason}</p>
      ) : !rows.length ? (
        <p className="text-small text-ink-700">No records in this cohort.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {rows.slice(0, 200).map((r, i) => (
            <li key={i} className="flex items-start gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-small font-semibold text-ink-900">
                  {String(r[def.columns[0]?.key ?? ""] ?? "—")}
                </p>
                <p className="text-caption text-ink-500">
                  {def.columns
                    .slice(1, 5)
                    .map((col) => `${col.label}: ${fmt(r[col.key] ?? null, col.kind)}`)
                    .join(" · ")}
                </p>
              </div>
              {typeof r._href === "string" && (
                <Link
                  href={r._href}
                  className="text-caption font-semibold text-accent hover:underline"
                >
                  Open
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-caption text-ink-500">
        Back returns to Reports with the same filters and tab.
      </p>
    </Sheet>
  );
}

export function NA({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-control border border-dashed border-border-strong px-3 py-2 text-caption text-ink-500">
      {children}
    </p>
  );
}
