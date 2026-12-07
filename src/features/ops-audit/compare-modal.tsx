"use client";

import {
  CalendarCheck,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  ClipboardList,
  FileSignature,
  FileText,
  HeartPulse,
  IdCard,
  Inbox,
  Landmark,
  ListTodo,
  Medal,
  MessagesSquare,
  NotebookPen,
  Shapes,
  Stethoscope,
  Target,
  TrendingDown,
  UserPlus,
  UserX,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { DonutChart } from "@/components/charts/donut-chart";
import { colour as chartColour } from "@/components/charts/chart-kit";
import { cn } from "@/lib/cn";
import {
  comparison,
  spotlight,
  verdictOf,
  verdicts,
  type Figure,
  type FigureGroup,
  type FigureLook,
  type Verdict,
} from "@/lib/ops-audit/compare";
import type {
  OperationalReport as Report,
  OpsModule,
  OpsStaffChange,
  OpsTotals,
} from "@/lib/ops-audit/operational";
import { DateRangePicker } from "../live/date-range-picker";
import { IconTile, PLACE_LOOK } from "./bits";

export type Range = { from: string; to: string };
export type CompareMode = "before" | "week" | "month" | "custom";

const iso = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

const shiftDays = (day: string, n: number) =>
  new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** The same date a month earlier (31 Mar becomes 28 or 29 Feb). */
const monthBefore = (day: string) => {
  const [y = 2026, m = 1, d = 1] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  return iso(y, m - 2, Math.min(d, last));
};

export const COMPARE_OPTIONS: { id: Exclude<CompareMode, "custom">; label: string }[] = [
  { id: "before", label: "Just before" },
  { id: "week", label: "Last week" },
  { id: "month", label: "Last month" },
];

/** The dates each comparison choice works out to; null means the days just before. */
export function compareRange(mode: CompareMode, range: Range, custom: Range | null): Range | null {
  if (mode === "week") return { from: shiftDays(range.from, -7), to: shiftDays(range.to, -7) };
  if (mode === "month") return { from: monthBefore(range.from), to: monthBefore(range.to) };
  if (mode === "custom") return custom;
  return null;
}

export const MODULE_LOOK: Record<OpsModule["id"], { icon: LucideIcon; tone: string }> = {
  referrals: { icon: Inbox, tone: "bg-kind-teal/12 text-kind-teal" },
  patients: { icon: HeartPulse, tone: "bg-kind-violet/12 text-kind-violet" },
  visits: { icon: CalendarCheck, tone: "bg-accent-tint text-accent" },
  notes: { icon: NotebookPen, tone: "bg-kind-orange/12 text-kind-orange" },
  assessments: { icon: ClipboardList, tone: "bg-kind-blue/12 text-kind-blue" },
  plans: { icon: Target, tone: "bg-healthy-bg text-healthy" },
  progress: { icon: FileText, tone: "bg-available-bg text-available" },
  funding: { icon: Landmark, tone: "bg-kind-teal/12 text-kind-teal" },
  billing: { icon: Wallet, tone: "bg-watch-bg text-watch" },
  staff: { icon: IdCard, tone: "bg-kind-blue/12 text-kind-blue" },
  tasks: { icon: ListTodo, tone: "bg-kind-violet/12 text-kind-violet" },
  comms: { icon: MessagesSquare, tone: "bg-kind-orange/12 text-kind-orange" },
};

const HEADLINE: {
  key: keyof OpsTotals;
  label: string;
  icon: LucideIcon;
  tone: string;
  upIsBad?: boolean;
}[] = [
  {
    key: "visits",
    label: "Visits planned",
    icon: CalendarClock,
    tone: "bg-accent-tint text-accent",
  },
  { key: "done", label: "Sessions done", icon: CheckCircle2, tone: "bg-healthy-bg text-healthy" },
  {
    key: "cancelled",
    label: "Cancelled",
    icon: CalendarX2,
    tone: "bg-over-bg text-over",
    upIsBad: true,
  },
  {
    key: "didNotAttend",
    label: "Did not attend",
    icon: UserX,
    tone: "bg-watch-bg text-watch",
    upIsBad: true,
  },
  {
    key: "newPatients",
    label: "New patients",
    icon: UserPlus,
    tone: "bg-kind-teal/12 text-kind-teal",
  },
  {
    key: "patientsSeen",
    label: "Patients seen",
    icon: HeartPulse,
    tone: "bg-kind-violet/12 text-kind-violet",
  },
  {
    key: "therapistsWorking",
    label: "Therapists working",
    icon: Stethoscope,
    tone: "bg-kind-blue/12 text-kind-blue",
  },
  {
    key: "notesSigned",
    label: "Notes signed",
    icon: FileSignature,
    tone: "bg-kind-orange/12 text-kind-orange",
  },
];

/** One figure, counted for both periods, with the icon it shows with. */
type Item = Figure & { icon: LucideIcon; tone: string };

const PURPOSE_TONE = "bg-kind-blue/12 text-kind-blue";

/** The icon and colour for a figure, from where it comes from. */
function lookOf(look: FigureLook): { icon: LucideIcon; tone: string } {
  if (look.kind === "total") {
    const h = HEADLINE.find((x) => x.key === look.key);
    return h ?? { icon: CalendarClock, tone: "bg-sunken text-ink-700" };
  }
  if (look.kind === "place") return PLACE_LOOK[look.place];
  if (look.kind === "purpose")
    return { icon: ClipboardList, tone: look.missing ? "bg-sunken text-ink-500" : PURPOSE_TONE };
  if (look.kind === "therapy") return { icon: Shapes, tone: "bg-kind-violet/12 text-kind-violet" };
  return MODULE_LOOK[look.id];
}

export const toItem = (f: Figure): Item => ({ ...f, ...lookOf(f.look) });

const toGroups = (groups: FigureGroup[]): ItemGroup[] =>
  groups.map((g) => ({
    title: g.title,
    ...(g.module ? MODULE_LOOK[g.module] : {}),
    items: g.items.map(toItem),
  }));

type ItemGroup = { title?: string; icon?: LucideIcon; tone?: string; items: Item[] };

const moneyFmt = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});
const show = (n: number, money?: boolean) => (money ? moneyFmt.format(n) : String(n));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const VERDICT_TONE: Record<Verdict, string> = {
  good: "bg-healthy-bg text-healthy",
  bad: "bg-over-bg text-over",
  same: "bg-sunken text-ink-500",
};

