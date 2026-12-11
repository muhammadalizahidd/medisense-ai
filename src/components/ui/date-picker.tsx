"use client";

import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { Select } from "./select";

/** Shaped like a native change event, so screens can swap `<input type="date">` without other edits. */
export type DateChange = { target: { value: string } };

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY = 86_400_000;

const isDay = (v: string | undefined): v is string => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
const keyOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const timeOf = (v: string) => Date.parse(`${v}T00:00:00Z`);

/** Today in Brisbane, which has no daylight saving. */
function todayKey() {
  return keyOf(Date.now() + 10 * 3_600_000);
}

function label(v: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(timeOf(v));
}

/**
 * Screens pass the class of the input they replaced; only its size is kept, so every date field
 * looks the same. A short one (h-8/h-9) is a compact filter.
 */
function sizeOf(className = "") {
  const compact = /(^|\s)h-(8|9)(\s|$)/.test(className);
  const width = className.split(/\s+/).filter((c) => /^(min-|max-)?w-/.test(c));
  return { compact, width: width.length ? width.join(" ") : compact ? "w-44" : "w-full" };
}

const field =
  "flex items-center gap-2 rounded-(--radius-field) border border-border-strong bg-surface px-3 text-left text-small text-ink-900 transition-colors duration-(--duration-fast) hover:border-accent focus-within:border-accent focus-within:shadow-focus data-disabled:cursor-not-allowed data-disabled:bg-sunken data-disabled:text-ink-500 data-invalid:border-over";

