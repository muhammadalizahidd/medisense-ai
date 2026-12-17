"use client";

import { Play, ShieldCheck, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { clipLength, type ClipDto } from "@/lib/live/telehealth-hub";

const TZ = "Australia/Brisbane";

/** "Tue 8 Dec" */
export const dayText = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  })
    .format(new Date(iso))
    .replace(",", "");

export const card = "rounded-card border border-border bg-surface";

export const firstName = (name: string) => name.split(" ")[0] ?? name;

export function RailCard({
  title,
  icon: Icon,
  aside,
  children,
}: {
  title: string;
  icon: LucideIcon;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={cn(card, "p-5")}>
      <h2 className="mb-3 flex items-center gap-2 text-section font-semibold text-ink-900">
        <Icon className="size-4.5" aria-hidden="true" />
        {title}
        {aside && <span className="ml-auto text-small font-normal text-ink-500">{aside}</span>}
      </h2>
      {children}
    </section>
  );
}

export function Pairs({ rows }: { rows: [string, ReactNode, string?][] }) {
  return (
    <dl className="flex flex-col gap-2.5 text-small">
      {rows.map(([k, v, tone]) => (
        <div key={k} className="flex justify-between gap-3">
          <dt className="text-ink-500">{k}</dt>
          <dd className={cn("text-right font-semibold text-ink-900", tone)}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The simulated far end: a drawn figure on the dark stage, never a real face. */
export function Figure({ you = false, className }: { you?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 160 90"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={cn("size-full", className)}
    >
      <circle cx="80" cy="42" r="14" className="fill-call-muted" />
      <ellipse
        cx="80"
        cy="96"
        rx="34"
        ry="36"
        className={you ? "fill-accent-fill" : "fill-avatar"}
      />
      <ellipse cx="80" cy="96" rx="34" ry="36" className="fill-call-muted/30" />
    </svg>
  );
}

export function ClipThumb({
  clip,
  onOpen,
  className,
}: {
  clip: ClipDto;
  onOpen: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Play ${clip.title}, ${clipLength(clip.durationSec)}`}
      className={cn(
        "relative block aspect-video w-full cursor-pointer overflow-hidden rounded-card bg-call-stage",
        className,
      )}
    >
      <Figure />
      <span className="absolute top-2 left-2 rounded-full bg-accent-fill px-2.5 py-0.5 text-caption font-semibold text-on-accent">
        {clip.goalShort}
      </span>
      <span className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-call-ink text-call-stage">
        <Play className="size-5" aria-hidden="true" />
      </span>
      <span className="absolute right-2 bottom-2 rounded-full bg-call-tile px-2 py-0.5 text-caption font-semibold text-call-ink tabular-nums">
        {clipLength(clip.durationSec)}
      </span>
    </button>
  );
}

export function ConsentLine({ by, how, at }: { by: string; how: string; at: string | null }) {
  return (
    <p className="flex flex-wrap items-center gap-2 rounded-control border border-healthy/25 bg-healthy-bg px-3 py-2 text-small text-ink-900">
      <ShieldCheck className="size-4 flex-none text-healthy" aria-hidden="true" />
      <strong>Consent given by {by}</strong>
      <span>
        · recording short clips{at && ` · ${dayText(at)}`}
        {how && ` · ${how}`}
      </span>
      <span className="ml-auto text-ink-500">Treating clinicians only</span>
    </p>
  );
}