/** "+3" in green or red, or "Same". */
function Diff({
  before,
  after,
  upIsBad,
  money,
}: {
  before: number;
  after: number;
  upIsBad?: boolean;
  money?: boolean;
}) {
  const d = after - before;
  return (
    <span
      className={cn(
        "inline-flex h-6 min-w-14 items-center justify-center rounded-full px-2.5 text-caption font-semibold tabular-nums",
        VERDICT_TONE[verdictOf(before, after, upIsBad)],
      )}
    >
      {d === 0 ? "Same" : `${d > 0 ? "+" : "−"}${show(Math.abs(d), money)}`}
    </span>
  );
}

/** After-side figures in green when things got better and red when they got worse. */
const VALUE_TONE: Record<Verdict, string> = {
  good: "text-healthy",
  bad: "text-over",
  same: "text-ink-900",
};

const BAR_TONE: Record<Verdict, string> = {
  good: "bg-healthy-dot",
  bad: "bg-over-dot",
  same: "bg-accent-fill",
};

/* The comparison grid: label | before (grows left from the line) | after (grows right) | change. */
const ROW = "grid grid-cols-[minmax(11rem,15rem)_minmax(0,1fr)_minmax(0,1fr)_5.5rem] items-center";
const BEFORE_CELL = "border-r-2 border-border-strong";

const barWidth = (value: number, max: number) =>
  max > 0 ? Math.max(value > 0 ? 3 : 0, Math.round((value / max) * 100)) : 0;

