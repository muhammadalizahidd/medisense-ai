"use client";

import {
  Activity,
  Apple,
  Bone,
  Brain,
  ClipboardCheck,
  Dumbbell,
  Footprints,
  Hand,
  HeartHandshake,
  type LucideIcon,
  MessageCircle,
  Syringe,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { retiredDisciplines } from "@/lib/live/catalogue";

/** An icon for a therapy type or the support named after it ("Psychological Therapy"…). */
export function therapyIcon(name: string): LucideIcon {
  const n = name.toLowerCase();
  if (n.includes("occupational")) return Hand;
  if (n.includes("physio")) return Bone;
  if (n.includes("speech")) return MessageCircle;
  if (n.includes("exercise")) return Dumbbell;
  if (n.includes("trauma")) return HeartHandshake;
  if (n.includes("psycholog")) return Brain;
  if (n.includes("diet")) return Apple;
  if (n.includes("podiatr")) return Footprints;
  if (n.includes("nurs")) return Syringe;
  if (n.includes("assessment")) return ClipboardCheck;
  return Activity;
}

/**
 * A card per therapy type with its count, plus "All". Clicking one filters the table below;
 * clicking it again clears the filter. Cards stretch to fill each row, so there are no gaps.
 */
export function TherapyTypeCards({
  counts,
  value,
  onChange,
  noun,
  label = "Therapy types",
}: {
  counts: readonly (readonly [string, number])[];
  value: string;
  onChange: (therapy: string) => void;
  noun: string;
  label?: string;
}) {
  const shown = counts.filter(([name]) => !retiredDisciplines.includes(name));
  const total = shown.reduce((n, [, v]) => n + v, 0);
  const cards: { id: string; name: string; count: number; Icon: LucideIcon }[] = [
    { id: "", name: "All therapy types", count: total, Icon: Activity },
    ...[...shown]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ id: name, name, count, Icon: therapyIcon(name) })),
  ];
  return (
    <section aria-label={label} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {cards.map((c) => {
        const on = value === c.id;
        return (
          <button
            key={c.id || "all"}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? "" : c.id)}
            className={cn(
              "flex min-w-0 cursor-pointer items-center gap-3 rounded-card border p-3 text-left transition-colors duration-(--duration-fast)",
              on
                ? "border-accent bg-accent-tint"
                : "border-border bg-surface hover:border-accent hover:bg-sunken",
            )}
          >
            <span
              className={cn(
                "grid size-9 flex-none place-items-center rounded-control",
                on ? "bg-accent-fill text-on-accent" : "bg-accent-tint text-accent",
              )}
            >
              <c.Icon className="size-4.5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-caption font-semibold text-ink-700">
                {c.name}
              </span>
              <span className="block text-section leading-tight font-semibold text-ink-900 tabular-nums">
                {c.count}{" "}
                <span className="text-caption font-normal text-ink-500">
                  {noun}
                  {c.count === 1 ? "" : "s"}
                </span>
              </span>
            </span>
          </button>
        );
      })}
    </section>
  );
}
