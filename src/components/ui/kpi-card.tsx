import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { StageCard } from "./stage-card";

export type KpiTone = "ink" | "available" | "over" | "watch" | "healthy";

/** The count card with an icon every time; its plain tone is called "ink" here. */
export function KpiCard({
  tone = "ink",
  ...card
}: {
  label: string;
  value: number | string;
  sub?: ReactNode;
  icon: LucideIcon;
  tone?: KpiTone;
  href?: string;
  onClick?: () => void;
}) {
  return <StageCard {...card} tone={tone === "ink" ? "neutral" : tone} />;
}

export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="kpi-row">{children}</div>;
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
    "group flex min-w-0 flex-col rounded-card border px-3.5 py-3 text-left hover:no-underline hover:shadow-lift",
    "transition-shadow duration-(--duration-fast)",
    onClick && "cursor-pointer",
    look.card,
  );
  const body = (
    <>
      <span className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-9 flex-none items-center justify-center rounded-control text-surface",
            look.solid,
          )}
        >
          <Icon className="size-5" />
        </span>
        <span className={cn("text-section font-bold", look.text)}>{title}</span>
      </span>
      <span className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <span className="text-kpi font-bold text-ink-900 tabular-nums">{value}</span>
        <span className="text-small text-ink-700">{caption}</span>
      </span>
      <span className="mt-1 text-small text-ink-700">{next}</span>
      <span className={cn("mt-auto pt-2 text-small font-bold", look.text)}>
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
