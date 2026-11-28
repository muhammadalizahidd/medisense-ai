import { ArrowDown, ArrowUp, Minus, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Change } from "@/lib/live/table";
import { kpiIconFor } from "@/components/ui/kpi-icon";

/** The change from the previous period: green when good, red when bad, grey when neither. */
export function DeltaPill({ change, className }: { change: Change; className?: string }) {
  const Icon =
    change.direction === "up" ? ArrowUp : change.direction === "down" ? ArrowDown : Minus;
  const meaning =
    change.good === null ? "change" : change.good ? "better than before" : "worse than before";
  return (
    <span
      className={cn(
        "inline-flex h-6 flex-none items-center gap-0.5 rounded-tag px-1.5 text-caption font-semibold tabular-nums",
        change.good === null
          ? "bg-sunken text-ink-700"
          : change.good
            ? "bg-healthy-bg text-healthy"
            : "bg-over-bg text-over",
        className,
      )}
    >
      <Icon className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
      {change.text}
      <span className="sr-only"> ({meaning})</span>
    </span>
  );
}

const TILE = {
  accent: "bg-accent-tint text-accent",
  over: "bg-over-bg text-over",
  watch: "bg-watch-bg text-watch",
  healthy: "bg-healthy-bg text-healthy",
} as const;
export type KpiTone = keyof typeof TILE;

/** A tinted square with an icon: KPI cards, card headers and the page header use the same one. */
export function IconTile({
  icon: Icon,
  tone = "accent",
  size = "md",
}: {
  icon: LucideIcon;
  tone?: KpiTone;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex flex-none items-center justify-center rounded-control",
        TILE[tone],
        size === "sm" ? "size-8" : size === "md" ? "size-10" : "size-12",
      )}
    >
      <Icon className={size === "lg" ? "size-6" : "size-5"} strokeWidth={1.75} />
    </span>
  );
}

/**
 * A report figure: icon tile, label, the number, the change pill and what it's compared with.
 * Extra content (definition, drill-down links) goes in `footer`.
 */
export function KpiCard({
  label,
  value,
  unit,
  icon,
  tone = "accent",
  change,
  compare,
  note,
  aside,
  footer,
  muted = false,
}: {
  label: string;
  value: ReactNode;
  /** A short unit after the figure ("visits"). */
  unit?: string;
  icon?: LucideIcon;
  tone?: KpiTone;
  change?: Change | null;
  /** "vs previous period (277)". */
  compare?: ReactNode;
  note?: ReactNode;
  /** Top-right control, such as a definition toggle. */
  aside?: ReactNode;
  footer?: ReactNode;
  /** The figure isn't available; shown in grey. */
  muted?: boolean;
}) {
  return (
    <article className="flex min-w-0 flex-col rounded-card border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <IconTile icon={icon ?? kpiIconFor(label)} tone={tone} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <h3 className="min-w-0 flex-1 text-small font-semibold text-ink-700">{label}</h3>
            {aside}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={cn(
                "type-display text-h2 leading-tight text-ink-900 tabular-nums",
                muted && "text-ink-500",
              )}
            >
              {value}
            </span>
            {unit && <span className="text-caption text-ink-500">{unit}</span>}
            {change && <DeltaPill change={change} />}
          </div>
          {compare && <p className="mt-1 text-caption text-ink-500">{compare}</p>}
          {note && <div className="mt-1 text-caption text-ink-500">{note}</div>}
        </div>
      </div>
      {footer}
    </article>
  );
}

/** A row of KPI cards that wraps to two columns on tablets and one on phones. */
export function KpiRow({ children, columns = 4 }: { children: ReactNode; columns?: 3 | 4 | 5 }) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-3 sm:grid-cols-2",
        columns === 3 && "xl:grid-cols-3",
        columns === 4 && "xl:grid-cols-4",
        columns === 5 && "lg:grid-cols-3 2xl:grid-cols-5",
      )}
    >
      {children}
    </div>
  );
}

/** A card with an icon tile, title, subtitle and actions on the right. */
export function ReportCard({
  title,
  sub,
  icon,
  action,
  children,
  flush = false,
  className,
}: {
  title: ReactNode;
  sub?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  /** No padding around the body, for tables and lists that run edge to edge. */
  flush?: boolean;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-surface",
        className,
      )}
    >
      <header className="flex flex-wrap items-center gap-3 px-5 pt-4 pb-3">
        {icon && <IconTile icon={icon} size="sm" />}
        <div className="min-w-0 flex-1">
          <h2 className="text-section font-semibold text-ink-900">{title}</h2>
          {sub && <p className="mt-0.5 text-caption text-ink-500">{sub}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </header>
      <div className={cn("min-w-0 flex-1", !flush && "px-5 pb-5")}>{children}</div>
    </section>
  );
}

/**
 * A percentage in a pill. With a tone it carries a status (and its words say which); without
 * one it is an accent-tinted figure, like a completion rate.
 */
export function RatePill({
  value,
  tone,
  digits = 1,
}: {
  value: number | null;
  tone?: "healthy" | "watch" | "over";
  digits?: number;
}) {
  if (value === null || !Number.isFinite(value)) return <span className="text-ink-500">—</span>;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-tag px-2 text-caption font-semibold tabular-nums",
        tone === "healthy"
          ? "bg-healthy-bg text-healthy"
          : tone === "watch"
            ? "bg-watch-bg text-watch"
            : tone === "over"
              ? "bg-over-bg text-over"
              : "bg-accent-tint text-accent",
      )}
    >
      {value.toFixed(digits)}%
    </span>
  );
}
