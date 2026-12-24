"use client";

import { Check, type LucideIcon } from "lucide-react";
import { type ReactNode } from "react";
import { NoteAssist, wantsAssist } from "@/components/ai/note-assist";
import { Field, inputClass } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { DateInput } from "@/components/ui/date-picker";

/**
 * A date typed as DD/MM/YYYY (always Australian order) or picked from the calendar. The value is
 * YYYY-MM-DD once the date is complete, otherwise empty.
 */
export function DateField({
  label,
  value,
  onChange,
  error,
  hint,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  required?: boolean;
}) {
  return (
    <Field label={required ? label : `${label} (optional)`} hint={hint} error={error}>
      <DateInput
        value={value}
        required={required}
        aria-label={label}
        aria-invalid={Boolean(error)}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/** A text input bound to a value, with its label, hint and error. */
export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  type = "text",
  required = false,
  max,
  min,
  placeholder,
  autoComplete = "off",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  type?: "text" | "email" | "tel" | "date";
  required?: boolean;
  max?: string;
  min?: string;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <Field label={required ? label : `${label} (optional)`} hint={hint} error={error}>
      {type === "date" ? (
        <DateInput
          value={value}
          min={min}
          max={max}
          required={required}
          aria-invalid={Boolean(error)}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          type={type}
          value={value}
          max={max}
          min={min}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          onChange={(e) => onChange(e.target.value)}
          className={cn(inputClass, error && "border-over")}
        />
      )}
    </Field>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  error,
  hint,
  rows = 4,
  required = false,
  placeholder,
  maxLength = 3000,
  assist,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  rows?: number;
  required?: boolean;
  placeholder?: string;
  maxLength?: number;
  /** Dictation and "Write with AI"; on by default for note fields. */
  assist?: boolean;
}) {
  return (
    <Field label={required ? label : `${label} (optional)`} hint={hint} error={error}>
      <textarea
        // Tells the app-wide writing help to leave this box alone too.
        data-no-assist={assist === false ? "" : undefined}
        value={value}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        onChange={(e) => onChange(e.target.value)}
        className={cn(inputClass, "h-auto py-2", error && "border-over")}
      />
      {(assist ?? wantsAssist(label)) && (
        <NoteAssist label={label} value={value} onChange={onChange} className="mt-1.5" />
      )}
    </Field>
  );
}

/** A row of choices as pills: one tap, always visible, works as a radio group. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
  hint,
}: {
  label: string;
  options: readonly T[];
  value: T | "";
  onChange: (value: T) => void;
  error?: string;
  hint?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-caption font-semibold text-ink-700">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        aria-invalid={Boolean(error)}
        className="flex flex-wrap gap-1.5"
      >
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            onClick={() => onChange(o)}
            className={cn(
              "flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-small transition-colors duration-160",
              value === o
                ? "border-accent-fill bg-accent-fill font-semibold text-on-accent"
                : "border-border-strong bg-surface text-ink-900 hover:border-accent hover:bg-accent-tint",
            )}
          >
            {value === o && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
            {o}
          </button>
        ))}
      </div>
      {error ? (
        <span className="text-caption font-medium text-over">{error}</span>
      ) : (
        hint && <span className="text-caption text-ink-500">{hint}</span>
      )}
    </div>
  );
}

/** A checkbox with a sentence beside it, for declarations and yes/no switches. */
export function Tick({
  checked,
  onChange,
  children,
  error,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  error?: string;
}) {
  return (
    <div>
      <label
        className={cn(
          "flex cursor-pointer items-start gap-3 rounded-control border px-3.5 py-3 text-small",
          checked ? "border-accent bg-accent-tint" : "border-border bg-surface",
          error && !checked && "border-over",
        )}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={Boolean(error && !checked)}
          className="mt-0.5 size-4 flex-none accent-(--color-accent-fill)"
        />
        <span className="text-ink-900">{children}</span>
      </label>
      {error && !checked && (
        <span className="mt-1 block text-caption font-medium text-over">{error}</span>
      )}
    </div>
  );
}

/** A titled group inside a form step. */
export function FormGroup({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description?: string;
  /** Sets the group apart in its own panel, for steps that ask several separate questions. */
  icon?: LucideIcon;
  children: ReactNode;
}) {
  if (Icon) {
    return (
      <fieldset className="rounded-card border border-border bg-surface p-5">
        <legend className="sr-only">{title}</legend>
        <div className="flex items-start gap-3">
          <span className="flex size-8 flex-none items-center justify-center rounded-control bg-sunken text-ink-700">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-section font-semibold text-ink-900">{title}</h3>
            {description && <p className="mt-0.5 text-small text-ink-700">{description}</p>}
          </div>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">{children}</div>
      </fieldset>
    );
  }
  return (
    <fieldset className="border-t border-border pt-5 first:border-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <h3 className="text-body font-semibold text-ink-900">{title}</h3>
      {description && <p className="mt-0.5 text-small text-ink-700">{description}</p>}
      <div className="mt-4 grid gap-4 md:grid-cols-2">{children}</div>
    </fieldset>
  );
}
