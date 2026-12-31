"use client";

import type { KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

/** Left and right arrows move to the neighbouring option and choose it. */
export function arrowKeys(event: KeyboardEvent<HTMLElement>) {
  const step =
    event.key === "ArrowRight" || event.key === "ArrowDown"
      ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp"
        ? -1
        : 0;
  if (!step) return;
  const options = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
  const at = options.findIndex((o) => o === document.activeElement);
  const next = options[(at + step + options.length) % options.length];
  if (!next) return;
  event.preventDefault();
  next.focus();
  next.click();
}

/** A switch between up to four views, in equal widths. More than four belongs in a menu. */
export function AppSegmented<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={arrowKeys}
      data-app-seg
      className={cn(
        "h-11 rounded-full bg-sunken p-1",
        // Equal quarters cut off the longer labels, so four or more share the width by label.
        items.length > 3 ? "flex *:flex-auto" : "grid auto-cols-fr grid-flow-col",
      )}
    >
      {items.map((i) => {
        const on = value === i.id;
        return (
          <button
            key={i.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(i.id)}
            className={cn(
              "flex min-w-0 cursor-pointer items-center justify-center gap-1 rounded-full px-2 text-small font-semibold transition-colors duration-(--duration-base)",
              on ? "bg-surface text-ink-900 shadow-lift" : "text-ink-700",
            )}
          >
            <span className="truncate">{i.label}</span>
            {i.count ? <span className="text-caption text-accent">{i.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
