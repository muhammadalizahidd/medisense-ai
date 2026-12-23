"use client";

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Globe,
  Mail,
  Phone,
  Printer,
  RotateCw,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ProgramTag } from "@/components/ui/care-tags";
import { cn } from "@/lib/cn";
import type { Actor } from "@/lib/admin-flow/actions";
import type { Channel, FlowState, Pill, Program } from "@/lib/admin-flow/types";
import { useFlow } from "./use-flow";

/** Loads the shared workflow, then draws the screen; a skeleton first and Retry on failure. */
export function FlowScreen({
  children,
}: {
  children: (state: FlowState, actor: Actor & { patientId?: string }) => ReactNode;
}) {
  const { state, actor, error, reload } = useFlow();
  if (state && actor) return <>{children(state, actor)}</>;
  if (error)
    return (
      <div className="rounded-card border border-dashed border-border-strong bg-surface p-8 text-center">
        <p className="text-body text-ink-700">{error}</p>
        <Button className="mt-4" onClick={reload}>
          <RotateCw className="size-4" aria-hidden="true" />
          Retry
        </Button>
      </div>
    );
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <div className="h-16 w-80 animate-pulse rounded-card bg-sunken" />
      <div className="grid grid-cols-5 gap-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-card bg-sunken" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-card bg-sunken" />
    </div>
  );
}

/** The header every admin workflow screen uses: a bold title, one sentence, actions on the right. */
export function FlowHeader({
  title,
  sub,
  actions,
  back,
  leading,
}: {
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  leading?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {back && (
          <Link
            href={back.href}
            className="mb-2 inline-flex items-center gap-1.5 text-small font-semibold text-accent"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {back.label}
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {leading}
          <h1 className="text-h1-compact font-bold text-ink-900">{title}</h1>
        </div>
        {sub && <div className="mt-1 text-body text-ink-700">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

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
  tone,
  active,
  onClick,
  href,
}: {
  icon?: LucideIcon;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone: CardTone;
  active?: boolean;
  onClick?: () => void;
  href?: string;
}) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-body font-semibold text-ink-900">
        {Icon && <Icon className={cn("size-4 flex-none", figure[tone])} aria-hidden="true" />}
        <span className="flex-1 truncate">{label}</span>
        {(onClick || href) && (
          <ArrowRight className="size-4 flex-none text-ink-500" aria-hidden="true" />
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

/** Initials in an ink circle, for owners and therapists. */
export function Initials({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const letters = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden="true"
      data-avatar
      className={cn(
        "inline-flex flex-none items-center justify-center rounded-full bg-avatar font-semibold text-on-avatar",
        size === "sm" && "size-6 text-[10px]",
        size === "md" && "size-8 text-caption",
        size === "lg" && "size-11 text-small",
      )}
    >
      {letters}
    </span>
  );
}

const pillTone: Record<Pill["tone"], string> = {
  healthy: "bg-healthy-bg text-healthy",
  watch: "bg-watch-bg text-watch",
  over: "bg-over-bg text-over",
  neutral: "bg-sunken text-ink-700",
};

/** A check result as a small pill: passed, pending or a problem. */
export function CheckPill({ pill, icon: Icon }: { pill: Pill; icon?: LucideIcon }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-tag px-2.5 text-caption leading-none font-semibold whitespace-nowrap",
        pillTone[pill.tone],
      )}
    >
      {Icon && <Icon className="size-3.5 flex-none" aria-hidden="true" />}
      <span className="max-w-44 truncate" title={pill.label}>
        {pill.label}
      </span>
    </span>
  );
}

export function FlowProgram({ program }: { program: Program }) {
  return <ProgramTag program={program} />;
}

export const channelIcon: Record<Channel, LucideIcon> = {
  "Website form": Globe,
  "Phone call": Phone,
  Email: Mail,
  Fax: Printer,
  "My Aged Care": Building2,
  "From our team": Users,
};

export function ChannelBadge({ channel }: { channel: Channel }) {
  const Icon = channelIcon[channel];
  return (
    <span className="inline-flex size-9 flex-none items-center justify-center rounded-control bg-sunken text-ink-700">
      <Icon className="size-4" aria-hidden="true" />
    </span>
  );
}

/** A round filter chip; chosen chips are near-black ink. */
export function Chip({
  active,
  onClick,
  children,
  count,
  tone,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
  /** "over" marks a filter for things that are late. */
  tone?: "over";
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-small font-semibold whitespace-nowrap transition-colors duration-(--duration-fast)",
        active
          ? "border-select bg-select text-on-select"
          : cn(
              "border-border bg-surface hover:bg-sunken",
              tone === "over" ? "text-over" : "text-ink-900",
            ),
      )}
    >
      {children}
      {count !== undefined && (
        <span className={cn("font-medium", active ? "opacity-80" : "text-ink-500")}>{count}</span>
      )}
    </button>
  );
}

/** A panel: surface, hairline edge, no resting shadow. */
export function Panel({
  title,
  aside,
  children,
  className,
  pad = true,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  pad?: boolean;
}) {
  return (
    <section className={cn("rounded-card border border-border bg-surface", className)}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <h2 className="text-section font-semibold text-ink-900">{title}</h2>
          {aside}
        </div>
      )}
      <div className={cn(pad && "p-5")}>{children}</div>
    </section>
  );
}

/** A group heading row inside a table. */
export function GroupRow({
  label,
  count,
  tone,
  cols,
}: {
  label: string;
  count: number;
  tone: "available" | "watch" | "healthy" | "over" | "neutral";
  cols: number;
}) {
  const look = {
    available: "bg-available-bg text-available",
    watch: "bg-watch-bg text-watch",
    healthy: "bg-healthy-bg text-healthy",
    over: "bg-over-bg text-over",
    neutral: "bg-sunken text-ink-700",
  }[tone];
  return (
    <tr className={look}>
      <td colSpan={cols} className="px-5 py-2.5 text-small font-semibold">
        <span className="flex justify-between">
          <span>{label}</span>
          <span>{count}</span>
        </span>
      </td>
    </tr>
  );
}

export const th =
  "px-5 py-3 text-left label-caps font-semibold text-ink-500 whitespace-nowrap bg-sunken";
export const td = "px-5 py-4 align-middle";

/** The small print under a list: what is shown and the rule behind it. */
export function Footnote({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 text-small text-ink-500">
      <span>{left}</span>
      {right && <span>{right}</span>}
    </div>
  );
}

/** An empty list: one sentence on a dashed card. */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-border-strong px-6 py-10 text-center text-body text-ink-500">
      {children}
    </div>
  );
}
