"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { Look } from "./looks";

export type Slice = { key: string; n: number; look: Look; href: string };

/** A ring with its total in the middle, and one row per part. Each part opens its visits. */
export function Ring({ parts, total, unit }: { parts: Slice[]; total: number; unit: string }) {
  const router = useRouter();
  const [hot, setHot] = useState<string | null>(null);
  const shown = parts.filter((p) => p.n > 0);
  const gap = shown.length > 1 ? 1 : 0;
  const arcs = shown.reduce<{ part: Slice; from: number; size: number }[]>((out, part) => {
    const last = out.at(-1);
    out.push({ part, from: last ? last.from + last.size : 0, size: (part.n / total) * 100 });
    return out;
  }, []);
  const active = shown.find((p) => p.key === hot);
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-3 @sm:grid-cols-[11.5rem_minmax(0,1fr)] @sm:gap-5">
      <div className="relative mx-auto aspect-square w-full max-w-46">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r="51" fill="none" strokeWidth="16" className="stroke-track" />
          {arcs.map(({ part, from, size }) => (
            <circle
              key={part.key}
              cx="60"
              cy="60"
              r="51"
              fill="none"
              strokeWidth={hot === part.key ? 18 : 16}
              pathLength={100}
              strokeDasharray={`${Math.max(0.6, size - gap)} 100`}
              strokeDashoffset={-from}
              className={cn("cursor-pointer transition-[stroke-width]", part.look.stroke)}
              onMouseEnter={() => setHot(part.key)}
              onMouseLeave={() => setHot(null)}
              onClick={() => router.push(part.href)}
            />
          ))}
        </svg>
        <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <b className="text-h1-compact leading-none font-bold text-ink-900">
            {active ? active.n : total}
          </b>
          <span className="mt-1 max-w-20 text-caption leading-tight font-medium text-ink-500 @sm:max-w-24 @sm:text-small">
            {active ? active.key : unit}
          </span>
        </span>
      </div>
      <ul className="space-y-0.5">
        {parts.map((p) => (
          <li key={p.key}>
            <Link
              href={p.href}
              onMouseEnter={() => setHot(p.key)}
              onMouseLeave={() => setHot(null)}
              onFocus={() => setHot(p.key)}
              onBlur={() => setHot(null)}
              className={cn(
                "flex items-center gap-2 rounded-control py-1 pr-1 hover:no-underline @sm:gap-3",
                hot === p.key && "bg-sunken",
              )}
            >
              <span
                className={cn(
                  "inline-flex size-7 flex-none items-center justify-center rounded-control @sm:size-8",
                  p.look.tile,
                )}
              >
                <p.look.icon className="size-4.5" aria-hidden="true" />
              </span>
              <span className="flex-1 text-small leading-tight font-medium text-ink-900 @sm:text-body">
                {p.key}
              </span>
              <b className="text-section font-bold text-ink-900">{p.n}</b>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** How many of the team are working, as a half ring. */
export function Gauge({ value, total }: { value: number; total: number }) {
  const share = total ? (value / total) * 100 : 0;
  return (
    <div className="relative mx-auto w-full max-w-62">
      <svg viewBox="0 0 200 112" className="w-full" aria-hidden="true">
        <path
          d="M 14 100 A 86 86 0 0 1 186 100"
          fill="none"
          strokeWidth="21"
          strokeLinecap="round"
          className="stroke-track"
        />
        {value > 0 && (
          <path
            d="M 14 100 A 86 86 0 0 1 186 100"
            fill="none"
            strokeWidth="21"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${share} 200`}
            className="stroke-cat-1"
          />
        )}
      </svg>
      <p className="absolute inset-x-0 bottom-0 text-center">
        <span className="block leading-none">
          <b className="text-h1 font-bold text-ink-900">{value}</b>
          <span className="text-h2 font-semibold text-ink-400"> / {total}</span>
        </span>
        <span className="mt-1.5 block text-body font-medium text-ink-500">therapists working</span>
      </p>
    </div>
  );
}

type Week = { d: number; label: string; visits: number; sessions: number; href: string };

/** Round steps for the axis: four lines above zero. */
function axis(max: number) {
  const raw = Math.max(4, max) / 4;
  const unit = raw > 20 ? 10 : raw > 5 ? 5 : 1;
  const step = Math.ceil(raw / unit) * unit;
  return [4, 3, 2, 1, 0].map((i) => i * step);
}

/** Two lines over eight weeks. Hover or focus reads both values; a click opens that week. */
export function WeekChart({ weeks }: { weeks: Week[] }) {
  const [hot, setHot] = useState<number | null>(null);
  const ticks = axis(Math.max(...weeks.map((w) => w.visits)));
  const top = ticks[0] ?? 1;
  const n = weeks.length;
  const x = (i: number) => 3 + (i / Math.max(1, n - 1)) * 94;
  const y = (v: number) => 100 - (v / top) * 100;
  const line = (of: (w: Week) => number) =>
    weeks.map((w, i) => `${i ? "L" : "M"} ${x(i)} ${y(of(w))}`).join(" ");
  const area = (of: (w: Week) => number) => `${line(of)} L ${x(n - 1)} 100 L ${x(0)} 100 Z`;
  const active = hot === null ? undefined : weeks[hot];
  return (
    <div className="flex gap-2 pt-3">
      <div
        className="relative h-60 w-8 flex-none text-right text-caption text-ink-400"
        aria-hidden="true"
      >
        {ticks.map((t) => (
          <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
            {t}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-60">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute inset-x-0 border-t border-border"
              style={{ top: `${y(t)}%` }}
              aria-hidden="true"
            />
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            aria-hidden="true"
          >
            <path d={area((w) => w.visits)} className="fill-cat-2/10" />
            <path d={area((w) => w.sessions)} className="fill-cat-1/18" />
            <path
              d={line((w) => w.sessions)}
              fill="none"
              strokeWidth="2.5"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              className="stroke-cat-1"
            />
            <path
              d={line((w) => w.visits)}
              fill="none"
              strokeWidth="2.5"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              className="stroke-cat-2"
            />
          </svg>
          {hot !== null && (
            <span
              className="absolute inset-y-0 border-l border-dashed border-ink-400"
              style={{ left: `${x(hot)}%` }}
              aria-hidden="true"
            />
          )}
          {weeks.map((w, i) => (
            <span key={w.d} aria-hidden="true">
              <span
                className={cn(
                  "absolute size-2.5 -translate-1/2 rounded-full border-2 border-cat-2 bg-surface",
                  hot === i && "bg-cat-2",
                )}
                style={{ left: `${x(i)}%`, top: `${y(w.visits)}%` }}
              />
              <b
                className="absolute -translate-x-1/2 -translate-y-[calc(100%+8px)] text-small font-bold text-ink-900"
                style={{ left: `${x(i)}%`, top: `${y(w.visits)}%` }}
              >
                {w.visits}
              </b>
            </span>
          ))}
          {weeks.map((w, i) => (
            <Link
              key={w.d}
              href={w.href}
              aria-label={`Week of ${w.label}: ${w.visits} visits, ${w.sessions} sessions. Open the list`}
              onMouseEnter={() => setHot(i)}
              onMouseLeave={() => setHot(null)}
              onFocus={() => setHot(i)}
              onBlur={() => setHot(null)}
              className="absolute inset-y-0 -translate-x-1/2 rounded-control"
              style={{ left: `${x(i)}%`, width: `${94 / Math.max(1, n - 1)}%` }}
            />
          ))}
          {active && hot !== null && (
            <div
              role="status"
              className={cn(
                "pointer-events-none absolute top-1/2 z-10 w-40 rounded-control border border-border bg-raised p-3 text-small shadow-overlay",
                hot > n / 2 ? "-translate-x-[calc(100%+12px)]" : "translate-x-3",
              )}
              style={{ left: `${x(hot)}%` }}
            >
              <b className="block text-ink-900">Week of {active.label}</b>
              <span className="mt-1 flex justify-between text-ink-700">
                All visits <b className="text-ink-900">{active.visits}</b>
              </span>
              <span className="flex justify-between text-ink-700">
                Sessions <b className="text-ink-900">{active.sessions}</b>
              </span>
            </div>
          )}
        </div>
        <div className="relative mt-2 h-5 text-caption text-ink-500" aria-hidden="true">
          {weeks.map((w, i) => (
            <span
              key={w.d}
              className={cn(
                "absolute -translate-x-1/2 whitespace-nowrap",
                i === n - 1 && "font-bold text-accent",
                (n - i) % 2 === 0 && "max-sm:hidden",
              )}
              style={{ left: `${x(i)}%` }}
            >
              {w.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
