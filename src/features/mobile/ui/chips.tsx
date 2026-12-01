"use client";

import { cn } from "@/lib/cn";
import { arrowKeys } from "./segmented";

/** One answer in a form from a short list: large tap targets, never a native select. */
export function AppChips<T extends string>({
  label,
  options,
  value,
  onChange,
  hideLabel,
  className,
}: {
  label: string;
  options: readonly T[];
  value: T | "";
  onChange: (v: T) => void;
  hideLabel?: boolean;
  className?: string;
}) {
  const chosen = options.findIndex((o) => o === value);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {!hideLabel && <p className="text-small font-semibold text-ink-700">{label}</p>}
      <div
        role="radiogroup"
        aria-label={label}
        onKeyDown={arrowKeys}
        className="flex flex-wrap gap-2"
      >
        {options.map((o, i) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            tabIndex={i === Math.max(0, chosen) ? 0 : -1}
            onClick={() => onChange(o)}
            className={cn(
              "min-h-11 cursor-pointer rounded-full border px-4 text-small active:scale-[0.98]",
              value === o
                ? "border-transparent bg-accent-tint font-semibold text-accent"
                : "border-border-strong bg-surface text-ink-700",
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
