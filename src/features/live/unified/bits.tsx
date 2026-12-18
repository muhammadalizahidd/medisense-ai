"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { inputClass } from "@/components/ui/sheet";
import { textArea } from "../ops-bits";

/** A white panel on the page; no shadow at rest. */
export function UCard({
  id,
  title,
  sub,
  action,
  children,
  className,
}: {
  id?: string;
  title?: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cn("scroll-mt-40 rounded-card border border-border bg-surface p-5", className)}
    >
      {(title || action) && (
        <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-section font-bold text-ink-900">{title}</h2>}
            {sub && <p className="mt-0.5 text-small text-ink-500">{sub}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** A dropdown as tall and round as the text boxes beside it. */
export const fieldHeight = "h-10 rounded-(--radius-field)";

/** A row of big figures over a tab, each with a line underneath. */
export function FigureRow({
  figures,
}: {
  figures: { label: string; value: string; sub: string }[];
}) {
  return (
    <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {figures.map((x) => (
        <div key={x.label} className="rounded-card border border-border bg-surface px-4 py-3.5">
          <dt className="text-label font-bold tracking-[0.06em] text-ink-500 uppercase">
            {x.label}
          </dt>
          <dd className="mt-0.5 text-h2 font-bold text-ink-900">{x.value}</dd>
          {x.sub && <dd className="text-small text-ink-500">{x.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

const figureTones = {
  default: "bg-sunken text-ink-900",
  target: "bg-accent-tint text-accent",
  over: "bg-over-bg text-over",
};

/** A quiet tile inside a card: a caps label over one value. */
export function FigureTile({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: keyof typeof figureTones;
}) {
  return (
    <div className={cn("min-w-0 rounded-control px-3.5 py-2.5", figureTones[tone])}>
      <p className="text-label font-bold tracking-[0.05em] text-ink-500 uppercase">{label}</p>
      <p className="mt-0.5 text-body font-bold">{value}</p>
      {sub && <p className="text-small text-ink-500">{sub}</p>}
    </div>
  );
}

/** A card in the right-hand column. */
export function RailCard({
  title,
  aside,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex flex-wrap items-center gap-2 text-section font-bold text-ink-900">
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** Name on the left, value on the right, dashed lines between. */
export function FactList({ rows }: { rows: { name: string; value: ReactNode; note?: string }[] }) {
  return (
    <dl className="divide-y divide-dashed divide-border-strong text-small">
      {rows.map((r, i) => (
        <div key={`${r.name}-${i}`} className="py-2 first:pt-0 last:pb-0">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-ink-700">{r.name}</dt>
            <dd className="text-right font-bold text-ink-900 tabular-nums">{r.value}</dd>
          </div>
          {r.note && <dd className="text-caption text-ink-500">{r.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** A small caps label over a group of controls. */
export function Lab({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mt-4 mb-2 flex flex-wrap items-center gap-2 first:mt-0">
      <span className="text-label font-bold tracking-[0.06em] text-ink-500 uppercase">
        {children}
      </span>
      {aside && <span className="text-caption text-ink-500">{aside}</span>}
    </div>
  );
}

const chipTones = {
  neutral: "bg-sunken text-ink-700",
  healthy: "bg-healthy-bg text-healthy",
  watch: "bg-watch-bg text-watch",
  over: "bg-over-bg text-over",
  available: "bg-available-bg text-available",
} as const;

/** A small rounded label beside a name or heading. The words carry the meaning, not the colour. */
export function Chip({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof chipTones;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-5.5 items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-semibold",
        chipTones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Required() {
  return (
    <span className="ml-3 align-middle">
      <Chip tone="over">Required</Chip>
    </span>
  );
}

// A pill looks 32px high; on a phone or tablet its hit area reaches 44px.
export const pill =
  "relative inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1 text-body font-semibold transition-colors duration-(--duration-fast) active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 max-lg:after:absolute max-lg:after:inset-x-0 max-lg:after:-inset-y-1.5";
export const pillOn = "border-select bg-select text-on-select";
const pillAccent = "border-accent-fill bg-accent-fill text-on-accent";
export const pillOff = "border-border-strong bg-surface text-ink-900 hover:bg-sunken";

/** Choice pills: one answer (radio) or several (checkbox). Nothing is chosen until tapped. */
export function Pills({
  options,
  value,
  onChange,
  multi = false,
  tick = true,
  accent = false,
  label,
  disabled = false,
}: {
  options: readonly string[];
  value: string | string[];
  onChange: (next: string | string[]) => void;
  multi?: boolean;
  /** A tick inside each chosen pill, where several can be chosen. */
  tick?: boolean;
  /** Chosen pills in green, as in the session steps, rather than ink. */
  accent?: boolean;
  label: string;
  disabled?: boolean;
}) {
  const chosen = Array.isArray(value) ? value : value ? [value] : [];
  return (
    <div
      role={multi ? "group" : "radiogroup"}
      aria-label={label}
      className="flex flex-wrap gap-1.5"
    >
      {options.map((o) => {
        const on = chosen.includes(o);
        return (
          <button
            key={o}
            type="button"
            disabled={disabled}
            role={multi ? undefined : "radio"}
            aria-checked={multi ? undefined : on}
            aria-pressed={multi ? on : undefined}
            onClick={() => {
              if (!multi) return onChange(on ? "" : o);
              if (on) return onChange(chosen.filter((x) => x !== o));
              // "None" stands alone.
              if (o === "None") return onChange(["None"]);
              return onChange([...chosen.filter((x) => x !== "None"), o]);
            }}
            className={cn(pill, on ? (accent ? pillAccent : pillOn) : pillOff)}
          >
            {on && multi && tick && <Check className="size-3.5" aria-hidden="true" />}
            {o}
          </button>
        );
      })}
    </div>
  );
}

/** An add-something pill, dashed so it reads as an action rather than a choice. */
export function AddPill({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        pill,
        "border-dashed border-border-strong bg-surface text-accent hover:bg-accent-tint",
      )}
    >
      {children}
    </button>
  );
}

/** A tick card for declarations and consents. */
export function Tick({
  on,
  onChange,
  children,
  disabled = false,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn(
        "mb-2 flex w-full cursor-pointer items-start gap-3 rounded-control border p-3.5 text-left text-small text-ink-900 transition-colors duration-(--duration-fast) last:mb-0 disabled:cursor-not-allowed disabled:opacity-70",
        on
          ? "border-accent-fill bg-accent-tint shadow-[inset_0_0_0_1px_var(--color-accent-fill)]"
          : "border-border-strong bg-surface hover:bg-sunken",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex size-5 flex-none items-center justify-center rounded-[5px] border",
          on
            ? "border-accent-fill bg-accent-fill text-on-accent"
            : "border-border-strong bg-surface",
        )}
      >
        {on && <Check className="size-3.5" />}
      </span>
      <span className="min-w-0">{children}</span>
    </button>
  );
}

/** A 0 to 10 scale, or any list of numbers, as a row of buttons. */
export function Scale({
  value,
  onChange,
  label,
  values = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  format = (n) => String(n),
  disabled = false,
}: {
  value: number | null | undefined;
  onChange: (next: number | null) => void;
  label: string;
  values?: readonly number[];
  format?: (n: number) => string;
  disabled?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "grid gap-1.5 sm:grid-cols-[repeat(var(--scale),minmax(0,1fr))]",
        // On a phone a long scale wraps, so each number stays wide enough to tap.
        values.length > 10
          ? "grid-cols-6"
          : values.length > 6
            ? "grid-cols-5"
            : "grid-cols-[repeat(var(--scale),minmax(0,1fr))]",
      )}
      style={{ "--scale": values.length } as CSSProperties}
    >
      {values.map((n) => {
        const on = value === n;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(on ? null : n)}
            className={cn(
              "h-10 cursor-pointer rounded-control border text-small font-semibold tabular-nums transition-colors duration-(--duration-fast) disabled:cursor-not-allowed",
              on ? pillOn : pillOff,
            )}
          >
            {format(n)}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A text box that saves itself: after a pause in typing and when it loses focus. While it has
 * focus, a fresh copy from the server never overwrites what is being typed.
 */
export function SaveText({
  value,
  onSave,
  placeholder,
  rows = 3,
  label,
  single = false,
  disabled = false,
  type = "text",
  id,
}: {
  value: string;
  onSave: (next: string) => void;
  placeholder?: string;
  rows?: number;
  label: string;
  single?: boolean;
  disabled?: boolean;
  type?: "text" | "number";
  id?: string;
}) {
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);
  // A change made while the box isn't focused (Dictate, Write with AI) that the saved value hasn't
  // caught up with yet. It stays on screen until it has, so the next dictated phrase is added after
  // it instead of replacing it.
  const [local, setLocal] = useState<string | null>(null);
  if (local !== null && value === local) setLocal(null);
  const last = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = focused ? text : (local ?? value);
  const commit = (next: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (next === last.current) return;
    last.current = next;
    onSave(next);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const common = {
    id,
    "aria-label": label,
    placeholder,
    disabled,
    value: shown,
    onFocus: () => {
      setText(local ?? value);
      if (local === null) last.current = value;
      setFocused(true);
    },
    onBlur: () => {
      setFocused(false);
      commit(text);
    },
    onChange: (e: { target: { value: string } }) => {
      // A number field takes digits only; a plain text field never changes on scroll.
      const v = type === "number" ? e.target.value.replace(/\D/g, "") : e.target.value;
      setText(v);
      if (!focused) setLocal(v);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => commit(v), 900);
    },
  };
  return single ? (
    <input
      {...common}
      type="text"
      inputMode={type === "number" ? "numeric" : undefined}
      pattern={type === "number" ? "[0-9]*" : undefined}
      className={inputClass}
    />
  ) : (
    <textarea {...common} rows={rows} className={cn(textArea, "min-h-0")} />
  );
}

/** The items a signature still needs, each a link to where it's done. */
export function CheckList({
  items,
  onGo,
  muted = false,
}: {
  items: { label: string; tab: string; anchor: string }[];
  onGo: (tab: string, anchor: string) => void;
  muted?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((x) => (
        <li key={x.label}>
          <button
            type="button"
            onClick={() => onGo(x.tab, x.anchor)}
            className={cn(
              "flex w-full cursor-pointer items-center gap-2 rounded-control px-2.5 py-2 text-left text-small transition-colors duration-(--duration-fast)",
              muted
                ? "text-ink-700 hover:bg-sunken"
                : "border border-watch-dot/40 bg-watch-bg text-ink-900 hover:border-watch-dot",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 flex-none rounded-full",
                muted ? "bg-ink-400" : "bg-watch-dot",
              )}
            />
            {x.label}
          </button>
        </li>
      ))}
    </ul>
  );
}

export const note = "rounded-card border border-border bg-sunken px-4 py-3 text-small text-ink-700";
export const alertNote =
  "rounded-card border border-over/40 bg-over-bg px-4 py-3 text-small text-ink-900";
export const goodNote =
  "rounded-card border border-healthy-dot/40 bg-healthy-bg px-4 py-3 text-small text-ink-900";

/** One numbered part of a form, with whether it is done. */
export function NumberedPart({
  n,
  id,
  title,
  sub,
  status,
  children,
}: {
  n: number;
  id: string;
  title: string;
  sub?: string;
  status: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-40 rounded-card border border-border bg-surface p-5 max-sm:p-4"
    >
      <header className="mb-3 flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-7 flex-none items-center justify-center rounded-full bg-accent-fill text-small font-bold text-on-accent"
        >
          {n}
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
          <h2 className="text-section font-bold text-ink-900">{title}</h2>
          {sub && <p className="text-small text-ink-500">{sub}</p>}
        </div>
        {status}
      </header>
      {children}
    </section>
  );
}

export function PartStatus({ done }: { done: boolean }) {
  return done ? (
    <Chip tone="healthy">
      <Check className="size-3" strokeWidth={3} aria-hidden="true" /> Done
    </Chip>
  ) : (
    <Chip tone="watch">To do</Chip>
  );
}

/** A value that isn't typed here, shown in the shape of a field. */
export function ReadField({ children }: { children: ReactNode }) {
  return (
    <p className="flex min-h-10 items-center rounded-(--radius-field) border border-border bg-sunken px-3 text-small text-ink-700">
      {children}
    </p>
  );
}
