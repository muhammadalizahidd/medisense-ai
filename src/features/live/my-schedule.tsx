"use client";

import { BellRing, ChevronLeft, ChevronRight, Clock, FileSignature } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { shortDiscipline, VisitRow } from "@/components/care/visit-row";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProgramTag, programLook, visitKindOf, visitKinds } from "@/components/ui/care-tags";
import { DateInput } from "@/components/ui/date-picker";
import { FilterChips } from "@/components/ui/filter-chips";
import { Segmented } from "@/components/ui/segmented";
import type { TagTone } from "@/components/ui/tag";
import { useNow, useResource } from "@/lib/live/client";
import { publicHoliday } from "@/lib/live/holidays";
import { programChoices, type Program } from "@/lib/live/program";
import { TIMEZONE_LABEL, type ScheduleEventDto } from "@/lib/live/scheduling";
import { cn } from "@/lib/cn";
import { ErrorNote, LiveBadge, Skeleton } from "./bits";
import { VisitDrawer } from "./visit-drawer";

const TZ = "Australia/Brisbane";
const fmt = (v: string | number, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(v));
const time = (iso: string) => fmt(iso, { hour: "numeric", minute: "2-digit" });
const dayKey = (v: string | number) =>
  new Date(new Date(v).getTime() + 36e6).toISOString().slice(0, 10);

type Range = "today" | "week" | "month" | "all" | "past";
/** Days forward from the day being looked at that each range shows ("past" looks back instead). */
const DAYS_SHOWN: Record<Range, number> = { today: 0, week: 6, month: 29, all: 180, past: -1 };
/** How far back the past range reaches, ending the day before the one being looked at. */
const PAST_DAYS = 30;
const DAY_MS = 86_400_000;
/** The server returns a fortnight ahead by default; asking for more costs more. */
const DEFAULT_AHEAD = 15;
const DEFAULT_BACK = 7;
const MAX_BACK = 365;
const MAX_AHEAD = 180;
const STORE = "medisense.schedule";

type View = "list" | "calendar";

const addDay = (key: string, n: number) =>
  new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
