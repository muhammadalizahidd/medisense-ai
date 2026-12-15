"use client";

import { Check, Flag, Plane } from "lucide-react";
import { programLook, ProgramTag, visitKinds } from "@/components/ui/care-tags";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/live/client";
import { publicHoliday } from "@/lib/live/holidays";
import {
  addDays,
  closedDays,
  dayOf,
  mondayOf,
  monthTotals,
  movedLabel,
  weekdayOf,
  type ScheduleVisit,
} from "@/lib/live/schedule-view";
import { programChoices } from "@/lib/live/program";
import { clock12, dayMonth, dayNumber, firstName, kindChip, kindTint, monthYear } from "./format";
import { RailCard } from "./rail";
import type { ScheduleState } from "./state";

const kindWord = {
  assessment: "Assessment",
  session: "Session",
  review: "Review",
  discharge: "Discharge",
  meeting: "Meeting",
} as const;
const HEAD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function weeksOf(focus: string) {
  const first = `${focus.slice(0, 7)}-01`;
  const start = mondayOf(first);
  const [y = 2026, m = 1] = first.slice(0, 7).split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const rows = Math.ceil((Date.parse(last) - Date.parse(start)) / 86_400_000 / 7 + 1 / 7);
  return Array.from({ length: rows * 7 }, (_, i) => addDays(start, i));
}
export function MonthView({ s }: { s: ScheduleState }) {
  const timeStamp = useNow() ?? 0;
  const data = s.data;
  if (!data) return null;
  const month = s.focus.slice(0, 7);
  const days = weeksOf(s.focus);
  return (
    <section
      aria-label="Month"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="overflow-x-auto">
        <div className="min-w-[44rem]">
          <div className="grid grid-cols-7 border-b border-border">
            {HEAD.map((h) => (
              <span key={h} className="px-4 py-3 label-caps text-ink-700">
                {h}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const list = s.live
                .filter((e) => dayOf(e.start) === day)
                .sort((a, b) => a.start.localeCompare(b.start));
              const holiday = publicHoliday(day);
              const weekend = weekdayOf(day) > 5;
              const leave = closedDays(day, day, [], data.away).find((c) => c.kind === "leave");
              const outside = day.slice(0, 7) !== month;
              const isToday = day === s.today;
              const shown = list.slice(0, 3);
              return (
                <div
                  key={day}
                  className={cn(
                    "min-h-32 min-w-0 border-r border-b border-border p-2.5 last:border-r-0",
                    (holiday || (weekend && !list.length)) && "hatch-closed",
                    outside && "opacity-60",
                  )}
                >
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        s.go(day);
                        s.setView("day");
                      }}
                      aria-label={`Open ${dayMonth(day)} in the day view`}
                      className={cn(
                        "cursor-pointer rounded-full text-small font-bold text-ink-900 hover:underline",
                        isToday && "bg-accent-fill px-2 py-0.5 text-on-accent",
                      )}
                    >
                      {dayNumber(day)}
                    </button>
                    {list.length > 0 && (
                      <span className="text-small text-ink-700">
                        {list.length} {list.length === 1 ? "visit" : "visits"}
                        {list.some((e) => e.kind === "meeting") && list.length > 1 ? "" : ""}
                      </span>
                    )}
                  </div>
                  {holiday ? (
                    <>
                      <p className="flex items-center gap-1.5 rounded-control bg-surface px-2 py-1.5 text-small font-semibold text-over">
                        <Flag className="size-3.5 flex-none" aria-hidden="true" />
                        {holiday.replace(/ holiday$/, "")}
                      </p>
                      <p className="mt-1.5 text-caption text-ink-700">
                        QLD public holiday · closed
                      </p>
                    </>
                  ) : weekend && !list.length ? (
                    <p className="text-small text-ink-500">Closed</p>
                  ) : null}
                  {leave && (
                    <p className="mb-1 flex items-center gap-1.5 rounded-control bg-sunken px-2 py-1 text-small text-ink-700">
                      <Plane className="size-3.5 flex-none" aria-hidden="true" />
                      {leave.label.replace("Your leave", "Leave")}
                    </p>
                  )}
                  <ul className="flex flex-col gap-1">
                    {shown.map((e) => (
                      <li key={e.id}>
                        {movedLabel(e) && (
                          <p className="text-caption font-semibold text-watch">
                            {firstName(e.patient)} {movedLabel(e)}
                          </p>
                        )}
                        <Chip
                          e={e}
                          past={Date.parse(e.end) < timeStamp}
                          opened={s.visit === e.id}
                          onOpen={() => s.setVisit(e.id)}
                        />
                      </li>
                    ))}
                  </ul>
                  {list.length > shown.length && (
                    <button
                      type="button"
                      onClick={() => {
                        s.go(day);
                        s.setView("day");
                      }}
                      className="mt-1 cursor-pointer text-caption font-semibold text-accent hover:underline"
                    >
                      +{list.length - shown.length} more
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function Chip({
  e,
  past,
  opened,
  onOpen,
}: {
  e: ScheduleVisit;
  past: boolean;
  opened: boolean;
  onOpen: () => void;
}) {
  const kind = visitKinds[e.kind];
  const Program = e.program ? programLook[e.program].icon : null;
  return (
    <button
      type="button"
      id={`visit-${e.id}`}
      onClick={onOpen}
      aria-label={`${e.patient}, ${clock12(e.start)}, ${kind.label}`}
      className={cn(
        "relative flex w-full cursor-pointer items-center gap-1.5 overflow-hidden rounded-control py-1 pr-2 pl-3 text-left text-small hover:shadow-lift",
        kindTint[e.kind],
        past && "opacity-65",
        opened && "ring-2 ring-select",
      )}
    >
      <i aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1", kind.bar)} />
      <span className="flex-none font-medium text-ink-700">
        {clock12(e.start).replace(/ [ap]m$/, "")}
      </span>
      <span data-no-photo className="min-w-0 truncate font-semibold text-ink-900">
        {firstName(e.patient)} · {kindChip(e)}
      </span>
      {Program && e.program && (
        <Program
          className={cn("ml-auto size-3.5 flex-none", programLook[e.program].icons)}
          aria-hidden="true"
        />
      )}
      {past && e.done && <Check className="size-3.5 flex-none text-ink-500" aria-hidden="true" />}
    </button>
  );
}

/** The month's visits by kind and program, its closed days and a few tips. */
export function MonthRail({ s }: { s: ScheduleState }) {
  const data = s.data;
  if (!data) return null;
  const month = s.focus.slice(0, 7);
  const inMonth = s.live.filter((e) => dayOf(e.start).slice(0, 7) === month);
  const t = monthTotals(inMonth);
  const [y = 2026, m = 1] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const closed = closedDays(`${month}-01`, last, data.holidays, data.away);
  const bars: { k: keyof typeof t.byKind; fill: string }[] = [
    { k: "assessment", fill: "bg-visit-assessment" },
    { k: "session", fill: "bg-visit-session" },
    { k: "review", fill: "bg-visit-review" },
    { k: "discharge", fill: "bg-visit-discharge" },
    { k: "meeting", fill: "bg-visit-meeting" },
  ];
  const present = programChoices(inMonth.flatMap((e) => (e.program ? [e.program] : [])));
  return (
    <>
      <RailCard title={`${monthYear(`${month}-01`).split(" ")[0]} at a glance`}>
        <p className="flex justify-between text-small">
          <span className="text-ink-700">Visits and meetings</span>
          <span className="font-semibold text-ink-900">{t.total}</span>
        </p>
        <div
          role="img"
          aria-label={`${t.total} visits and meetings`}
          className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-sunken"
        >
          {bars.map((b) => (
            <i
              key={b.k}
              className={b.fill}
              style={{ width: `${t.total ? (t.byKind[b.k] / t.total) * 100 : 0}%` }}
            />
          ))}
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-small">
          {bars.map((b) => (
            <li key={b.k} className="flex items-center gap-2">
              <i aria-hidden="true" className={cn("size-3.5 rounded-[4px]", b.fill)} />
              <span className="text-ink-900">{kindWord[b.k]}</span>
              <span className="ml-auto font-semibold text-ink-900">{t.byKind[b.k]}</span>
            </li>
          ))}
        </ul>
      </RailCard>
      <RailCard title="By program">
        <ul className="flex flex-col gap-2.5 text-small">
          {present.map((p) => {
            const Icon = programLook[p].icon;
            return (
              <li key={p} className="flex items-center gap-2.5 text-ink-900">
                <Icon className={cn("size-4", programLook[p].icons)} aria-hidden="true" />
                {p}
                <span className="ml-auto font-semibold">{t.byProgram[p] ?? 0}</span>
              </li>
            );
          })}
          {present.length === 0 && <li className="text-ink-500">No visits this month.</li>}
        </ul>
      </RailCard>
      <RailCard title="Closed days" icon={Flag}>
        <ul className="flex flex-col gap-2 text-small">
          {closed.map((c) => (
            <li key={c.day + c.label} className="flex justify-between gap-3">
              <span className="text-ink-700">
                {new Intl.DateTimeFormat("en-AU", {
                  timeZone: "UTC",
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                }).format(new Date(`${c.day}T00:00:00Z`))}
              </span>
              <span className="text-right font-semibold text-ink-900">
                {c.label.replace(/ holiday$/, "")}
              </span>
            </li>
          ))}
          {closed.length === 0 && <li className="text-ink-500">None this month.</li>}
        </ul>
      </RailCard>
      <RailCard title="Tips">
        <ul className="flex flex-col gap-2 text-small text-ink-700">
          <li>Click a day to open the Day view</li>
          <li>Click a visit to open its details</li>
          <li>Faded with a tick means done</li>
        </ul>
      </RailCard>
    </>
  );
}

export { ProgramTag };
