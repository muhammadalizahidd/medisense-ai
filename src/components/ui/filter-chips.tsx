"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export type ChipOption<T extends string> = {
  id: T;
  label: string;
  count?: number;
  icon?: LucideIcon;
  /** Colours the icon while the chip isn't chosen, e.g. a program colour. */
  iconClass?: string;
};

export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  label,
  countStyle = "plain",
}: {
  options: ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  countStyle?: "plain" | "brackets";
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={cn(
              "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-small font-semibold transition-colors duration-160 ease-out max-lg:after:absolute max-lg:after:inset-x-0 max-lg:after:-inset-y-1.5",
              active
                ? "border-select bg-select text-on-select"
                : "border-border-strong bg-surface text-ink-900 hover:bg-sunken",
            )}
          >
            {option.icon && (
              <option.icon
                className={cn("size-3.5 flex-none", !active && option.iconClass)}
                aria-hidden="true"
              />
            )}
            {option.label}
            {option.count !== undefined && (
              <span className={cn("font-medium", active ? "text-on-select" : "text-ink-500")}>
                {countStyle === "brackets" ? `(${option.count})` : option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
