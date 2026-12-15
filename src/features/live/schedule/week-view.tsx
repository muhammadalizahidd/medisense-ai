"use client";

import { Car, Plane, Video } from "lucide-react";
import { useMemo } from "react";
import { ProgramTag, SettingTag, visitKinds } from "@/components/ui/care-tags";
import { cn } from "@/lib/cn";
import { publicHoliday } from "@/lib/live/holidays";
import {
  addDays,
  atMinute,
  awayLabel,
  dayOf,
  dayTotals,
  hoursFor,
  minuteOf,
  weekdayOf,
  type AwayDto,
  type ScheduleBlockDto,
  type ScheduleRequestDto,
  type ScheduleVisit,
} from "@/lib/live/schedule-view";
import {
  clock12,
  clockBare,
  dayNumber,
  hourLabel,
  kindTint,
  spanBare,
  visitLine,
  weekdayShort,
} from "./format";
import { useMinute } from "./now";
import type { ScheduleState } from "./state";

const HOUR_PX = 108;
const GUTTER = "4.5rem";

/** The short word a block carries when something is open on it. */
function flagOf(e: ScheduleVisit, asks: ScheduleRequestDto | undefined) {
  if (asks?.to.start) return `Asks ${clockBare(asks.to.start)}`;
  const open = e.readiness.find((r) => r.id !== "ready");
  if (!open) return null;
  return {
    consent: "Consent",
    address: "Address",
    access: "Access",
    confirm: "Unconfirmed",
    change: "Change req.",
  }[open.id as "consent" | "address" | "access" | "confirm" | "change"];
}

/** Side-by-side lanes for visits that overlap in one day. */
function lanes(items: { start: number; end: number }[]) {
  const order = items
    .map((_, i) => i)
    .sort((a, b) => (items[a]?.start ?? 0) - (items[b]?.start ?? 0));
  const ends: number[] = [];
  const lane = new Map<number, number>();
  for (const i of order) {
    const it = items[i];
    if (!it) continue;
    let l = ends.findIndex((end) => end <= it.start);
    if (l === -1) l = ends.length;
    ends[l] = it.end;
    lane.set(i, l);
  }
  return { lane, count: Math.max(1, ends.length) };
}

function awayWindow(a: AwayDto, day: string): { from: number; to: number } | null {
  if (day < a.from || day > a.to) return null;
  return {
    from: day === a.from && a.startMin !== null ? a.startMin : 0,
    to: day === a.to && a.endMin !== null ? a.endMin : 1440,
  };
}

