"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Select } from "./select";

export type SegmentOption<T extends string> = { id: T; label: string; count?: number };

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  look = "ink",
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** "ink" fills the chosen item; "soft" raises it out of a grey well. */
  look?: "ink" | "soft";
}) {
  const soft = look === "soft";
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex max-w-full flex-wrap gap-1 rounded-control p-1",
        soft ? "w-fit bg-sunken" : "border border-border-strong bg-surface shadow-lift",
      )}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "h-8 cursor-pointer rounded-[8px] px-3.5 text-small whitespace-nowrap transition-colors duration-(--duration-fast)",
            value !== o.id && "font-medium text-ink-700 hover:text-ink-900",
            value !== o.id && !soft && "hover:bg-canvas",
            value === o.id && "font-semibold shadow-lift",
            value === o.id && (soft ? "bg-surface text-accent" : "bg-select text-on-select"),
          )}
        >
          {o.label}
          {o.count !== undefined && <span className="ml-1.5 font-medium">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex items-center gap-2">
      <span className="text-caption font-medium text-ink-500">{label}</span>
      <Select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-auto min-w-36 border-border bg-surface px-2.5 text-ink-700"
      >
        {children}
      </Select>
    </label>
  );
}

/** One row of filters above the content they scope. */
export function FilterBar({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">{children}</div>
      {aside && <div className="text-caption font-medium text-ink-500">{aside}</div>}
    </div>
  );
}

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-caption font-medium text-ink-500">{label}</span>
      {children}
    </div>
  );
}