/** One figure as a butterfly row: before to the left of the centre line, after to the right. */
function CompareRow({ item, max }: { item: Item; max: number }) {
  return (
    <div
      className={cn(
        ROW,
        "group min-h-12 border-t border-border transition-colors duration-(--duration-fast) hover:bg-sunken/60",
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5 py-2 pr-3 pl-5">
        <IconTile icon={item.icon} tone={item.tone} size="sm" />
        <span className="truncate text-small font-medium text-ink-900" title={item.label}>
          {item.label}
        </span>
      </span>
      <span className={cn("flex h-full items-center gap-3 pr-4 pl-3", BEFORE_CELL)}>
        <span className="w-14 flex-none text-left text-body text-ink-700 tabular-nums">
          {show(item.before, item.money)}
        </span>
        <span className="flex h-2.5 flex-1 justify-end">
          <span
            className="h-full rounded-full bg-ink-400/70 transition-[width] duration-(--duration-sheet) ease-(--ease-out) motion-reduce:transition-none"
            style={{ width: `${barWidth(item.before, max)}%` }}
          />
        </span>
      </span>
      <span className="flex h-full items-center gap-3 pr-3 pl-4">
        <span className="flex h-2.5 flex-1">
          <span
            className={cn(
              "h-full rounded-full transition-[width] duration-(--duration-sheet) ease-(--ease-out) motion-reduce:transition-none",
              BAR_TONE[verdictOf(item.before, item.after, item.upIsBad)],
            )}
            style={{ width: `${barWidth(item.after, max)}%` }}
          />
        </span>
        <span
          className={cn(
            "w-14 flex-none text-right text-body font-semibold tabular-nums",
            VALUE_TONE[verdictOf(item.before, item.after, item.upIsBad)],
          )}
        >
          {show(item.after, item.money)}
        </span>
      </span>
      <span className="flex justify-end pr-5">
        <Diff before={item.before} after={item.after} upIsBad={item.upIsBad} money={item.money} />
      </span>
    </div>
  );
}

/** Small "3 better · 1 worse" tags for a card header. */
function Tally({ items }: { items: Item[] }) {
  let good = 0;
  let bad = 0;
  for (const i of items) {
    const v = verdictOf(i.before, i.after, i.upIsBad);
    if (v === "good") good += 1;
    if (v === "bad") bad += 1;
  }
  return (
    <span className="flex flex-wrap items-center justify-end gap-1.5">
      {good > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-tag bg-healthy-bg px-2 py-0.5 text-caption font-semibold text-healthy">
          <i aria-hidden="true" className="size-1.5 rounded-full bg-healthy-dot" />
          {good} better
        </span>
      )}
      {bad > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-tag bg-over-bg px-2 py-0.5 text-caption font-semibold text-over">
          <i aria-hidden="true" className="size-1.5 rounded-full bg-over-dot" />
          {bad} worse
        </span>
      )}
      {good === 0 && bad === 0 && (
        <span className="rounded-tag bg-sunken px-2 py-0.5 text-caption font-semibold text-ink-500">
          No change
        </span>
      )}
    </span>
  );
}

/** One section of the comparison as a single card of butterfly rows. */
export function CompareCard({
  title,
  hint,
  icon,
  tone,
  groups,
  report,
  action,
  children,
}: {
  title: string;
  hint: string;
  icon: LucideIcon;
  tone: string;
  groups: FigureGroup[];
  report: Report;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const rows = toGroups(groups);
  const items = rows.flatMap((g) => g.items);
  return (
    <section
      aria-label={title}
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile icon={icon} tone={tone} size="md" />
          <div className="min-w-0">
            <h3 className="text-section text-ink-900">{title}</h3>
            <p className="text-caption text-ink-500">{hint}</p>
          </div>
        </div>
        <span className="flex flex-wrap items-center justify-end gap-3">
          <Tally items={items} />
          {action}
        </span>
      </header>
      <div className={cn(ROW, "border-t border-border bg-sunken label-caps")}>
        <span className="py-2 pl-5 text-ink-500">What</span>
        <span className={cn("py-2 pr-4 pl-3 text-ink-500", BEFORE_CELL)}>
          Before · {report.before.label}
        </span>
        <span className="py-2 pr-3 pl-4 text-right text-accent">After · {report.label}</span>
        <span className="py-2 pr-5 text-right text-ink-500">Change</span>
      </div>
      {rows.map((g, gi) => {
        const max = Math.max(0, ...g.items.flatMap((x) => [x.before, x.after]));
        return (
          <Fragment key={g.title ?? gi}>
            {g.title && (
              <div className={cn(ROW, "border-t border-border bg-canvas")}>
                <span className="flex items-center gap-2 py-2 pl-5 label-caps text-ink-700">
                  {g.icon && g.tone && <IconTile icon={g.icon} tone={g.tone} size="sm" />}
                  {g.title}
                </span>
                <span className={cn("h-full", BEFORE_CELL)} />
                <span />
                <span />
              </div>
            )}
            {g.items.length === 0 ? (
              <div className={cn(ROW, "min-h-12 border-t border-border")}>
                <span className="py-3 pl-5 text-small text-ink-500">Nothing recorded</span>
                <span className={cn("h-full", BEFORE_CELL)} />
                <span />
                <span />
              </div>
            ) : (
              g.items.map((i) => <CompareRow key={i.key} item={i} max={max} />)
            )}
          </Fragment>
        );
      })}
      {children && <div className="border-t border-border p-5">{children}</div>}
    </section>
  );
}

/** The one person or therapy that led a period. */
type Leader = { name: string; detail: string; figure: string } | null;

function LeaderHalf({
  leader,
  side,
  empty,
}: {
  leader: Leader;
  side: "before" | "after";
  empty: string;
}) {
  const after = side === "after";
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 px-5 py-4", after ? "bg-accent-tint/50" : "")}>
      <span className={cn("label-caps", after ? "text-accent" : "text-ink-500")}>
        {after ? "After" : "Before"}
      </span>
      {leader ? (
        <>
          <span className="truncate text-section text-ink-900" title={leader.name}>
            {leader.name}
          </span>
          <span className="truncate text-caption text-ink-500">{leader.detail}</span>
          <span
            className={cn(
              "mt-1.5 w-fit rounded-full px-2.5 py-0.5 text-caption font-semibold tabular-nums",
              after ? "bg-accent-fill text-on-accent" : "bg-sunken text-ink-700",
            )}
          >
            {leader.figure}
          </span>
        </>
      ) : (
        <span className="text-small text-ink-500">{empty}</span>
      )}
    </div>
  );
}

