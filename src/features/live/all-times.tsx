"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import { shortDate, timeOfDay } from "@/lib/live/time";

const BRISBANE_MS = 10 * 3_600_000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The Brisbane calendar day of an instant as "YYYY-MM-DD". */
const dayOf = (iso: string) => new Date(Date.parse(iso) + BRISBANE_MS).toISOString().slice(0, 10);

const monthOf = (key: string) => key.slice(0, 7);

function monthTitle(month: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

function shiftMonth(month: string, by: number) {
  const [y = 1970, m = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** Day keys for a month grid that starts on Monday, padded with nulls for the leading blanks. */
function gridDays(month: string) {
  const first = new Date(`${month}-01T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
}

/**
 * "Show all dates" for one clinician: a month calendar of every open day, and the times for the
 * day you pick. The short list stays the quick path; this is for when none of those suit.
 */
export function AllTimes({
  endpoint,
  therapistId,
  therapistName,
  selected,
  onPick,
}: {
  /** Where the open times come from; a clinician booking for themselves uses their own route. */
  endpoint?: string;
  therapistId: string;
  therapistName: string;
  selected: string | null;
  onPick: (start: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const s of slots ?? []) map.set(dayOf(s), [...(map.get(dayOf(s)) ?? []), s]);
    return map;
  }, [slots]);
  const days = useMemo(() => [...byDay.keys()].sort(), [byDay]);

  async function load() {
    setError(null);
    try {
      const r = await api<{ slots: string[] }>(
        endpoint ?? `/api/care/therapists/${therapistId}/open-times?days=120`,
      );
      setSlots(r.slots);
      const first = r.slots[0] ? dayOf(r.slots[0]) : null;
      const start = selected ? dayOf(selected) : first;
      setMonth(start ? monthOf(start) : null);
      setDay(selected ? dayOf(selected) : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load the open times.");
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !slots) void load();
  }

  const last = days.at(-1);
  const firstMonth = days[0] ? monthOf(days[0]) : null;
  const lastMonth = last ? monthOf(last) : null;
  const times = day ? (byDay.get(day) ?? []) : [];

  return (
    <div className="mt-3">
      <Button variant="secondary" size="sm" aria-expanded={open} onClick={toggle}>
        <CalendarDays className="size-3.5" aria-hidden="true" />
        {open ? "Hide calendar" : "Show all dates"}
      </Button>
      {open && (
        <div
          className="mt-3 rounded-control border border-border bg-surface p-3"
          aria-label={`All open times for ${therapistName}`}
        >
          {error ? (
            <p role="alert" className="text-small text-over">
              {error}{" "}
              <button
                type="button"
                className="cursor-pointer underline"
                onClick={() => void load()}
              >
                Retry
              </button>
            </p>
          ) : !slots ? (
            <p role="status" className="text-small text-ink-500">
              Loading open times…
            </p>
          ) : days.length === 0 || !month ? (
            <p className="text-small text-ink-500">
              {therapistName} has no open times in the next four months.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-[minmax(0,280px)_1fr]">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    aria-label="Previous month"
                    disabled={month <= (firstMonth ?? month)}
                    onClick={() => setMonth(shiftMonth(month, -1))}
                    className="flex size-8 cursor-pointer items-center justify-center rounded-control border border-border-strong disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </button>
                  <p className="text-small font-semibold" aria-live="polite">
                    {monthTitle(month)}
                  </p>
                  <button
                    type="button"
                    aria-label="Next month"
                    disabled={month >= (lastMonth ?? month)}
                    onClick={() => setMonth(shiftMonth(month, 1))}
                    className="flex size-8 cursor-pointer items-center justify-center rounded-control border border-border-strong disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS.map((w) => (
                    <span key={w} className="text-label text-ink-500">
                      {w}
                    </span>
                  ))}
                  {gridDays(month).map((key, i) => {
                    if (!key) return <span key={`blank-${i}`} />;
                    const free = byDay.get(key)?.length ?? 0;
                    const picked = day === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={free === 0}
                        aria-pressed={picked}
                        aria-label={`${shortDate(`${key}T12:00:00+10:00`)}, ${
                          free ? `${free} open times` : "no open times"
                        }`}
                        onClick={() => setDay(key)}
                        className={cn(
                          "flex h-9 cursor-pointer flex-col items-center justify-center rounded-control text-caption font-semibold",
                          free === 0 && "cursor-not-allowed text-ink-500 opacity-40",
                          free > 0 && !picked && "border border-border-strong hover:border-accent",
                          picked && "bg-accent-fill text-on-accent",
                        )}
                      >
                        {Number(key.slice(8))}
                        {free > 0 && (
                          <span
                            aria-hidden="true"
                            className={cn(
                              "mt-0.5 size-1 rounded-full",
                              picked ? "bg-on-accent" : "bg-accent-fill",
                            )}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                {day ? (
                  <fieldset>
                    <legend className="mb-1.5 text-caption font-semibold text-ink-700">
                      {shortDate(`${day}T12:00:00+10:00`)}: {times.length} open{" "}
                      {times.length === 1 ? "time" : "times"}
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                      {times.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          aria-pressed={selected === slot}
                          onClick={() => onPick(slot)}
                          className={cn(
                            "cursor-pointer rounded-control border px-2.5 py-1.5 text-caption font-semibold",
                            selected === slot
                              ? "border-accent-fill bg-accent-fill text-on-accent"
                              : "border-border-strong bg-surface text-ink-900 hover:bg-canvas",
                          )}
                        >
                          {timeOfDay(slot)}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <p className="text-small text-ink-500">Pick a day with a dot to see its times.</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
