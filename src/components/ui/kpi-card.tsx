import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * One headline figure: a coloured rule along the top, its icon in a tinted tile, the figure in the
 * same colour and a line beneath. The whole card opens the list it counts, or
 * filters the list on the same page.
 */
export type KpiTone = "ink" | "available" | "over" | "watch" | "healthy";

const looks: Record<KpiTone, { bar: string; figure: string; tile: string }> = {
  ink: { bar: "border-t-ink-900", figure: "text-ink-900", tile: "bg-sunken text-ink-900" },
  available: {
    bar: "border-t-available",
    figure: "text-available",
    tile: "bg-available-bg text-available",
  },
  over: { bar: "border-t-over", figure: "text-over", tile: "bg-over-bg text-over" },
  watch: { bar: "border-t-watch", figure: "text-watch", tile: "bg-watch-bg text-watch" },
  healthy: { bar: "border-t-healthy", figure: "text-healthy", tile: "bg-healthy-bg text-healthy" },
};

export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "ink",
  href,
  onClick,
}: {
  label: string;
  value: number | string;
  sub?: ReactNode;
  icon: LucideIcon;
  tone?: KpiTone;
  href?: string;
  onClick?: () => void;
}) {
  const look = looks[tone];
  const opens = href !== undefined || onClick !== undefined;
  const card = cn(
    "group flex min-w-0 flex-col rounded-card border border-t-[3px] border-border bg-surface px-4 pt-3.5 pb-3 text-left",
    opens &&
      "cursor-pointer transition-shadow duration-(--duration-fast) hover:no-underline hover:shadow-lift",
    look.bar,
  );
  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="pt-1 text-small leading-snug font-semibold text-ink-700">{label}</span>
        <span
          aria-hidden="true"
          className={cn(
            "flex size-9 flex-none items-center justify-center rounded-control",
            look.tile,
          )}
        >
          <Icon className="size-4.5" />
        </span>
      </span>
      <span className={cn("mt-1 text-kpi font-bold tabular-nums", look.figure)}>{value}</span>
      <span className="mt-2 flex items-end justify-between gap-2 text-caption text-ink-500">
        <span className="min-w-0">{sub}</span>
        {opens && (
          <ArrowRight
            className="size-4 flex-none text-accent transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        )}
      </span>
    </>
  );
  if (href !== undefined)
    return (
      <Link href={href} className={card}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={card}>
        {body}
      </button>
    );
  return <div className={card}>{body}</div>;
}

export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{children}</div>;
}

export type TintTone = "assessment" | "session" | "telehealth" | "message" | "note" | "followup";

/** Each tone pairs an existing tint with its solid colour, so the card reads as one family. */
const tints: Record<TintTone, { card: string; solid: string; text: string }> = {
  assessment: {
    card: "bg-program-ndis-bg border-program-ndis/25",
    solid: "bg-program-ndis",
    text: "text-program-ndis",
  },
  session: {
    card: "bg-healthy-bg border-healthy/25",
    solid: "bg-healthy",
    text: "text-healthy",
  },
  telehealth: {
    card: "bg-available-bg border-available/25",
    solid: "bg-available",
    text: "text-available",
  },
  message: {
    card: "bg-program-aged-bg border-program-aged/25",
    solid: "bg-program-aged",
    text: "text-program-aged",
  },
  note: { card: "bg-over-bg border-over/25", solid: "bg-over", text: "text-over" },
  followup: { card: "bg-watch-bg border-watch/25", solid: "bg-watch", text: "text-watch" },
};

/** The Today figure card: a tinted panel, a very large figure, what is next and the way in. */
export function TintCard({
  title,
  value,
  caption,
  next,
  action,
  icon: Icon,
  tone,
  href,
  onClick,
}: {
  title: string;
  value: number | string;
  caption: ReactNode;
  next: ReactNode;
  action: string;
  icon: LucideIcon;
  tone: TintTone;
  /** A link to another page, or `onClick` to filter the list the card sits on. */
  href?: string;
  onClick?: () => void;
}) {
  const look = tints[tone];
  const cls = cn(
    "group flex min-w-0 flex-col rounded-[1.25rem] border p-4 text-left hover:no-underline hover:shadow-lift",
    "transition-shadow duration-(--duration-fast)",
    onClick && "cursor-pointer",
    look.card,
  );
  const body = (
    <>
      <span className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-12 flex-none items-center justify-center rounded-[0.9rem] text-surface",
            look.solid,
          )}
        >
          <Icon className="size-6" />
        </span>
        <span className={cn("text-section font-bold", look.text)}>{title}</span>
      </span>
      <span className="mt-3 text-[3rem] leading-none font-bold text-ink-900 tabular-nums">
        {value}
      </span>
      <span className="mt-1 text-small text-ink-700">{caption}</span>
      <span className="mt-3 min-h-10 text-small text-ink-700">{next}</span>
      <span className={cn("mt-3 text-small font-bold", look.text)}>
        {action} <ArrowRight className="inline size-4" aria-hidden="true" />
      </span>
    </>
  );
  return href !== undefined ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}
