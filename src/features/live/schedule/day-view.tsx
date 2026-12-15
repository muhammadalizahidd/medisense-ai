"use client";

import { Car, CalendarPlus } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProgramTag, visitKinds } from "@/components/ui/care-tags";
import { cn } from "@/lib/cn";
import { publicHoliday } from "@/lib/live/holidays";
import {
  addDays,
  awayLabel,
  dayOf,
  dayTotals,
  freeBlocks,
  hm,
  hoursFor,
  leaveBy,
  minuteOf,
  type ScheduleVisit,
} from "@/lib/live/schedule-view";
import {
  clock12,
  dayNumber,
  hourLabel,
  kindTint,
  minutesOfVisit,
  visitLine,
  weekdayShort,
} from "./format";
import { useMinute } from "./now";
import { RailCard } from "./rail";
import type { ScheduleState } from "./state";

const HOUR_PX = 80;

/** The five days of the week as cards, so a day is one click away. */
export function WeekStrip({ s }: { s: ScheduleState }) {
  const data = s.data;
  if (!data) return null;
  const days = Array.from({ length: 5 }, (_, i) => addDays(s.week.from, i));
  return (
    <nav aria-label="Days of the week" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
      {days.map((day) => {
        const totals = dayTotals(
          s.live.filter((e) => dayOf(e.start) === day),
          data.blocks.filter((b) => dayOf(b.start) === day),
        );
        const on = day === s.focus;
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            onClick={() => s.go(day)}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-card border bg-surface px-4 py-3 text-left",
              on ? "border-2 border-accent-fill" : "border-border hover:bg-sunken",
            )}
          >
            <span className={cn("text-h2 font-bold", on ? "text-accent" : "text-ink-900")}>
              {dayNumber(day)}
            </span>
            <span className="min-w-0 text-small text-ink-700">
              <span className="block">{weekdayShort(day)}</span>
              <span className="block truncate">
                {publicHoliday(day) ??
                  awayLabel(day, data.away) ??
                  totals.label?.split(" · ")[0] ??
                  "No visits"}
              </span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}

export function DayView({ s, onBlock }: { s: ScheduleState; onBlock: () => void }) {
  const now = useMinute();
  const data = s.data;
  if (!data) return null;
  const day = s.focus;
  const holiday = publicHoliday(day);
  const open = hoursFor(day, data.hours);
  const visits = s.live
    .filter((e) => dayOf(e.start) === day)
    .sort((a, b) => a.start.localeCompare(b.start));
  const blocks = data.blocks.filter((b) => dayOf(b.start) === day);
  const from = Math.min(
    open?.start ?? 540,
    ...visits.map((e) => minuteOf(e.start) - (e.travelMinutes ?? 0)),
  );
  const to = Math.max(open?.end ?? 1020, ...visits.map((e) => minuteOf(e.end) || 1440));
  const start = Math.floor(from / 60) * 60;
  const end = Math.ceil(to / 60) * 60;
  const y = (min: number) => ((min - start) * HOUR_PX) / 60;
  const hours = Array.from({ length: (end - start) / 60 }, (_, i) => start / 60 + i);
  // A drive before a visit is time that can't be booked either, so the free stretch ends where it starts.
  const withDrive = data.events.map((e) =>
    e.travelMinutes
      ? { ...e, start: new Date(Date.parse(e.start) - e.travelMinutes * 60_000).toISOString() }
      : e,
  );
  const free = freeBlocks(day, withDrive, data.blocks, data.away, data.hours);
  const totals = dayTotals(visits, blocks);
  const drive = visits.reduce((n, e) => n + (e.travelMinutes ?? 0), 0);
  const freeMin = free.reduce((n, f) => n + (f.end - f.start) / 60_000, 0);
  const nowMin = now && dayOf(now) === day ? minuteOf(now) : null;
  const fmt = (ms: number) => clock12(ms);

  return (
    <>
      <section className="overflow-hidden rounded-card border border-border bg-surface">
        <div className="relative" style={{ height: ((end - start) * HOUR_PX) / 60 }}>
          {hours.map((h) => (
            <span key={h}>
              <i
                aria-hidden="true"
                className="absolute right-0 left-18 border-t border-border"
                style={{ top: y(h * 60) }}
              />
              <span
                className={cn(
                  "absolute left-0 w-14 pr-1 text-right text-small text-ink-700",
                  h === hours[0] ? "translate-y-1" : "-translate-y-1/2",
                )}
                style={{ top: y(h * 60) }}
              >
                {hourLabel(h)}
              </span>
            </span>
          ))}
          <div className="absolute inset-y-0 right-3 left-20">
            {(holiday || !open) && (
              <div className="hatch-closed absolute inset-0 flex items-center justify-center text-small font-semibold text-ink-700">
                {holiday ?? "Closed"}
              </div>
            )}
            {free.map((f) => {
              const a = minuteOf(f.start);
              const b = minuteOf(f.end - 1) + 1;
              const mins = (f.end - f.start) / 60_000;
              return (
                <div
                  key={f.start}
                  className="absolute inset-x-0 rounded-card border border-dashed border-border-strong bg-canvas/50 px-5 py-3"
                  style={{ top: y(a) + 4, height: y(b) - y(a) - 8 }}
                >
                  <p className="text-body font-semibold text-ink-900">
                    Free · {fmt(f.start)} – {fmt(f.end)}
                  </p>
                  <p className="text-small text-ink-700">
                    {visits.length === 0 && blocks.length === 0
                      ? "No visits booked"
                      : "Open for bookings · admin can book here"}
                  </p>
                  {mins >= 60 && (
                    <p className="mt-3 flex flex-wrap items-center gap-3 text-small font-semibold text-accent">
                      <span>Rule · {hm(mins)} free, good time for notes</span>
                      <Button size="sm" variant="primary" onClick={onBlock}>
                        <CalendarPlus className="size-4" aria-hidden="true" />
                        Plan it
                      </Button>
                    </p>
                  )}
                </div>
              );
            })}
            {visits.map((e) => {
              const st = minuteOf(e.start);
              const en = minuteOf(e.end) || 1440;
              const kind = visitKinds[e.kind];
              return (
                <div key={e.id}>
                  {e.travelMinutes ? (
                    <p
                      className="absolute flex items-center gap-2 border-l-2 border-dashed border-border-strong pl-3 text-small text-ink-700"
                      style={{
                        top: y(st - e.travelMinutes),
                        height: y(st) - y(st - e.travelMinutes),
                      }}
                    >
                      <Car className="size-3.5" aria-hidden="true" />
                      {leaveBy(e)}
                    </p>
                  ) : null}
                  <div
                    id={`visit-${e.id}`}
                    className={cn(
                      "absolute inset-x-0 flex items-center gap-4 rounded-card py-3 pr-5 pl-5",
                      kindTint[e.kind],
                      s.visit === e.id && "ring-2 ring-select",
                    )}
                    style={{ top: y(st), height: Math.max(72, y(en) - y(st)) }}
                  >
                    <span
                      aria-hidden="true"
                      className={cn("absolute inset-y-0 left-0 w-1.5 rounded-l-card", kind.bar)}
                    />
                    <button
                      type="button"
                      onClick={() => s.setVisit(e.id)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <span className={cn("block text-small font-semibold", kind.text)}>
                        {clock12(e.start)} – {clock12(e.end)} · {minutesOfVisit(e)} min
                      </span>
                      <span data-no-photo className="block truncate text-h2 font-bold text-ink-900">
                        {e.patient}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-2 text-small text-ink-700">
                        {visitLine(e)}
                        {e.program && <ProgramTag program={e.program} />}
                        {e.setting}
                        {e.suburb ? ` · ${e.suburb}` : ""}
                      </span>
                    </button>
                    {dayOf(e.start) === s.today && e.rawStatus === "booked" ? (
                      <ButtonLink variant="primary" href={`/therapist/sessions/${e.id}`}>
                        Start visit
                      </ButtonLink>
                    ) : (
                      <Button variant="secondary" onClick={() => s.setVisit(e.id)}>
                        Open
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
            {blocks.map((b) => (
              <div
                key={b.id}
                className="absolute inset-x-0 rounded-control bg-sunken px-5 py-2 text-small text-ink-700"
                style={{
                  top: y(minuteOf(b.start)),
                  height: Math.max(36, y(minuteOf(b.end) || 1440) - y(minuteOf(b.start))),
                }}
              >
                <span className="font-semibold text-ink-900">{b.kind}</span> ·{" "}
                {fmt(Date.parse(b.start))} – {fmt(Date.parse(b.end))}
                {b.note && ` · ${b.note}`}
              </div>
            ))}
            {nowMin !== null && nowMin >= start && nowMin <= end && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-over"
                style={{ top: y(nowMin) }}
              >
                <i className="absolute -top-1 -left-1.5 size-2.5 rounded-full bg-over" />
              </div>
            )}
          </div>
        </div>
        <p className="border-t border-border px-5 py-3.5 text-small text-ink-700">
          {new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "long" }).format(
            new Date(`${day}T00:00:00Z`),
          )}
          {" · "}
          {totals.label ?? "no visits"}
          {drive > 0 && ` · drive ${hm(drive)}`}
          {` · ${hm(freeMin)} free`}
        </p>
      </section>
    </>
  );
}

/** The next visit of the day, with where it is and what to watch for. */
export function NextVisitCard({ s }: { s: ScheduleState }) {
  const now = useMinute() ?? 0;
  const day = s.focus;
  const visits = s.live
    .filter((e) => dayOf(e.start) === day && e.rawStatus === "booked")
    .sort((a, b) => a.start.localeCompare(b.start));
  const next: ScheduleVisit | undefined =
    visits.find((e) => Date.parse(e.start) > now) ?? visits[0];
  if (!next) return null;
  const until = Math.round((Date.parse(next.start) - now) / 60_000);
  const safety = [
    ...next.flags.filter((f) => f.kind === "risk").map((f) => f.label),
    ...next.readiness.filter((r) => r.id === "access").map((r) => r.label),
  ];
  return (
    <RailCard title={`Next: ${next.patient}`}>
      {until > 0 && dayOf(now) === day && (
        <p className="-mt-2 mb-3 text-small font-semibold text-accent">in {hm(until)}</p>
      )}
      <dl className="flex flex-col gap-2 text-small">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-700">Where</dt>
          <dd className="text-right font-semibold text-ink-900">
            {next.setting === "Telehealth"
              ? "Video visit"
              : next.site?.address || next.suburb || next.location}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-700">Safety</dt>
          <dd className="text-right font-semibold text-ink-900">
            {safety.length ? safety.join(" · ") : "Nothing flagged"}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-700">Before the visit</dt>
          <dd className="text-right font-semibold text-ink-900">
            {next.readiness.map((r) => r.label).join(" · ")}
          </dd>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <ButtonLink size="sm" variant="primary" href={`/therapist/sessions/${next.id}`}>
          Start visit
        </ButtonLink>
        <ButtonLink size="sm" variant="secondary" href={`/therapist/patients/${next.clientId}`}>
          Open patient
        </ButtonLink>
        <Button size="sm" variant="secondary" onClick={() => s.setVisit(next.id)}>
          Details
        </Button>
      </div>
    </RailCard>
  );
}