/** `2026-10-20` as `20/10/2026`. */
const typed = (v: string) => (isDay(v) ? `${v.slice(8)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : "");

/** Digits only, shown as DD/MM/YYYY; the slashes appear as the next part starts. */
function mask(digits: string) {
  const d = digits.slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("/");
}

/** A typed `DD/MM/YYYY` as `YYYY-MM-DD`, or empty when it isn't a real day. */
function parseTyped(text: string) {
  const digits = text.replace(/\D/g, "");
  if (digits.length !== 8) return "";
  const iso = `${digits.slice(4)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(t) || keyOf(t) !== iso ? "" : iso;
}

/**
 * A designed date picker that takes and gives `YYYY-MM-DD`, like a native date input. Weeks start
 * on Monday; days outside `min`/`max` can't be chosen. The calendar opens over everything, so a
 * sheet or card never cuts it off, and it works from the keyboard.
 */
export function DateInput({
  value,
  onChange,
  min,
  max,
  id,
  className,
  disabled,
  required,
  placeholder = "DD/MM/YYYY",
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  muted,
}: {
  value: string;
  onChange?: (event: DateChange) => void;
  min?: string;
  max?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  /** Days that can still be chosen but matter less (a day off): shown faded, with the reason. */
  muted?: (day: string) => string | null;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(() => typed(value));
  const [seen, setSeen] = useState(value);
  // A value set from outside (the calendar, a saved draft) replaces what's typed.
  if (seen !== value) {
    setSeen(value);
    setText(typed(value));
  }
  const gridId = useId();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"days" | "months" | "years">("days");
  // The first year of the 20 shown in the years view.
  const [yearsFrom, setYearsFrom] = useState(0);
  const [month, setMonth] = useState(() => (isDay(value) ? value : todayKey()).slice(0, 7));
  const [focus, setFocus] = useState(isDay(value) ? value : todayKey());
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });

  const size = sizeOf(className);
  const lo = isDay(min) ? min : undefined;
  const hi = isDay(max) ? max : undefined;
  const allowed = (d: string) => (!lo || d >= lo) && (!hi || d <= hi);
  const today = todayKey();

  const full = text.replace(/\D/g, "").length === 8;
  const invalidTyped = full && !(isDay(value) && allowed(value));

  function onType(raw: string) {
    let digits = raw.replace(/\D/g, "").slice(0, 8);
    // "5/" means the 5th: a separator after a lone day or month digit pads it.
    if (/\D$/.test(raw) && (digits.length === 1 || digits.length === 3)) {
      digits = `${digits.slice(0, -1)}0${digits.slice(-1)}`;
    }
    setText(mask(digits));
    const iso = parseTyped(digits);
    const next = iso && allowed(iso) ? iso : "";
    // Partial or impossible dates read as empty, like a native date input.
    setSeen(next);
    if (next !== value) onChange?.({ target: { value: next } });
  }

  function measure() {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 312;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const below = window.innerHeight - rect.bottom;
    setPlace(
      below < 400 && rect.top > below
        ? { left, bottom: window.innerHeight - rect.top + 6 }
        : { left, top: rect.bottom + 6 },
    );
  }

  function show() {
    if (disabled) return;
    const start = isDay(value) ? value : lo && today < lo ? lo : hi && today > hi ? hi : today;
    measure();
    setMonth(start.slice(0, 7));
    setFocus(start);
    setView("days");
    setOpen(true);
  }

  function choose(d: string) {
    if (!allowed(d)) return;
    if (d !== value) onChange?.({ target: { value: d } });
    setOpen(false);
    button.current?.focus();
  }

  function shiftMonth(by: number) {
    const next = new Date(
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1),
    );
    setMonth(keyOf(next.getTime()).slice(0, 7));
  }

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      // The year list opens in its own layer; picking from it isn't a click outside.
      if ((target as Element).closest?.('[role="listbox"]')) return;
      if (!pop.current?.contains(target) && !box.current?.contains(target)) setOpen(false);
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
    if (open && view === "days") {
      pop.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
    }
  }, [open, view, focus, month]);

  function onGridKey(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (event.key === "Escape") {
      // Closes only the calendar, not a sheet it sits in.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
      return;
    }
    const by = moves[event.key];
    if (by === undefined || view !== "days") return;
    event.preventDefault();
    const next = keyOf(timeOf(focus) + by * DAY);
    setFocus(next);
    if (next.slice(0, 7) !== month) setMonth(next.slice(0, 7));
  }

  // Six Monday-first weeks around the month on show.
  const first = timeOf(`${month}-01`);
  const lead = (new Date(first).getUTCDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => keyOf(first + (i - lead) * DAY));
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7));
  const yearOutside = (y: number) =>
    Boolean((lo && y < Number(lo.slice(0, 4))) || (hi && y > Number(hi.slice(0, 4))));
  const pageYears = Array.from({ length: 20 }, (_, i) => yearsFrom + i);
  const step = (dir: 1 | -1) =>
    view === "days"
      ? shiftMonth(dir)
      : view === "months"
        ? shiftMonth(12 * dir)
        : setYearsFrom((f) => f + 20 * dir);

  return (
    <>
      <div
        ref={box}
        data-invalid={ariaInvalid || invalidTyped || undefined}
        data-disabled={disabled || undefined}
        className={cn(
          field,
          size.compact ? "h-9 rounded-control px-2.5" : "h-10",
          size.width,
          open && "border-accent shadow-focus",
        )}
      >
        <button
          ref={button}
          type="button"
          aria-label={ariaLabel ? `${ariaLabel}: open calendar` : "Open calendar"}
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : show())}
          className="grid size-6 flex-none cursor-pointer place-items-center rounded-control outline-none focus-visible:shadow-focus disabled:cursor-not-allowed"
        >
          <CalendarDays
            className={cn("size-4", open ? "text-accent" : "text-ink-500")}
            aria-hidden="true"
          />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid || invalidTyped || undefined}
          placeholder={placeholder}
          disabled={disabled}
          value={text}
          onChange={(e) => onType(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              show();
            }
          }}
          className="min-w-0 flex-1 bg-transparent tabular-nums outline-none placeholder:text-ink-400 disabled:cursor-not-allowed"
        />
      </div>
      {open &&
        createPortal(
          <div
            ref={pop}
            role="dialog"
            aria-label={ariaLabel ?? "Choose a date"}
            style={{ left: place.left, top: place.top, bottom: place.bottom }}
            className="fixed z-[65] w-78 rounded-card border border-border bg-raised p-3 text-small text-ink-900 shadow-overlay"
            onKeyDown={onGridKey}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label={
                  view === "days"
                    ? "Previous month"
                    : view === "months"
                      ? "Previous year"
                      : "Earlier years"
                }
                onClick={() => step(-1)}
                className="grid size-8 cursor-pointer place-items-center rounded-control text-ink-700 hover:bg-accent-tint hover:text-accent"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  // Days, then months, then years: each tap zooms out one step.
                  if (view === "days") setView("months");
                  else if (view === "months") {
                    setYearsFrom(year - (year % 20));
                    setView("years");
                  } else setView("days");
                }}
                className="cursor-pointer rounded-control px-2 py-1 text-section font-semibold hover:bg-accent-tint hover:text-accent"
              >
                {view === "days"
                  ? `${MONTHS[mon - 1]} ${year}`
                  : view === "months"
                    ? year
                    : `${yearsFrom}–${yearsFrom + 19}`}
              </button>
              <button
                type="button"
                aria-label={
                  view === "days" ? "Next month" : view === "months" ? "Next year" : "Later years"
                }
                onClick={() => step(1)}
                className="grid size-8 cursor-pointer place-items-center rounded-control text-ink-700 hover:bg-accent-tint hover:text-accent"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>

            {view === "years" ? (
              <div className="grid grid-cols-4 gap-1.5">
                {pageYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    disabled={yearOutside(y)}
                    onClick={() => {
                      setMonth(`${y}-${String(mon).padStart(2, "0")}`);
                      setView("months");
                    }}
                    className={cn(
                      "h-10 cursor-pointer rounded-control text-small font-medium tabular-nums transition-colors hover:bg-accent-tint hover:text-accent disabled:cursor-not-allowed disabled:text-ink-400 disabled:hover:bg-transparent",
                      y === year &&
                        "bg-accent-fill text-on-accent hover:bg-accent-fill-hover hover:text-on-accent",
                    )}
                  >
                    {y}
                  </button>
                ))}
              </div>
            ) : view === "months" ? (
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setYearsFrom(year - (year % 20));
                    setView("years");
                  }}
                  className="flex h-10 cursor-pointer items-center justify-between rounded-control border border-border-strong bg-surface px-3 text-small font-medium text-ink-900 hover:border-accent"
                >
                  Year: {year}
                  <ChevronRight className="size-4 text-ink-500" aria-hidden="true" />
                </button>
                <div className="grid grid-cols-3 gap-1.5">
                  {MONTHS.map((m, i) => {
                    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
                    const blocked = (lo && key < lo.slice(0, 7)) || (hi && key > hi.slice(0, 7));
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={Boolean(blocked)}
                        onClick={() => {
                          setMonth(key);
                          setView("days");
                        }}
                        className={cn(
                          "h-10 cursor-pointer rounded-control text-small font-medium transition-colors hover:bg-accent-tint hover:text-accent disabled:cursor-not-allowed disabled:text-ink-400 disabled:hover:bg-transparent",
                          key === month &&
                            "bg-accent-fill text-on-accent hover:bg-accent-fill-hover hover:text-on-accent",
                        )}
                      >
                        {m.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div role="grid" id={gridId} aria-label={`${MONTHS[mon - 1]} ${year}`}>
                <div role="row" className="grid grid-cols-7 pb-1">
                  {WEEKDAYS.map((d) => (
                    <span
                      key={d}
                      role="columnheader"
                      className="grid h-8 place-items-center text-caption font-semibold text-ink-500"
                    >
                      {d}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-y-1">
                  {cells.map((d) => {
                    const inMonth = d.slice(0, 7) === month;
                    const ok = allowed(d);
                    const selected = d === value;
                    const quiet = ok && !selected ? (muted?.(d) ?? null) : null;
                    return (
                      <button
                        key={d}
                        type="button"
                        role="gridcell"
                        data-day={d}
                        tabIndex={d === focus ? 0 : -1}
                        aria-selected={selected}
                        aria-disabled={!ok || undefined}
                        aria-label={quiet ? `${label(d)}, ${quiet}` : label(d)}
                        title={quiet ?? undefined}
                        onClick={() => choose(d)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            choose(d);
                          }
                        }}
                        className={cn(
                          "relative mx-auto grid size-9 place-items-center rounded-full text-small tabular-nums transition-colors outline-none focus-visible:shadow-focus",
                          ok
                            ? "cursor-pointer"
                            : "cursor-not-allowed text-ink-400 line-through decoration-ink-400/60",
                          ok && !selected && "hover:bg-accent-tint hover:text-accent",
                          ok && !inMonth && !selected && "text-ink-500",
                          ok && inMonth && !selected && !quiet && "text-ink-900",
                          quiet && "text-ink-400",
                          selected && "bg-accent-fill font-semibold text-on-accent",
                          d === today &&
                            !selected &&
                            "font-semibold text-accent ring-1 ring-accent",
                        )}
                      >
                        {Number(d.slice(8))}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
              {!required && isDay(value) ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange?.({ target: { value: "" } });
                    setOpen(false);
                    button.current?.focus();
                  }}
                  className="cursor-pointer rounded-control px-2 py-1 text-caption font-semibold text-ink-700 hover:bg-sunken"
                >
                  Clear
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={!allowed(today)}
                onClick={() => choose(today)}
                className="cursor-pointer rounded-control px-2.5 py-1 text-caption font-semibold text-accent hover:bg-accent-tint disabled:cursor-not-allowed disabled:text-ink-400 disabled:hover:bg-transparent"
              >
                Today
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

const SLOTS = Array.from({ length: 96 }, (_, i) => {
  const h = Math.floor(i / 4);
  const m = (i % 4) * 15;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
});

function timeLabel(hm: string) {
  const h = Number(hm.slice(0, 2));
  const m = Number(hm.slice(3, 5));
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/**
 * A date and a time together, as `YYYY-MM-DDTHH:mm` like a native datetime-local input. The date
 * uses the designed calendar and the time a list in 15-minute steps.
 */
export function DateTimeInput({
  value,
  onChange,
  min,
  max,
  id,
  className,
  disabled,
  required,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
}: {
  value: string;
  onChange?: (event: DateChange) => void;
  min?: string;
  max?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
}) {
  const date = value.slice(0, 10);
  const time = value.slice(11, 16);
  const minDay = min?.slice(0, 10);
  const maxDay = max?.slice(0, 10);
  const slots = SLOTS.filter(
    (s) =>
      (!min || !date || date !== minDay || s >= min.slice(11, 16)) &&
      (!max || !date || date !== maxDay || s <= max.slice(11, 16)),
  );
  if (time && !slots.includes(time)) slots.push(time);
  slots.sort();
  const size = sizeOf(className);
  const set = (d: string, t: string) =>
    onChange?.({ target: { value: d ? `${d}T${t || slots[0] || "09:00"}` : "" } });
  return (
    <span
      className={cn(
        "grid gap-2",
        size.compact ? "grid-cols-[1fr_7.5rem]" : "grid-cols-[1fr_8.5rem]",
        size.compact && size.width === "w-44" ? "w-full" : size.width,
      )}
    >
      <DateInput
        id={id}
        value={date}
        min={minDay}
        max={maxDay}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel}: date` : "Date"}
        aria-invalid={ariaInvalid}
        className={size.compact ? "h-9 w-full" : undefined}
        onChange={(e) => set(e.target.value, time)}
      />
      <span className="relative">
        <Clock
          className="pointer-events-none absolute top-1/2 left-3 z-[1] size-4 -translate-y-1/2 text-ink-500"
          aria-hidden="true"
        />
        <Select
          aria-label={ariaLabel ? `${ariaLabel}: time` : "Time"}
          className={size.compact ? "h-9 pl-9" : "h-10 pl-9"}
          disabled={disabled || !date}
          value={time}
          onChange={(e) => set(date, e.target.value)}
        >
          {!time && <option value="">Time</option>}
          {slots.map((s) => (
            <option key={s} value={s}>
              {timeLabel(s)}
            </option>
          ))}
        </Select>
      </span>
    </span>
  );
}