function LeaderTile({
  title,
  icon,
  tone,
  before,
  after,
  empty,
}: {
  title: string;
  icon: LucideIcon;
  tone: string;
  before: Leader;
  after: Leader;
  empty: string;
}) {
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-surface">
      <div className="flex items-center gap-3 border-b border-border px-5 py-3.5">
        <IconTile icon={icon} tone={tone} size="md" />
        <h3 className="text-section text-ink-900">{title}</h3>
      </div>
      <div className="grid flex-1 grid-cols-2">
        <div className={BEFORE_CELL}>
          <LeaderHalf leader={before} side="before" empty={empty} />
        </div>
        <LeaderHalf leader={after} side="after" empty={empty} />
      </div>
    </div>
  );
}

function Spotlight({ kind, row }: { kind: "top" | "drop"; row: OpsStaffChange | undefined }) {
  const top = kind === "top";
  const d = row ? row.done - row.beforeDone : 0;
  return (
    <div className="flex min-w-0 items-center gap-4 rounded-card border border-border bg-surface px-5 py-4">
      <IconTile
        icon={top ? Medal : TrendingDown}
        tone={top ? "bg-healthy-bg text-healthy" : "bg-over-bg text-over"}
        size="lg"
      />
      <div className="min-w-0 flex-1">
        <p className={cn("label-caps", top ? "text-healthy" : "text-over")}>
          {top ? "Did the most work" : d < 0 ? "Went down the most" : "Least progress"}
        </p>
        <p className="truncate text-section text-ink-900">{row?.name ?? "No one yet"}</p>
        <p className="truncate text-caption text-ink-500">
          {row
            ? `${row.therapy} · sessions done ${row.beforeDone} → ${row.done}`
            : "No therapist worked in either period"}
        </p>
      </div>
      {row && <Diff before={row.beforeDone} after={row.done} />}
    </div>
  );
}

const VERDICT_LOOK: Record<Verdict, { label: string; bar: string; text: string; chart: string }> = {
  good: {
    label: "Better",
    bar: "bg-healthy-dot",
    text: "text-healthy",
    chart: chartColour.healthy,
  },
  bad: { label: "Worse", bar: "bg-over-dot", text: "text-over", chart: chartColour.over },
  same: { label: "Same", bar: "bg-ink-400", text: "text-ink-500", chart: chartColour.stone },
};

