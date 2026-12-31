import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { createElement, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { kpiIconFor } from "./kpi-icon";

export type CardTone = "available" | "watch" | "healthy" | "over" | "neutral";

const looks: Record<CardTone, { rule: string; tile: string; figure: string }> = {
  available: {
    rule: "border-t-available-dot",
    tile: "bg-available-bg text-available",
    figure: "text-available",
  },
  watch: { rule: "border-t-watch-dot", tile: "bg-watch-bg text-watch", figure: "text-watch" },
  healthy: {
    rule: "border-t-healthy-dot",
    tile: "bg-healthy-bg text-healthy",
    figure: "text-healthy",
  },
  over: { rule: "border-t-over-dot", tile: "bg-over-bg text-over", figure: "text-over" },
  neutral: {
    rule: "border-t-border-strong",
    tile: "bg-accent-tint text-accent",
    figure: "text-ink-900",
  },
};

/** A count card on two lines: what it is, then the figure and its note. It may filter or open a list. */
export function StageCard({
  icon,
  label,
  value,
  sub,
  tone: given,
  active,
  onClick,
  href,
}: {
  /** Chosen from the label when not given. */
  icon?: LucideIcon;
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone: CardTone;
  active?: boolean;
  onClick?: () => void;
  href?: string;
}) {
  // Nothing waiting is never a warning.
  const look = looks[value === 0 || value === "0" ? "neutral" : given];
  const shown = icon ?? (typeof label === "string" ? kpiIconFor(label) : null);
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-small leading-tight font-semibold text-ink-900">
        {shown && (
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex size-7 flex-none items-center justify-center rounded-control",
              look.tile,
            )}
          >
            {createElement(shown, { className: "size-4" })}
          </span>
        )}
        <span className="min-w-0">{label}</span>
      </span>
      <span className="mt-1.5 flex min-h-8 items-center gap-2">
        <span className={cn("flex-none text-h2 leading-tight font-bold tabular-nums", look.figure)}>
          {value}
        </span>
        {sub && (
          <span className="line-clamp-2 min-w-0 text-caption leading-tight text-ink-500">
            {sub}
          </span>
        )}
      </span>
    </>
  );
  const cls = cn(
    "flex min-w-0 flex-col items-stretch rounded-card border border-t-[3px] bg-surface px-3.5 py-2.5 text-left transition-shadow duration-(--duration-fast)",
    look.rule,
    active ? "border-x-accent border-b-accent shadow-focus" : "border-x-border border-b-border",
    (onClick || href) && "cursor-pointer hover:shadow-lift",
  );
  if (href)
    return (
      <Link href={href} className={cn(cls, "hover:no-underline")}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" aria-pressed={active} onClick={onClick} className={cls}>
        {body}
      </button>
    );
  return <div className={cls}>{body}</div>;
}
