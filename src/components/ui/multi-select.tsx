"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { fits, toggled } from "@/lib/filters";
import { portalHost } from "./portal-host";
import { optionsOf } from "./select";

const field =
  "h-9 w-full rounded-control border border-border-strong bg-raised px-3 text-small text-ink-900";
const chipField =
  "h-8 w-auto rounded-full border border-border-strong bg-surface px-3 text-small font-semibold text-ink-900";

export { fits, toggled };

/**
 * A filter that takes several choices, drawn like Select. It reads the same `<option>` children; an
 * option with an empty value names the state where nothing is chosen. The list stays open while
 * choices are ticked, so picking three things is three clicks.
 */
export function MultiSelect<T extends string = string>({
  value,
  onChange,
  children,
  className,
  id,
  disabled,
  "aria-label": ariaLabel,
  lead,
  prefix,
  chip = false,
}: {
  value: readonly T[];
  onChange: (value: T[]) => void;
  children: ReactNode;
  className?: string;
  id?: string;
  disabled?: boolean;
  "aria-label"?: string;
  lead?: ReactNode;
  /** Names what is chosen inside the control: "Therapy: All". */
  prefix?: string;
  /** A round filter chip rather than a form field. */
  chip?: boolean;
}) {
  const given = optionsOf(children);
  const everything = given.find((o) => o.value === "")?.label ?? "All";
  const options = given.filter((o) => o.value !== "");
  const listId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
  }>({ left: 0, width: 0 });

  const chosen = options.filter((o) => (value as readonly string[]).includes(o.value));
  const label =
    chosen.length === 0
      ? everything
      : chosen.length === 1
        ? (chosen[0]?.label ?? "")
        : `${chosen.length} chosen`;

  function measure() {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.max(rect.width, 232);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const below = window.innerHeight - rect.bottom;
    setPlace(
      below < 320 && rect.top > below
        ? { left, width, bottom: window.innerHeight - rect.top + 6 }
        : { left, width, top: rect.bottom + 6 },
    );
  }

  function toggle(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(toggled(value, option.value as T));
  }

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    const onMove = () => measure();
    window.addEventListener("mousedown", onDown);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, listId]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (!open) {
      if (key === "ArrowDown" || key === "ArrowUp") {
        event.preventDefault();
        measure();
        setOpen(true);
      }
      return;
    }
    if (key === "Escape") {
      // Closes only the list, not a panel the filter sits in.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (key === "Tab") {
      setOpen(false);
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      const by = key === "ArrowDown" ? 1 : -1;
      if (options.length) setActive((a) => (a + by + options.length) % options.length);
    } else if (key === "Home" || key === "End") {
      event.preventDefault();
      setActive(key === "Home" ? 0 : Math.max(0, options.length - 1));
    } else if (key === "Enter" || key === " ") {
      event.preventDefault();
      toggle(active);
    } else if (key.length === 1 && /\S/.test(key)) {
      const now = event.timeStamp;
      const text = now - typed.current.at < 700 ? typed.current.text + key : key;
      typed.current = { text: text.toLowerCase(), at: now };
      const match = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (match >= 0) setActive(match);
    }
  }

  return (
    <>
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-label={
          ariaLabel
            ? `${ariaLabel}: ${chosen.map((o) => o.label).join(", ") || everything}`
            : undefined
        }
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && options.length ? `${listId}-${active}` : undefined}
        disabled={disabled}
        title={chosen.length > 1 ? chosen.map((o) => o.label).join(", ") : undefined}
        onClick={() => {
          if (!open) measure();
          setOpen(!open);
        }}
        onKeyDown={onKeyDown}
        className={cn(
          // A width given by the page replaces the full-width default.
          chip
            ? chipField
            : /(^|\s)(w-|min-w-)/.test(className ?? "")
              ? field.replace("w-full", "")
              : field,
          className,
          "flex cursor-pointer items-center justify-between gap-2 text-left transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50",
          (open || chosen.length > 0) && "border-accent",
          open && "shadow-focus",
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {lead}
          <span className="truncate">
            {prefix && `${prefix}: `}
            {label}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "size-4 flex-none text-ink-500 transition-transform duration-160",
            open && "rotate-180 text-accent",
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom }}
            className="fixed z-[60] overflow-hidden rounded-card border border-border bg-raised text-small text-ink-900 shadow-overlay"
          >
            <ul
              id={listId}
              role="listbox"
              aria-multiselectable="true"
              aria-label={ariaLabel ?? prefix}
              className="max-h-72 overflow-y-auto p-1.5"
            >
              {options.length === 0 && (
                <li className="px-3 py-2 text-ink-500">Nothing to choose from yet.</li>
              )}
              {options.map((option, index) => {
                const on = (value as readonly string[]).includes(option.value);
                return (
                  <li
                    key={option.value}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={on}
                    aria-disabled={option.disabled || undefined}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => toggle(index)}
                    className={cn(
                      "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-control px-2.5 py-1.5",
                      index === active && "bg-accent-tint",
                      option.disabled && "cursor-not-allowed opacity-45",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "inline-flex size-4.5 flex-none items-center justify-center rounded-[5px] border",
                        on
                          ? "border-accent-fill bg-accent-fill text-on-accent"
                          : "border-border-strong bg-surface",
                      )}
                    >
                      {on && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                    <span className={cn("min-w-0", on && "font-semibold")}>{option.label}</span>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between border-t border-border px-3 py-2 text-caption">
              <span className="text-ink-500">
                {chosen.length ? `${chosen.length} chosen` : everything}
              </span>
              <button
                type="button"
                disabled={!chosen.length}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onChange([])}
                className="cursor-pointer font-semibold text-accent disabled:cursor-default disabled:text-ink-400"
              >
                Clear
              </button>
            </div>
          </div>,
          portalHost(),
        )}
    </>
  );
}