/** One coloured part of the better/worse bar; hovering or focusing it lists the figures in it. */
function VerdictSegment({
  verdict,
  items,
  total,
  first,
  last,
}: {
  verdict: Verdict;
  items: Figure[];
  total: number;
  first: boolean;
  last: boolean;
}) {
  const look = VERDICT_LOOK[verdict];
  const shown = items.slice(0, 9);
  return (
    <span
      tabIndex={0}
      aria-label={`${look.label}: ${plural(items.length, "figure")}`}
      className="group relative h-full outline-none"
      style={{ width: `${(items.length / total) * 100}%` }}
    >
      <span
        className={cn(
          "block h-full transition-[filter] duration-(--duration-fast) group-hover:brightness-110 group-focus-visible:ring-2 group-focus-visible:ring-accent",
          look.bar,
          first && "rounded-l-full",
          last && "rounded-r-full",
        )}
      />
      <span
        role="tooltip"
        className="pointer-events-none invisible absolute top-full left-1/2 z-30 mt-2.5 w-80 -translate-x-1/2 rounded-card border border-border bg-raised p-3.5 opacity-0 shadow-overlay transition-opacity duration-(--duration-fast) group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100"
      >
        <span className="mb-2 flex items-center justify-between gap-2">
          <span className={cn("flex items-center gap-2 text-small font-semibold", look.text)}>
            <i aria-hidden="true" className={cn("size-2 rounded-full", look.bar)} />
            {look.label}
          </span>
          <span className="text-caption text-ink-500">
            {plural(items.length, "figure")} · {Math.round((items.length / total) * 100)}%
          </span>
        </span>
        <span className="flex flex-col divide-y divide-border">
          {shown.map((i) => (
            <span key={i.key} className="flex items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1 truncate text-caption text-ink-700">{i.label}</span>
              <span className="text-caption text-ink-500 tabular-nums">
                {show(i.before, i.money)} → <b className="text-ink-900">{show(i.after, i.money)}</b>
              </span>
            </span>
          ))}
        </span>
        {items.length > shown.length && (
          <span className="mt-1.5 block text-caption text-ink-500">
            and {items.length - shown.length} more
          </span>
        )}
      </span>
    </span>
  );
}

