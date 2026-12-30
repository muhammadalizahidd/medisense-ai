import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type CardTone = "available" | "watch" | "healthy" | "over" | "neutral";

const topRule: Record<CardTone, string> = {
  available: "border-t-available-dot",
  watch: "border-t-watch-dot",
  healthy: "border-t-healthy-dot",
  over: "border-t-over-dot",
  neutral: "border-t-ink-400",
};
const figure: Record<CardTone, string> = {
  available: "text-available",
  watch: "text-watch",
  healthy: "text-healthy",
  over: "text-over",
  neutral: "text-ink-700",
};

/** A count card with a coloured top edge. Clicking it filters the list beneath. */
export function StageCard({
  icon: Icon,
  label,
  value,
  sub,
  tone: given,
  active,
  onClick,
  href,
}: {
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
  const tone = value === 0 || value === "0" ? "neutral" : given;
  const body = (
    <>
      <span className="flex items-center gap-2 text-body font-semibold text-ink-900">
        {Icon && <Icon className={cn("size-4 flex-none", figure[tone])} aria-hidden="true" />}
        <span className="flex-1 sm:truncate">{label}</span>
        {(onClick || href) && (
          <ArrowRight
            className="size-4 flex-none text-ink-500 max-sm:hidden xl:max-2xl:hidden"
            aria-hidden="true"
          />
        )}
      </span>
      <span className={cn("mt-1 block text-h2 leading-tight font-bold", figure[tone])}>
        {value}
      </span>
      {sub && <span className="mt-0.5 block text-small text-ink-500">{sub}</span>}
    </>
  );
  const cls = cn(
    "block rounded-card border border-t-4 bg-surface px-4 pt-3 pb-3.5 text-left transition-shadow duration-(--duration-fast)",
    topRule[tone],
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
