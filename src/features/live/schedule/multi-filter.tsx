"use client";

import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export type MultiOption<T extends string> = { id: T; label: string; icon?: LucideIcon };

/**
 * A filter chip that opens a short list of tick boxes. None ticked means no filter. Escape closes
 * it and returns focus to the chip; a click anywhere else closes it too.
 */
export function MultiFilter<T extends string>({
  label,
  icon: Icon,
  options,
  value,
  onChange,
}: {
  label: string;
  icon?: LucideIcon;
  options: MultiOption<T>[];
  value: T[];
  onChange: (next: T[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const chosen = options.filter((o) => value.includes(o.id));
  const text =
    chosen.length === 0
      ? label
      : chosen.length === 1
        ? (chosen[0]?.label ?? label)
        : `${label} · ${chosen.length}`;

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border bg-surface px-4 text-small font-semibold whitespace-nowrap transition-colors duration-160 ease-out hover:bg-sunken",
          chosen.length ? "border-select text-ink-900" : "border-border-strong text-ink-900",
        )}
      >
        {Icon && <Icon className="size-4 flex-none text-ink-700" aria-hidden="true" />}
        {text}
        <ChevronDown className="size-3.5 flex-none text-ink-500" aria-hidden="true" />
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label={label}
          className="absolute top-full right-0 z-30 mt-2 flex min-w-52 flex-col gap-0.5 rounded-card border border-border bg-surface p-2 shadow-overlay"
        >
          {options.map((o) => {
            const on = value.includes(o.id);
            return (
              <label
                key={o.id}
                className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-small text-ink-900 hover:bg-sunken"
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-4.5 flex-none items-center justify-center rounded-[5px] border peer-focus-visible:shadow-focus",
                    on
                      ? "border-accent-fill bg-accent-fill text-on-accent"
                      : "border-border-strong",
                  )}
                >
                  {on && <Check className="size-3" />}
                </span>
                {o.icon && <o.icon className="size-4 flex-none text-ink-500" aria-hidden="true" />}
                {o.label}
              </label>
            );
          })}
          {value.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="mt-1 h-8 cursor-pointer rounded-control px-2.5 text-left text-caption font-semibold text-accent hover:bg-sunken"
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}