/** The summary at the top: a ring, one sentence, the better/worse bar, key counts and two people. */
export function Summary({ report, all }: { report: Report; all: Figure[] }) {
  const by = verdicts(all);
  const total = all.length || 1;
  const order = (["good", "bad", "same"] as const).filter((v) => by[v].length > 0);
  const { top, drop } = spotlight(report.staffChange);
  const key = HEADLINE.filter((h) =>
    ["visits", "done", "newPatients", "patientsSeen"].includes(h.key),
  );
  const net = by.good.length - by.bad.length;
  return (
    <section aria-label="Overall summary" className="rounded-card border border-border bg-surface">
      <div className="grid gap-6 px-6 py-6 xl:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1fr)] xl:items-center">
        <div className="flex justify-center xl:border-r xl:border-border xl:pr-6">
          <DonutChart
            label="Figures that got better, worse or stayed the same"
            size={176}
            stacked
            slices={(["good", "bad", "same"] as const).map((v) => ({
              id: v,
              label: VERDICT_LOOK[v].label,
              value: by[v].length,
              colour: VERDICT_LOOK[v].chart,
            }))}
            centre={all.length}
            centreCaption="figures"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="label-caps text-ink-500">Overall summary</p>
              <span
                className={cn(
                  "rounded-tag px-2 py-0.5 text-caption font-semibold",
                  net > 0
                    ? "bg-healthy-bg text-healthy"
                    : net < 0
                      ? "bg-over-bg text-over"
                      : "bg-sunken text-ink-700",
                )}
              >
                {net > 0 ? "Mostly better" : net < 0 ? "Mostly worse" : "Even"}
              </span>
            </div>
            <h3 className="mt-2 type-display text-h1-compact leading-tight text-ink-900">
              {by.good.length} better, {by.bad.length} worse, {by.same.length} the same
            </h3>
            <p className="mt-1.5 text-small text-ink-700">
              {report.label} against {report.before.label}, across {plural(all.length, "figure")}.
              Point at the bar to see each one.
            </p>
          </div>
          <div className="flex h-3 w-full rounded-full bg-sunken">
            {order.map((v, i) => (
              <VerdictSegment
                key={v}
                verdict={v}
                items={by[v]}
                total={total}
                first={i === 0}
                last={i === order.length - 1}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {key.map((h) => (
              <div
                key={h.key}
                className="flex flex-col gap-1.5 rounded-control bg-sunken px-3.5 py-3"
              >
                <span className="flex items-center gap-2">
                  <IconTile icon={h.icon} tone={h.tone} size="sm" />
                  <span className="truncate text-caption font-semibold text-ink-700">
                    {h.label}
                  </span>
                </span>
                <span className="flex items-baseline justify-between gap-2 tabular-nums">
                  <span className="flex items-baseline gap-1.5">
                    <span className="text-small text-ink-500">{report.then[h.key]}</span>
                    <span className="text-caption text-ink-400" aria-label="to">
                      →
                    </span>
                    <span className="type-display text-h2 leading-none text-ink-900">
                      {report.now[h.key]}
                    </span>
                  </span>
                  <Diff before={report.then[h.key]} after={report.now[h.key]} upIsBad={h.upIsBad} />
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3 xl:border-l xl:border-border xl:pl-6">
          <Spotlight kind="top" row={top} />
          <Spotlight kind="drop" row={drop} />
        </div>
      </div>
    </section>
  );
}

/** One side of the comparison at the top: its dates and how to change them. */
function PeriodHalf({
  side,
  label,
  days,
  visits,
  picker,
  children,
}: {
  side: "before" | "after";
  label: string;
  days: number;
  visits: number;
  picker: ReactNode;
  children?: ReactNode;
}) {
  const after = side === "after";
  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3",
        after &&
          "rounded-b-card bg-accent-fill md:flex-row-reverse md:rounded-br-card md:rounded-bl-none md:text-right",
      )}
    >
      <div className="min-w-0">
        <span
          className={cn(
            "flex items-center gap-1.5 label-caps",
            after ? "text-on-accent/80 md:flex-row-reverse" : "text-ink-500",
          )}
        >
          <i
            aria-hidden="true"
            className={cn("size-2 rounded-full", after ? "bg-on-accent" : "bg-ink-400")}
          />
          {after ? "After · new" : "Before · earlier"}
        </span>
        <span className={cn("flex items-baseline gap-2", after && "md:flex-row-reverse")}>
          <span
            className={cn(
              "truncate text-section font-semibold",
              after ? "text-on-accent" : "text-ink-900",
            )}
          >
            {label}
          </span>
          <span
            className={cn("flex-none text-caption", after ? "text-on-accent/80" : "text-ink-500")}
          >
            {plural(days, "day")} · {plural(visits, "visit")}
          </span>
        </span>
      </div>
      <div className="w-44">{picker}</div>
      {children}
    </div>
  );
}

/** The two periods side by side, split by a line: dates on each side and how to change them. */
export function ComparePeriods({
  report,
  range,
  mode,
  today,
  onRange,
  onCompare,
}: {
  report: Report;
  range: Range;
  mode: CompareMode;
  today: string;
  onRange: (r: Range) => void;
  onCompare: (mode: CompareMode, custom: Range | null) => void;
}) {
  const visitChange = report.now.visits - report.then.visits;
  const chip = (on: boolean) =>
    cn(
      "h-7 rounded-full px-2.5 text-caption font-semibold whitespace-nowrap transition-colors duration-(--duration-fast) active:scale-[0.98]",
      on ? "bg-ink-900 text-surface" : "text-ink-700 hover:bg-border",
    );
  return (
    // No overflow clipping here: the date pickers open below the band.
    <div className="relative grid border-t border-border md:grid-cols-2">
      <div className="md:border-r-2 md:border-border-strong">
        <PeriodHalf
          side="before"
          label={report.before.label}
          days={report.before.days}
          visits={report.then.visits}
          picker={
            <DateRangePicker
              id="compare-before"
              variant="field"
              max={today}
              value={{ from: report.before.from, to: report.before.to }}
              onChange={(r) => {
                const from = r.from || report.before.from;
                onCompare("custom", { from, to: r.to || from });
              }}
            />
          }
        >
          <div className="flex rounded-full bg-sunken p-0.5">
            {COMPARE_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={mode === o.id}
                onClick={() => onCompare(o.id, null)}
                className={chip(mode === o.id)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </PeriodHalf>
      </div>
      <PeriodHalf
        side="after"
        label={report.label}
        days={report.days}
        visits={report.now.visits}
        picker={
          <DateRangePicker
            id="compare-after"
            variant="field"
            max={today}
            value={range}
            onChange={(r) => {
              const from = r.from || range.from;
              onRange({ from, to: r.to || from });
            }}
          />
        }
      />
      <span
        className={cn(
          "absolute top-0 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface px-3 py-1 text-caption font-semibold whitespace-nowrap tabular-nums md:block",
          VERDICT_TONE[verdictOf(report.then.visits, report.now.visits)],
        )}
      >
        {visitChange === 0
          ? "Same visits"
          : `${visitChange > 0 ? "+" : "−"}${plural(Math.abs(visitChange), "visit")}`}
      </span>
    </div>
  );
}

/** The top therapist, the top therapy and the patient with the most questions, in both periods. */
export function CompareLeaders({ report }: { report: Report }) {
  const topTherapist = (key: "done" | "beforeDone"): Leader => {
    const row = [...report.staffChange].sort((a, b) => b[key] - a[key])[0];
    return row && row[key] > 0
      ? { name: row.name, detail: row.therapy, figure: plural(row[key], "session") }
      : null;
  };
  const topTherapy = (key: "visits" | "before"): Leader => {
    const row = [...report.therapies].sort((a, b) => b[key] - a[key])[0];
    return row && row[key] > 0
      ? {
          name: row.therapy,
          detail: "Most visits of any therapy",
          figure: plural(row[key], "visit"),
        }
      : null;
  };
  const asker = (q: Report["queries"]["now"]): Leader =>
    q
      ? {
          name: q.name,
          detail: `Out of ${plural(q.total, "message")} from patients`,
          figure: plural(q.count, "message"),
        }
      : null;

  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <LeaderTile
        title="Top therapist"
        icon={Medal}
        tone="bg-healthy-bg text-healthy"
        before={topTherapist("beforeDone")}
        after={topTherapist("done")}
        empty="No sessions done"
      />
      <LeaderTile
        title="Top therapy"
        icon={Shapes}
        tone="bg-kind-violet/12 text-kind-violet"
        before={topTherapy("before")}
        after={topTherapy("visits")}
        empty="No visits"
      />
      <LeaderTile
        title="Most questions"
        icon={MessagesSquare}
        tone="bg-kind-orange/12 text-kind-orange"
        before={asker(report.queries.then)}
        after={asker(report.queries.now)}
        empty="No messages from patients"
      />
    </div>
  );
}

/** Every comparison card, top to bottom: the same on the page and in the Compare window. */
export function CompareSections({
  report,
  extra = {},
}: {
  report: Report;
  /** What the page adds under a card (charts, lists) or next to its title (a button). */
  extra?: Partial<
    Record<
      "visits" | "patients" | "sessions" | "assessments",
      { action?: ReactNode; body?: ReactNode }
    >
  >;
}) {
  const cmp = comparison(report);
  return (
    <>
      <CompareCard
        title="Visits"
        hint="How many, where they happened and what they were for"
        icon={CalendarCheck}
        tone="bg-accent-tint text-accent"
        groups={cmp.visits}
        report={report}
        action={extra.visits?.action}
      >
        {extra.visits?.body}
      </CompareCard>
      <CompareCard
        title="Patients"
        hint="New patients, patients seen, discharges and referrals"
        icon={HeartPulse}
        tone="bg-kind-violet/12 text-kind-violet"
        groups={cmp.patients}
        report={report}
        action={extra.patients?.action}
      >
        {extra.patients?.body}
      </CompareCard>
      <CompareCard
        title="Sessions"
        hint="Sessions done, notes signed and each therapy type"
        icon={CheckCircle2}
        tone="bg-healthy-bg text-healthy"
        groups={cmp.sessions}
        report={report}
        action={extra.sessions?.action}
      >
        {extra.sessions?.body}
      </CompareCard>
      <CompareCard
        title="Assessments and plans"
        hint="Assessments started and signed, treatment plans made and approved"
        icon={ClipboardList}
        tone="bg-kind-blue/12 text-kind-blue"
        groups={cmp.assessments}
        report={report}
        action={extra.assessments?.action}
      >
        {extra.assessments?.body}
      </CompareCard>
      <CompareLeaders report={report} />
      <CompareCard
        title="The rest of the system"
        hint="Progress reports, funding, billing, staff, tasks and messages"
        icon={ListTodo}
        tone="bg-kind-orange/12 text-kind-orange"
        groups={cmp.rest}
        report={report}
      />
    </>
  );
}