/** The Monday of the week that holds a day. */
const weekStart = (key: string) =>
  addDay(key, -((new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7));
const isDay = (v: string | null): v is string => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
const dayText = (key: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", ...o }).format(new Date(`${key}T00:00:00Z`));
const EMPTY_TEXT: Record<Range, string> = {
  today: "today",
  week: "in the next 7 days",
  month: "in the next 30 days",
  all: "coming up",
  past: "in the 30 days before this day",
};

/**
 * S05-06: the clinician's own agenda, travel between visits, and what each visit needs. `after`
 * shows below it once the agenda has loaded, so nothing else appears first on an empty page.
 */
export function MySchedule({ after }: { after?: ReactNode }) {
  const [range, setRange] = useState<Range>("week");
  const [view, setView] = useState<View>("list");
  // The day being looked at; null means today. It lives in the address and the tab, so a link, a
  // refresh or a trip to another page and back all land on the same day.
  const [date, setDate] = useState<string | null>(null);
  // The visit open in the drawer; it stays in the address, so a link opens straight onto it.
  const [opened, setOpened] = useState<string | null>(null);
  const [program, setProgram] = useState<Program | "all">("all");
  const [restored, setRestored] = useState(false);
  const todayKey = dayKey(Date.now());
  const focus = date ?? todayKey;
  const looksBack = view === "list" && range === "past";
  const spanEnd =
    view === "calendar" ? addDay(weekStart(focus), 6) : addDay(focus, DAYS_SHOWN[range]);
  const ahead = Math.min(MAX_AHEAD, Math.max(0, daysBetween(todayKey, spanEnd) + 1));
  const spanStart =
    view === "calendar" ? weekStart(focus) : looksBack ? addDay(focus, -PAST_DAYS) : focus;
  const back = Math.min(MAX_BACK, Math.max(0, daysBetween(spanStart, todayKey)));
  const params = [
    ahead > DEFAULT_AHEAD ? `ahead=${ahead}` : "",
    back > DEFAULT_BACK ? `back=${back}` : "",
  ].filter(Boolean);
  const schedule = useResource<{ events: ScheduleEventDto[]; pending: number }>(
    params.length ? `/api/care/schedule/mine?${params.join("&")}` : "/api/care/schedule/mine",
    (e) => e.type === "care",
  );
  const now = useNow() ?? 0;
  const reload = schedule.reload;

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const saved = sessionStorage.getItem(STORE);
    const fromTab = saved ? (JSON.parse(saved) as { date?: string; view?: View }) : {};
    const d = q.get("date") ?? fromTab.date ?? null;
    /* eslint-disable react-hooks/set-state-in-effect -- read the address once, after hydration */
    if (isDay(d)) setDate(d);
    if ((q.get("view") ?? fromTab.view) === "calendar") setView("calendar");
    if (q.get("visit")) setOpened(q.get("visit"));
    if (q.get("range") === "past") setRange("past");
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!restored) return;
    sessionStorage.setItem(STORE, JSON.stringify({ date, view }));
    const url = new URL(window.location.href);
    for (const [k, v] of [
      ["date", date],
      ["view", view === "calendar" ? view : null],
      ["visit", opened],
    ] as const) {
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    }
    window.history.replaceState(window.history.state, "", url);
  }, [restored, date, view, opened]);

  const loaded = Boolean(schedule.data);
  useEffect(() => {
    if (!opened || !loaded) return;
    document.getElementById(`visit-${opened}`)?.scrollIntoView({ block: "nearest" });
  }, [opened, loaded, view]);

  if (schedule.error && !schedule.data)
    return <ErrorNote message={schedule.error} onRetry={schedule.reload} />;
  if (!schedule.data) return <ScheduleSkeleton />;

  const today = dayKey(now);
  const horizon = addDay(focus, DAYS_SHOWN[range]);
  const live = schedule.data.events.filter(
    (e) => e.status !== "Cancelled" && e.status !== "Rescheduled",
  );
  // Past visits keep their outcome (completed, did not attend, cancelled), newest day first.
  const upcoming = looksBack
    ? schedule.data.events
        .filter((e) => dayKey(e.start) >= addDay(focus, -PAST_DAYS) && dayKey(e.start) < focus)
        .sort((a, b) => b.start.localeCompare(a.start))
    : live
        .filter((e) => dayKey(e.start) >= focus && dayKey(e.start) <= horizon)
        .sort((a, b) => a.start.localeCompare(b.start));
  const events = (list: ScheduleEventDto[]) =>
    program === "all" ? list : list.filter((e) => e.program === program);
  const shown = events(upcoming);
  const byDay = new Map<string, ScheduleEventDto[]>();
  for (const e of shown) byDay.set(dayKey(e.start), [...(byDay.get(dayKey(e.start)) ?? []), e]);
  // A week or less lists every working day, so an empty one is seen as free.
  const days =
    !looksBack && (range === "today" || range === "week")
      ? Array.from({ length: DAYS_SHOWN[range] + 1 }, (_, i) => addDay(focus, i)).filter(
          (day) => byDay.has(day) || new Date(`${day}T00:00:00Z`).getUTCDay() % 6 !== 0,
        )
      : [...byDay.keys()];

  return (
    <>
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-title font-bold text-ink-900">My schedule</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-small text-ink-500">
            {TIMEZONE_LABEL} · QLD public holidays shown
            <LiveBadge />
          </p>
        </div>
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { id: "list", label: "List" },
            { id: "calendar", label: "Calendar" },
          ]}
        />
      </header>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-small font-semibold text-ink-500">Program</span>
        <FilterChips<Program | "all">
          label="Program"
          value={program}
          onChange={setProgram}
          options={[
            { id: "all", label: "All" },
            ...programChoices(live.flatMap((e) => (e.program ? [e.program] : []))).map((p) => ({
              id: p,
              label: p,
              icon: programLook[p].icon,
              iconClass: programLook[p].icons,
            })),
          ]}
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {view === "list" ? (
          <FilterChips<Range>
            label="Show"
            value={range}
            onChange={setRange}
            options={[
              { id: "today", label: "Today" },
              { id: "week", label: "Next 7 days" },
              { id: "month", label: "Next 30 days" },
              { id: "all", label: "All" },
              { id: "past", label: "Past 30 days" },
            ]}
          />
        ) : (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              aria-label="Previous week"
              onClick={() => setDate(addDay(weekStart(focus), -7))}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <span className="min-w-44 text-center text-small font-semibold" aria-live="polite">
              {dayText(weekStart(focus), { day: "numeric", month: "short" })} to{" "}
              {dayText(addDay(weekStart(focus), 6), {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
            <Button
              size="sm"
              variant="secondary"
              aria-label="Next week"
              onClick={() => setDate(addDay(weekStart(focus), 7))}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <span className="text-caption text-ink-500">Jump to date</span>
          <DateInput
            aria-label="Jump to date"
            value={focus}
            onChange={(e) => setDate(isDay(e.target.value) ? e.target.value : null)}
            className="h-9 w-44"
          />
          {date && date !== todayKey && (
            <Button size="sm" variant="ghost" onClick={() => setDate(null)}>
              Back to today
            </Button>
          )}
        </div>
      </div>

      <section className="rounded-card border border-border bg-surface">
        {view === "calendar" ? (
          <WeekGrid
            days={Array.from({ length: 7 }, (_, i) => addDay(weekStart(focus), i))}
            events={events(live)}
            today={today}
            opened={opened}
            onOpen={setOpened}
          />
        ) : days.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-accent-tint text-accent ring-8 ring-accent-tint/40">
              <Clock className="size-5" aria-hidden="true" />
            </span>
            <p className="text-body font-semibold">
              No visits{" "}
              {date && date !== todayKey
                ? `from ${dayText(date, { weekday: "short", day: "numeric", month: "short" })}`
                : EMPTY_TEXT[range]}
            </p>
            <p className="mt-1 text-small text-ink-500">
              {program === "all"
                ? "New patients appear here once you accept their request."
                : "Try another program."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 p-5">
            {days.map((day) => {
              const list = byDay.get(day) ?? [];
              const holiday = publicHoliday(day);
              const minutes = list.reduce((n, e) => n + minutesOf(e), 0);
              return (
                <section key={day}>
                  <h2 className="mb-2 text-caption font-bold tracking-[0.05em] text-ink-500 uppercase">
                    {day === today && "Today · "}
                    {dayText(day, { weekday: "long", day: "numeric", month: "long" })}
                    {list.length > 0 &&
                      ` · ${list.length} visit${list.length === 1 ? "" : "s"} · ${hoursText(minutes)}`}
                    {holiday && ` · ${holiday}`}
                  </h2>
                  {list.length === 0 ? (
                    <p className="px-1 text-small text-ink-500">
                      {holiday ? "Public holiday · no visits" : "No visits"}
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {list.map((e) => (
                        <EventRow
                          key={e.id}
                          e={e}
                          now={now}
                          today={today}
                          selected={opened === e.id}
                          onOpen={() => setOpened(e.id)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </section>

      {schedule.data.pending > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface px-4 py-3 text-small text-ink-700">
          <BellRing className="size-4 text-accent" aria-hidden="true" />
          {schedule.data.pending} new patient request{schedule.data.pending === 1 ? "" : "s"}: a
          first visit is held for each.
          <Link href="/therapist" className="font-semibold text-accent">
            Review requests
          </Link>
        </p>
      )}

      {opened && (
        <VisitDrawer
          key={opened}
          visitId={opened}
          onClose={() => setOpened(null)}
          onChanged={reload}
        />
      )}
      {after}
    </>
  );
}

const minutesOf = (e: ScheduleEventDto) =>
  Math.round((Date.parse(e.end) - Date.parse(e.start)) / 60_000);

const hoursText = (minutes: number) =>
  minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60}` : ""}`;

/** What stands in the way of a booked visit, or how a finished one ended. */
function eventTag(e: ScheduleEventDto): { label: string; tone: TagTone } {
  if (e.status === "Held") return { label: "Awaiting your acceptance", tone: "watch" };
  if (e.rawStatus !== "booked")
    return {
      label: e.status,
      tone:
        e.status === "Completed"
          ? "healthy"
          : e.rawStatus === "no-show" || e.rawStatus === "late-cancelled"
            ? "over"
            : "neutral",
    };
  if (e.confirmation === "Change requested") return { label: "Change requested", tone: "over" };
  if (e.confirmation !== "Confirmed by participant")
    return { label: "Awaiting confirmation", tone: "watch" };
  return { label: "Ready", tone: "healthy" };
}

/** One visit of the agenda: the shared row, opening the drawer. */
function EventRow({
  e,
  now,
  today,
  selected,
  onOpen,
}: {
  e: ScheduleEventDto;
  now: number;
  today: string;
  selected: boolean;
  onOpen: () => void;
}) {
  const risk = e.flags.find((f) => f.kind === "risk");
  const starts = Date.parse(e.start);
  const video = e.modality === "Telehealth";
  const series = e.series ? `${e.series.index} of ${e.series.total} · ` : "";
  const startable = e.rawStatus === "booked" && dayKey(e.start) === today;
  return (
    <div id={`visit-${e.id}`}>
      <VisitRow
        time={time(e.start)}
        length={`${minutesOf(e)} min`}
        purpose={e.purpose}
        meta={`${series}${shortDiscipline(e.discipline)}`}
        name={e.patient}
        program={e.program ?? null}
        readiness={eventTag(e)}
        line={[
          video ? "Video visit" : e.site?.address || e.suburb || e.location,
          e.site?.siteName,
          risk?.label,
          e.travelMinutes && `${e.travelMinutes} min travel`,
        ]
          .filter(Boolean)
          .join(" · ")}
        mode={video ? "Telehealth" : e.location}
        selected={selected}
        onOpen={onOpen}
        action={
          startable ? (
            <ButtonLink size="sm" variant="primary" href={`/therapist/sessions/${e.id}`}>
              {e.status === "In Progress" ? "Resume" : "Start visit"}
            </ButtonLink>
          ) : (
            <Button
              size="sm"
              variant={e.rawStatus === "booked" && starts > now ? "primary" : "secondary"}
              onClick={onOpen}
            >
              {e.status === "Held" || e.confirmation === "Change requested"
                ? "Review"
                : e.rawStatus === "booked" && starts > now
                  ? "Prepare"
                  : "Open"}
            </Button>
          )
        }
      />
    </div>
  );
}

/** One week, Monday to Sunday: a column a day on a wide screen, a stack on a narrow one. */
function WeekGrid({
  days,
  events,
  today,
  opened,
  onOpen,
}: {
  days: string[];
  events: ScheduleEventDto[];
  today: string;
  opened: string | null;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="grid divide-y divide-border sm:grid-cols-7 sm:divide-x sm:divide-y-0">
      {days.map((day) => {
        const list = events
          .filter((e) => dayKey(e.start) === day)
          .sort((a, b) => a.start.localeCompare(b.start));
        return (
          <section
            key={day}
            aria-label={dayText(day, { weekday: "long", day: "numeric", month: "long" })}
            className="min-h-40 min-w-0"
          >
            <p
              className={cn(
                "flex items-baseline justify-between border-b border-border px-3 py-2",
                day === today && "bg-accent-tint",
              )}
            >
              <span className="text-caption font-semibold text-ink-700">
                {dayText(day, { weekday: "short" })}
              </span>
              <span
                className={cn(
                  "text-small font-semibold",
                  day === today ? "text-accent" : "text-ink-900",
                )}
              >
                {dayText(day, { day: "numeric", month: "short" })}
              </span>
            </p>
            {list.length === 0 ? (
              <p className="px-3 py-3 text-caption text-ink-500">No visits</p>
            ) : (
              <ol className="flex flex-col gap-1.5 p-2">
                {list.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      id={`visit-${e.id}`}
                      onClick={() => onOpen(e.id)}
                      aria-current={opened === e.id || undefined}
                      className={cn(
                        "relative block w-full cursor-pointer overflow-hidden rounded-control border py-2 pr-2 pl-3 text-left hover:border-accent",
                        opened === e.id
                          ? "border-accent-fill bg-accent-tint"
                          : "border-border bg-sunken",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute inset-y-0 left-0 w-1",
                          visitKinds[visitKindOf(e.purpose)].bar,
                        )}
                      />
                      <span className="block text-caption font-semibold text-ink-900">
                        {time(e.start)}
                      </span>
                      <span
                        data-no-photo
                        className="block truncate text-small font-semibold text-ink-900"
                      >
                        {e.patient}
                      </span>
                      <span className="block truncate text-caption text-ink-500">
                        {e.modality === "Telehealth" ? "Video" : "In person"} · {e.support}
                      </span>
                      {e.program && <ProgramTag program={e.program} className="mt-1 max-w-full" />}
                      {e.status === "Held" && (
                        <span className="mt-1 inline-block rounded-tag bg-watch-bg px-1.5 py-0.5 text-label font-semibold text-watch">
                          Awaiting you
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** The schedule's own shape while it loads: title, four figures, the day's visits and the side panels. */
function ScheduleSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">Loading your schedule</span>
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-10 w-52" />
      </div>
      <Skeleton className="h-8 w-full max-w-2xl" />
      <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-5">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    </div>
  );
}
