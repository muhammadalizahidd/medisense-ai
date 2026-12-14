"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export type Step<T extends string> = { id: T; title: string; sub: string; done: boolean };

/** Numbered step cards: any opens at any time, and a tick means that step is complete. */
export function StepStrip<T extends string>({
  label,
  steps,
  current,
  onGo,
  tint = false,
}: {
  label: string;
  steps: Step<T>[];
  current: T;
  onGo: (id: T) => void;
  /** Fills the current card with the accent tint as well as outlining it. */
  tint?: boolean;
}) {
  return (
    <ol aria-label={label} className="grid grid-cols-2 gap-3 xl:auto-cols-fr xl:grid-flow-col">
      {steps.map(({ id, title, sub, done }, i) => {
        const on = id === current;
        return (
          <li key={id}>
            <button
              type="button"
              aria-current={on ? "step" : undefined}
              onClick={() => onGo(id)}
              className={cn(
                "flex h-full w-full cursor-pointer items-center gap-3 rounded-card border px-4 py-3 text-left transition-colors duration-(--duration-fast) max-sm:px-3",
                on
                  ? "border-accent-fill ring-1 ring-accent-fill"
                  : "border-border hover:border-border-strong hover:bg-sunken",
                on && tint ? "bg-accent-tint" : "bg-surface",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-7 flex-none items-center justify-center rounded-full text-small font-bold",
                  on
                    ? "border-2 border-accent-fill text-accent"
                    : done
                      ? "bg-accent-fill text-on-accent"
                      : "bg-sunken text-ink-900",
                )}
              >
                {done && !on ? <Check className="size-4" /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-body font-bold text-ink-900">
                  {title}
                  {done && <span className="sr-only"> (complete)</span>}
                </span>
                <span className="block text-small text-ink-500">{sub}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