export function WeekView({ s }: { s: ScheduleState }) {
  const now = useMinute();
  const data = s.data;
  const monday = s.week.from;
  const days = useMemo(() => {
    const five = Array.from({ length: 5 }, (_, i) => addDays(monday, i));
    const weekend = [addDays(monday, 5), addDays(monday, 6)].filter((d) =>
      s.live.some((e) => dayOf(e.start) === d),
    );
    return [...five, ...weekend];
  }, [monday, s.live]);

  // Nine to five, stretched when a visit or block runs outside it.
  const [from, to] = useMemo(() => {
    let lo = 9 * 60;
    let hi = 17 * 60;
    for (const e of s.live) {
      if (!days.includes(dayOf(e.start))) continue;
      lo = Math.min(lo, minuteOf(e.start) - (e.travelMinutes ?? 0));
      hi = Math.max(hi, minuteOf(e.end) || 1440);
    }
    for (const b of data?.blocks ?? []) {
      if (!days.includes(dayOf(b.start))) continue;
      lo = Math.min(lo, minuteOf(b.start));
      hi = Math.max(hi, minuteOf(b.end) || 1440);
    }
    return [Math.floor(Math.max(0, lo) / 60) * 60, Math.ceil(Math.min(1440, hi) / 60) * 60];
  }, [s.live, data?.blocks, days]);
  const hours = Array.from({ length: (to - from) / 60 }, (_, i) => from / 60 + i);
  const y = (min: number) => ((min - from) * HOUR_PX) / 60;
  const height = ((to - from) * HOUR_PX) / 60;
  if (!data) return null;
  const cols = `${GUTTER} repeat(${days.length}, minmax(0, 1fr))`;
  const nowDay = now ? dayOf(now) : null;
  const nowMin = now ? minuteOf(now) : 0;

  return (
    <section
      aria-label="Week"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="overflow-x-auto">
        <div className="min-w-[44rem]">
          <div
            className="grid border-b border-border bg-surface"
            style={{ gridTemplateColumns: cols }}
          >
            <span />
            {days.map((day) => {
              const dayVisits = s.live.filter((e) => dayOf(e.start) === day);
              const dayBlocks = data.blocks.filter((b) => dayOf(b.start) === day);
              const totals = dayTotals(dayVisits, dayBlocks);
              const holiday = publicHoliday(day);
              const away = awayLabel(day, data.away);
              const isToday = day === s.today;
              return (
                <div
                  key={day}
                  className={cn("border-l border-border px-4 py-3", isToday && "bg-accent-tint/60")}
                >
                  <p className="text-small text-ink-700">{weekdayShort(day)}</p>
                  <p
                    className={cn(
                      "mt-0.5 inline-flex min-w-9 items-center justify-center text-h2 font-bold text-ink-900",
                      isToday && "rounded-full bg-accent-fill px-3 text-on-accent",
                    )}
                  >
                    {dayNumber(day)}
                  </p>
                  <p className="mt-0.5 truncate text-small text-ink-700">
                    {holiday ?? away ?? totals.label ?? "No visits"}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="relative grid" style={{ gridTemplateColumns: cols, height }}>
            <div className="relative">
              {hours.map((h) => (
                <span
                  key={h}
                  className="absolute right-3 -translate-y-1/2 text-small text-ink-700 first:translate-y-1"
                  style={{ top: y(h * 60) }}
                >
                  {hourLabel(h)}
                </span>
              ))}
            </div>
            {days.map((day) => (
              <DayColumn
                key={day}
                day={day}
                s={s}
                y={y}
                height={height}
                hours={hours}
                nowMin={nowDay === day ? nowMin : null}
              />
            ))}
          </div>
        </div>
      </div>
      <p className="flex flex-wrap justify-between gap-2 border-t border-border px-5 py-3.5 text-small text-ink-700">
        <span>
          Business hours Mon–Fri 9 am – 5 pm · Brisbane time · QLD public holidays shown as closed
        </span>
        <span>Click a visit to open its details</span>
      </p>
    </section>
  );
}

function DayColumn({
  day,
  s,
  y,
  height,
  hours,
  nowMin,
}: {
  day: string;
  s: ScheduleState;
  y: (min: number) => number;
  height: number;
  hours: number[];
  nowMin: number | null;
}) {
  const data = s.data;
  if (!data) return null;
  const holiday = publicHoliday(day);
  const open = hoursFor(day, data.hours);
  const visits = s.live
    .filter((e) => dayOf(e.start) === day)
    .sort((a, b) => a.start.localeCompare(b.start));
  const blocks = data.blocks.filter((b) => dayOf(b.start) === day);
  const asks = data.requests.filter(
    (r) => r.to.start && dayOf(r.to.start) === day && r.fit !== null,
  );
  const away = data.away.flatMap((a) => {
    const w = awayWindow(a, day);
    return w
      ? [
          {
            ...w,
            label:
              w.to - w.from >= 1440
                ? "Leave · all day"
                : `Leave · ${w.from < 720 ? "morning" : "afternoon"}`,
          },
        ]
      : [];
  });
  const items = [
    ...visits.map((e) => ({
      start: minuteOf(e.start) - (e.travelMinutes ?? 0),
      end: minuteOf(e.end) || 1440,
    })),
    ...blocks.map((b) => ({ start: minuteOf(b.start), end: minuteOf(b.end) || 1440 })),
  ];
  const { lane, count } = lanes(items);

  return (
    <div
      role="group"
      aria-label={`${weekdayShort(day)} ${dayNumber(day)}`}
      className={cn("relative border-l border-border", day === s.today && "bg-accent-tint/30")}
    >
      {hours.map((h) => (
        <i
          key={h}
          aria-hidden="true"
          className="absolute inset-x-0 border-t border-border"
          style={{ top: y(h * 60) }}
        />
      ))}
      {(holiday || (!open && weekdayOf(day) <= 5)) && (
        <Hatch top={0} height={height} label={holiday ?? "Closed"} icon="holiday" kind="closed" />
      )}
      {away.map((a) => (
        <Hatch
          key={a.from}
          top={y(Math.max(a.from, hours[0]! * 60))}
          height={y(Math.min(a.to, (hours.at(-1)! + 1) * 60)) - y(Math.max(a.from, hours[0]! * 60))}
          label={a.label}
          icon="leave"
          kind="away"
        />
      ))}
      {asks.map((r) => {
        const st = minuteOf(r.to.start ?? "");
        const en = minuteOf(r.to.end ?? "") || 1440;
        return (
          <div
            key={`${r.appointmentId}:${r.index}`}
            className="absolute inset-x-1.5 rounded-control border border-dashed border-watch bg-watch-bg/50 px-3 py-2 text-small font-semibold text-watch"
            style={{ top: y(st), height: Math.max(44, y(en) - y(st)) }}
          >
            Requested {spanBare(r.to.start ?? "", r.to.end ?? "")} ·{" "}
            {r.fit === "free" ? "you're free" : "clashes"}
          </div>
        );
      })}
      {visits.map((e, i) => {
        const st = minuteOf(e.start);
        const en = minuteOf(e.end) || 1440;
        const l = lane.get(i) ?? 0;
        return (
          <div key={e.id}>
            {e.travelMinutes ? (
              <div
                aria-hidden="true"
                className="absolute flex items-center gap-2 border-l-2 border-dashed border-border-strong pl-2.5 text-small text-ink-700"
                style={{
                  top: y(st - e.travelMinutes),
                  height: y(st) - y(st - e.travelMinutes),
                  left: `calc(${(l / count) * 100}% + 0.75rem)`,
                }}
              >
                <Car className="size-3.5" />
                Drive {e.travelMinutes} min
              </div>
            ) : null}
            <VisitBlock
              e={e}
              top={y(st)}
              height={Math.max(44, y(en) - y(st))}
              lane={l}
              count={count}
              asks={data.requests.find((r) => r.appointmentId === e.id)}
              opened={s.visit === e.id}
              onOpen={() => s.setVisit(e.id)}
            />
          </div>
        );
      })}
      {blocks.map((b, i) => {
        const st = minuteOf(b.start);
        const en = minuteOf(b.end) || 1440;
        return (
          <BlockBox
            key={b.id}
            b={b}
            top={y(st)}
            height={Math.max(36, y(en) - y(st))}
            lane={lane.get(visits.length + i) ?? 0}
            count={count}
          />
        );
      })}
      {nowMin !== null && nowMin >= (hours[0] ?? 0) * 60 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-over"
          style={{ top: y(nowMin) }}
        >
          <i className="absolute -top-1 -left-1.5 size-2.5 rounded-full bg-over" />
          <span className="absolute -top-2.5 -left-18 w-14 text-right text-small font-semibold text-over">
            {clock12(atMinute(day, nowMin)).replace(/ [ap]m$/, "")}
          </span>
        </div>
      )}
    </div>
  );
}

function Hatch({
  top,
  height,
  label,
  icon,
  kind,
}: {
  top: number;
  height: number;
  label: string;
  icon: "leave" | "holiday";
  kind: "away" | "closed";
}) {
  return (
    <div
      className={cn(
        "absolute inset-x-0 flex items-center justify-center gap-2 text-small font-semibold text-ink-700",
        kind === "away" ? "hatch-away" : "hatch-closed",
      )}
      style={{ top, height }}
    >
      {icon === "leave" && <Plane className="size-4" aria-hidden="true" />}
      {label}
    </div>
  );
}

function VisitBlock({
  e,
  top,
  height,
  lane,
  count,
  asks,
  opened,
  onOpen,
}: {
  e: ScheduleVisit;
  top: number;
  height: number;
  lane: number;
  count: number;
  asks: ScheduleRequestDto | undefined;
  opened: boolean;
  onOpen: () => void;
}) {
  const kind = visitKinds[e.kind];
  const flag = flagOf(e, asks);
  const roomy = height >= 96;
  return (
    <button
      type="button"
      id={`visit-${e.id}`}
      aria-label={`${e.patient}, ${clock12(e.start)}, ${visitLine(e)}`}
      aria-current={opened || undefined}
      onClick={onOpen}
      className={cn(
        "absolute flex cursor-pointer flex-col gap-0.5 overflow-hidden rounded-control py-1.5 pr-2.5 pl-4 text-left transition-shadow duration-140 hover:shadow-lift",
        kindTint[e.kind],
        opened && "ring-2 ring-select",
      )}
      style={{
        top,
        height,
        left: `calc(${(lane / count) * 100}% + 0.375rem)`,
        width: `calc(${100 / count}% - 0.75rem)`,
      }}
    >
      <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1.5", kind.bar)} />
      <span className="flex items-center gap-1.5">
        <span className={cn("text-small font-semibold whitespace-nowrap", kind.text)}>
          {spanBare(e.start, e.end)}
        </span>
        {e.setting === "Telehealth" && (
          <Video className="size-3.5 text-available" aria-hidden="true" />
        )}
        {flag && (
          <span className="ml-auto truncate rounded-full border border-watch/40 bg-watch-bg px-2 py-0.5 text-caption font-semibold whitespace-nowrap text-watch">
            {flag}
          </span>
        )}
      </span>
      <span data-no-photo className="truncate text-body font-bold text-ink-900">
        {e.patient}
      </span>
      {height >= 64 && <span className="truncate text-small text-ink-700">{visitLine(e)}</span>}
      {roomy && (
        <span className="mt-1 flex flex-wrap gap-1.5">
          {e.program && <ProgramTag program={e.program} />}
          <SettingTag mode={e.setting} />
        </span>
      )}
    </button>
  );
}

function BlockBox({
  b,
  top,
  height,
  lane,
  count,
}: {
  b: ScheduleBlockDto;
  top: number;
  height: number;
  lane: number;
  count: number;
}) {
  return (
    <div
      className="absolute overflow-hidden rounded-control bg-sunken py-1.5 pr-2.5 pl-4 text-small text-ink-700"
      style={{
        top,
        height,
        left: `calc(${(lane / count) * 100}% + 0.375rem)`,
        width: `calc(${100 / count}% - 0.75rem)`,
      }}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-visit-meeting" />
      <span className="block font-semibold text-ink-900">
        {spanBare(b.start, b.end)} · {b.kind}
      </span>
      {b.note && height > 56 && <span className="block truncate">{b.note}</span>}
    </div>
  );
}
