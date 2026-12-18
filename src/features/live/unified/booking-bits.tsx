"use client";

import { ArrowRight, CalendarSearch, TriangleAlert } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import { weekdays } from "@/lib/live/ot-flow";
import { slotLabel, todayInput } from "@/lib/live/time";
import type { BookingPreview, BookingSlot } from "@/lib/live/tplan";
import { alertNote, pill, pillOff, pillOn } from "./bits";
import { planDay } from "./plan-bits";

/**
 * What booking would do, from the server's own rules: the start dates the chosen weekday offers
 * and where each session would go. Reloads whenever a visit or the plan changes.
 */
export function useBookingPreview(
  /** Null until the plan has a count and an interval to work from. */
  planId: string | null,
  q: { day: number | null; time: string; start?: string | null },
) {
  const params = new URLSearchParams();
  if (q.day !== null) params.set("day", String(q.day));
  if (q.time) params.set("time", q.time);
  if (q.start) params.set("start", q.start);
  const res = useResource<{ preview: BookingPreview | null }>(
    planId ? `/api/care/plans/${planId}/booking?${params.toString()}` : null,
    (e) => e.type === "care",
  );
  return { preview: res.data?.preview ?? null, loading: res.loading, reload: res.reload };
}

/** The weekday sessions fall on; days the therapist doesn't work can't be chosen. */
export function DayChoice({
  value,
  workDays,
  onChange,
  disabled,
}: {
  value: number | null;
  workDays: number[] | null;
  onChange: (day: number) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="Which day" className="flex flex-wrap gap-1.5">
      {weekdays.map(([n, name]) => {
        const off = workDays !== null && !workDays.includes(n);
        const on = value === n;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled || off}
            title={off ? "Not one of your working days" : undefined}
            onClick={() => onChange(n)}
            className={cn(pill, on ? pillOn : pillOff, off && "line-through")}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The date the series starts on: the coming dates for the chosen day, the first free one picked
 * unless the therapist picks another. Dates that can't be booked say why.
 */
export function StartChoice({
  preview,
  onPick,
  disabled,
}: {
  preview: BookingPreview;
  onPick: (date: string) => void;
  disabled?: boolean;
}) {
  if (preview.fixedStart)
    return (
      <p className="text-small text-ink-500">
        The series started {planDay(preview.start)}. New sessions keep the same dates.
      </p>
    );
  const firstFree = preview.starts.find((s) => s.ok)?.date;
  return (
    <>
      <div role="radiogroup" aria-label="Starting" className="flex flex-wrap gap-1.5">
        {preview.starts.map((s) => {
          const on = s.date === preview.start;
          return (
            <button
              key={s.date}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled || !s.ok}
              title={s.reason || undefined}
              onClick={() => onPick(s.date)}
              className={cn(
                pill,
                "flex-col items-start gap-0 py-1.5 leading-tight",
                on ? pillOn : pillOff,
              )}
            >
              <span>{planDay(s.date)}</span>
              <span className={cn("text-caption font-normal", on ? "" : "text-ink-500")}>
                {s.ok ? (s.date === firstFree ? "First free" : "Free") : s.reason}
              </span>
            </button>
          );
        })}
      </div>
      {!firstFree && (
        <p className="mt-2 text-small text-over">
          None of the next {preview.starts.length} dates is free at {preview.time}. Try another time
          or another day.
        </p>
      )}
    </>
  );
}

const scheduleLink = (iso: string) =>
  `/therapist/schedule?view=day&date=${todayInput(new Date(iso))}`;

/**
 * Where each session would go before anything is booked: how many land at the usual time, which
 * move and why, and which can't be booked, each with free times to choose from instead. Nothing
 * is booked from here until the therapist picks a time.
 */
export function SlotIssues({
  preview,
  onBookOne,
  busy,
}: {
  preview: BookingPreview;
  /** Given once the plan is signed; before that the times are shown only. */
  onBookOne?: (iso: string) => void;
  busy?: boolean;
}) {
  const moved = preview.slots.filter((s) => s.state === "moved");
  const stuck = preview.slots.filter((s) => s.state === "conflict");
  if (!preview.slots.length) return null;
  const usual = preview.slots.length - moved.length - stuck.length;
  return (
    <div className="mt-3 flex flex-col gap-2">
      <p className="text-small text-ink-700" role="status">
        {[
          `${usual} at the usual time`,
          moved.length ? `${moved.length} moved to a nearby time` : "",
          stuck.length ? `${stuck.length} can't be booked` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {moved.length > 0 && (
        <ul aria-label="Moved sessions" className="flex flex-col gap-1 text-small">
          {moved.map((s) => (
            <li key={s.wanted} className="flex flex-wrap items-center gap-x-2 text-ink-700">
              <span className="text-ink-900">{slotLabel(s.wanted)}</span>
              <ArrowRight className="size-3.5 text-ink-500" aria-hidden="true" />
              <span className="font-semibold text-ink-900">{slotLabel(s.start ?? s.wanted)}</span>
              <span className="text-ink-500">· {s.reason}</span>
            </li>
          ))}
        </ul>
      )}
      {stuck.map((s) => (
        <Conflict key={s.wanted} s={s} onBookOne={onBookOne} busy={busy} />
      ))}
    </div>
  );
}

function Conflict({
  s,
  onBookOne,
  busy,
}: {
  s: BookingSlot;
  onBookOne?: (iso: string) => void;
  busy?: boolean;
}) {
  return (
    <div className={alertNote}>
      <p className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
        <span>
          <b>{slotLabel(s.wanted)} can&apos;t be booked:</b> {s.reason}. No free time within two
          working days of it.
        </span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2 pl-6">
        {s.alternatives.length > 0 && (
          <span className="text-caption text-ink-500">
            {onBookOne ? "Book instead:" : "Free instead:"}
          </span>
        )}
        {s.alternatives.map((a) =>
          onBookOne ? (
            <Button
              key={a}
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => onBookOne(a)}
            >
              {slotLabel(a)}
            </Button>
          ) : (
            <span
              key={a}
              className="rounded-tag border border-border-strong px-2 py-1 text-caption text-ink-700"
            >
              {slotLabel(a)}
            </span>
          ),
        )}
        <ButtonLink size="sm" variant="ghost" href={scheduleLink(s.wanted)}>
          <CalendarSearch className="size-4" aria-hidden="true" /> Open that day in Schedule
        </ButtonLink>
      </div>
    </div>
  );
}
