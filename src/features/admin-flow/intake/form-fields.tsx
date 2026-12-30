"use client";

import { CircleCheck, Info, type LucideIcon } from "lucide-react";
import { createContext, useContext, type ReactNode } from "react";
import { Select } from "@/components/ui/select";
import { inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";

export type YesNo = "" | "yes" | "no";

export const Grid = ({ children }: { children: ReactNode }) => (
  <div className="mt-4 grid gap-4 @md:grid-cols-2 @3xl:grid-cols-3">{children}</div>
);

export function Sub({ children, flush }: { children: ReactNode; flush?: boolean }) {
  return (
    <p className={cn("text-small font-semibold text-ink-900", !flush && "mt-6 mb-3")}>{children}</p>
  );
}

function Label({ text, req }: { text: string; req?: boolean }) {
  return (
    <span className="text-caption font-semibold text-ink-700">
      {text}
      {req && <span className="text-over"> *</span>}
    </span>
  );
}

const Flagged = createContext<ReadonlyMap<string, string>>(new Map());
/** Marks the compulsory fields still empty on a step the person has already been through. */
export const FlaggedFields = Flagged.Provider;
/** What is wrong with a field, found by its own label. */
const useFlag = (label: string) => useContext(Flagged).get(label);

export function Why({ children }: { children: ReactNode }) {
  return <span className="text-caption font-medium text-over">{children}</span>;
}

export function Text({
  label,
  req,
  value,
  onChange,
  placeholder,
  type = "text",
  disabled,
  suffix,
  inputMode,
  hint,
}: {
  label: string;
  req?: boolean;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  suffix?: string;
  inputMode?: "numeric" | "text";
  hint?: string;
}) {
  const why = useFlag(label);
  return (
    <label data-field={label} className="flex min-w-0 flex-col gap-1">
      <Label text={label} req={req} />
      <span className="relative">
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          inputMode={inputMode}
          aria-required={req}
          aria-invalid={why ? true : undefined}
          className={cn(inputClass, suffix && "pr-16", why && "border-over")}
        />
        {suffix && (
          <span className="absolute top-1/2 right-3 -translate-y-1/2 text-small font-semibold text-ink-700">
            · {suffix}
          </span>
        )}
      </span>
      {why ? <Why>{why}</Why> : hint && <span className="text-caption text-ink-500">{hint}</span>}
    </label>
  );
}

export function Area({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <Label text={label} />
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        className={cn(inputClass, "h-auto py-2")}
      />
    </label>
  );
}

export function Choose({
  label,
  req,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  req?: boolean;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  disabled?: boolean;
}) {
  const why = useFlag(label);
  return (
    <label data-field={label} className="flex min-w-0 flex-col gap-1">
      <Label text={label} req={req} />
      <Select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-label={label}
        // As tall as the text fields beside it.
        className="h-10! rounded-(--radius-field)! bg-surface!"
      >
        <option value="">Choose</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </Select>
      {why && <Why>{why}</Why>}
    </label>
  );
}

export function Pick({
  on,
  onClick,
  children,
  small,
  radio,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  small?: boolean;
  radio?: boolean;
}) {
  return (
    <button
      type="button"
      role={radio ? "radio" : undefined}
      aria-checked={radio ? on : undefined}
      aria-pressed={radio ? undefined : on}
      onClick={onClick}
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 rounded-control border font-semibold transition-colors",
        small ? "h-8 px-3 text-caption" : "h-10 px-3.5 text-small",
        on
          ? "border-select bg-select text-on-select"
          : "border-border bg-surface text-ink-900 hover:bg-sunken",
      )}
    >
      {children}
    </button>
  );
}

export function Tick({
  on,
  onChange,
  children,
  small,
  className,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  small?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2.5 font-semibold",
        small
          ? "text-small text-accent"
          : cn(
              "min-h-11 rounded-control border px-3.5 py-2.5 text-small text-ink-900",
              on ? "border-accent-fill bg-accent-tint" : "border-border-strong hover:bg-sunken",
            ),
        className,
      )}
    >
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 flex-none accent-(--color-accent-fill)"
      />
      {children}
    </label>
  );
}

export function Question({
  label,
  req,
  value,
  onChange,
}: {
  label: string;
  req?: boolean;
  value: YesNo;
  onChange: (v: YesNo) => void;
}) {
  const why = useFlag(label);
  return (
    <div
      data-field={label}
      className="mt-1 flex items-center justify-between gap-3 border-b border-border py-2.5"
    >
      <span className="text-small font-semibold text-ink-900">
        {label}
        {req && <span className="text-over"> *</span>}
        {why && (
          <span className="block">
            <Why>{why}</Why>
          </span>
        )}
      </span>
      <div role="radiogroup" aria-label={label} className="flex gap-2">
        <Pick small radio on={value === "yes"} onClick={() => onChange("yes")}>
          Yes
        </Pick>
        <Pick small radio on={value === "no"} onClick={() => onChange("no")}>
          No
        </Pick>
      </div>
    </div>
  );
}

export function Note({
  tone,
  children,
}: {
  tone: "healthy" | "available" | "watch" | "over";
  children: ReactNode;
}) {
  const look = {
    healthy: "bg-healthy-bg text-healthy",
    available: "bg-available-bg text-available",
    watch: "bg-watch-bg text-watch",
    over: "bg-over-bg text-over",
  }[tone];
  const Icon = tone === "healthy" ? CircleCheck : Info;
  return (
    <p className={cn("mt-4 flex gap-2.5 rounded-card px-4 py-3 text-small font-medium", look)}>
      <Icon className="mt-0.5 size-4 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function Saved({
  icon: Icon,
  title,
  sub,
}: {
  icon: LucideIcon;
  title: string;
  sub: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-card border border-dashed border-border-strong px-4 py-3">
      <Icon className="size-4 flex-none text-accent" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block truncate text-small font-semibold text-ink-900">{title}</span>
        <span className="text-caption text-ink-500">{sub}</span>
      </span>
    </div>
  );
}
