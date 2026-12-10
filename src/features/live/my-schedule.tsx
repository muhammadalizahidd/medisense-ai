"use client";

import {
  BellRing,
  Car,
  CircleAlert,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSignature,
  MapPin,
  MonitorPlay,
  PlayCircle,
  ShieldAlert,
} from "lucide-react";
import { KpiLabel } from "@/components/ui/kpi-icon";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { PageHeader } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { api, useNow, useResource } from "@/lib/live/client";
import { TIMEZONE_LABEL, type ScheduleEventDto } from "@/lib/live/scheduling";
import type { AppointmentDto } from "@/lib/live/types";
import { cn } from "@/lib/cn";
import { NoteSheet } from "./care-sheets";
import { ErrorNote, LiveBadge, Skeleton } from "./bits";
import { TextArea } from "./form-bits";
import { VisitSheet } from "./visit-sheet";

const TZ = "Australia/Brisbane";
const fmt = (v: string | number, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(v));
const time = (iso: string) => fmt(iso, { hour: "numeric", minute: "2-digit" });
const dayKey = (v: string | number) =>
  new Date(new Date(v).getTime() + 36e6).toISOString().slice(0, 10);
const BUFFER = 15;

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
  const [highlight, setHighlight] = useState<string | null>(null);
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
  const visits = useResource<{ visits: AppointmentDto[] }>("/api/visits", (e) => e.type === "care");
  const now = useNow() ?? 0;
  const [visiting, setVisiting] = useState<AppointmentDto | null>(null);
  const [noting, setNoting] = useState<AppointmentDto | null>(null);
  const [asking, setAsking] = useState<ScheduleEventDto | null>(null);
  const reload = () => {
    schedule.reload();
    visits.reload();
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const saved = sessionStorage.getItem(STORE);
    const fromTab = saved ? (JSON.parse(saved) as { date?: string; view?: View }) : {};
    const d = q.get("date") ?? fromTab.date ?? null;
    /* eslint-disable react-hooks/set-state-in-effect -- read the address once, after hydration */
    if (isDay(d)) setDate(d);
    if ((q.get("view") ?? fromTab.view) === "calendar") setView("calendar");
    if (q.get("visit")) setHighlight(q.get("visit"));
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
      ["visit", highlight],
    ] as const) {
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    }
    window.history.replaceState(window.history.state, "", url);
  }, [restored, date, view, highlight]);

  const loaded = Boolean(schedule.data);
  useEffect(() => {
    if (!highlight || !loaded) return undefined;
    const card = document.getElementById(`visit-${highlight}`);
    card?.scrollIntoView({ block: "center", behavior: "smooth" });
    const t = window.setTimeout(() => setHighlight(null), 8000);
    return () => window.clearTimeout(t);
  }, [highlight, loaded, view]);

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
  const byDay = new Map<string, ScheduleEventDto[]>();
  for (const e of upcoming) byDay.set(dayKey(e.start), [...(byDay.get(dayKey(e.start)) ?? []), e]);
  const all = visits.data?.visits ?? [];
  const toWrite = all.filter(
    (v) =>
      v.status === "completed" &&
      (!v.note || v.note.status === "Draft" || v.note.status === "Pending Signature"),
  );
  const todays = live.filter((e) => dayKey(e.start) === today);
  const next = live
    .filter((e) => new Date(e.start).getTime() > now)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  const tiles = [
    {
      label: "Visits today",
      value: String(todays.length),
      sub: todays.length
        ? `${time(todays[0]!.start)} to ${time(todays.at(-1)!.end)}`
        : "Nothing booked",
    },
    {
      label: "Next visit",
      value: next ? time(next.start) : "None",
      sub: next
        ? `${fmt(next.start, { weekday: "short", day: "numeric", month: "short" })} · ${next.patient}`
        : "No upcoming visits",
    },
    {
      label: "Notes to finish",
      value: String(toWrite.length),
      sub: toWrite.length ? "Sign within 24 hours" : "All signed",
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Live care"
        title="My schedule"
        actions={
          <div className="flex items-center gap-3">
            <LiveBadge />
            <span className="text-caption text-ink-500">{TIMEZONE_LABEL}</span>
          </div>
        }
      />
      <section className="mb-4 grid gap-px overflow-hidden rounded-card border border-border bg-border shadow-lift sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="bg-surface px-5 py-4 transition-colors hover:bg-canvas">
            <KpiLabel label={t.label} />
            <p className="mt-1 type-display text-h2 text-ink-900">{t.value}</p>
            <p className="truncate text-caption text-ink-500">{t.sub}</p>
          </div>
        ))}
      </section>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { id: "list", label: "List" },
            { id: "calendar", label: "Calendar" },
          ]}
        />
        {view === "list" ? (
          <Segmented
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

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <section className="rounded-card border border-border bg-surface shadow-lift">
          {view === "calendar" ? (
            <WeekGrid
              days={Array.from({ length: 7 }, (_, i) => addDay(weekStart(focus), i))}
              events={live}
              today={today}
              highlight={highlight}
            />
          ) : byDay.size === 0 ? (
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
                New patients appear here once you accept their request.
              </p>
            </div>
          ) : (
            [...byDay.entries()].map(([day, list]) => (
              <div key={day}>
                <p className="sticky top-(--topbar-h) z-[1] flex items-center justify-between border-b border-border bg-surface/95 px-5 py-2.5 backdrop-blur">
                  <span className="text-small font-semibold text-ink-900">
                    {day === today
                      ? "Today"
                      : fmt(`${day}T00:00:00+10:00`, {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })}
                  </span>
                  <span className="text-caption text-ink-500">
                    {list.length} visit{list.length === 1 ? "" : "s"}
                  </span>
                </p>
                <ol className="flex flex-col gap-2.5 px-5 py-4">
                  {list.map((e, i) => {
                    const v = all.find((x) => x.id === e.id);
                    const startable = e.rawStatus === "booked" && dayKey(e.start) === today;
                    const risk = e.flags.find((f) => f.kind === "risk");
                    // Only what still needs doing: a checklist of ticks is noise on every card.
                    const todo = [
                      ...(e.confirmation !== "Confirmed by participant" ? [e.confirmation] : []),
                      ...(e.modality === "Telehealth"
                        ? e.site?.consentPlan
                          ? []
                          : ["Consent to confirm"]
                        : e.site?.accessNotes
                          ? []
                          : ["No access notes"]),
                      ...((e.location === "School" || e.location === "Daycare") &&
                      !e.site?.permission
                        ? ["Site permission needed"]
                        : []),
                    ];
                    return (
                      <li key={e.id}>
                        {i > 0 &&
                          e.modality === "In person" &&
                          list[i - 1]!.modality === "In person" && (
                            <p className="mb-2.5 flex items-center gap-2 pl-[104px] text-caption text-ink-500">
                              <Car className="size-3.5" aria-hidden="true" /> {BUFFER} min travel
                            </p>
                          )}
                        <article
                          id={`visit-${e.id}`}
                          className={cn(
                            "group grid gap-x-4 gap-y-3 rounded-card border border-border bg-surface px-4 py-3.5 transition-colors duration-(--duration-fast) hover:border-border-strong sm:grid-cols-[88px_minmax(0,1fr)_auto]",
                            highlight === e.id &&
                              "border-accent-fill bg-accent-tint ring-2 ring-accent-fill",
                          )}
                        >
                          <div className="sm:border-r sm:border-border sm:pr-4">
                            <p className="text-body font-semibold text-ink-900">{time(e.start)}</p>
                            <p className="text-caption text-ink-500">
                              {Math.round(
                                (new Date(e.end).getTime() - new Date(e.start).getTime()) / 60_000,
                              )}{" "}
                              min
                            </p>
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-body font-semibold text-ink-900">{e.patient}</p>
                              {e.status !== "Confirmed" && (
                                <Tag
                                  tone={
                                    e.status === "Held"
                                      ? "watch"
                                      : e.status === "Completed"
                                        ? "healthy"
                                        : "monitor"
                                  }
                                >
                                  {e.status === "Held" ? "Awaiting your acceptance" : e.status}
                                </Tag>
                              )}
                            </div>
                            <p className="mt-0.5 text-small text-ink-700">
                              {e.purpose} · {e.support}
                              {e.series && ` · visit ${e.series.index} of ${e.series.total}`}
                            </p>
                            <p className="mt-1 flex items-center gap-1.5 text-caption text-ink-500">
                              {e.modality === "Telehealth" ? (
                                <MonitorPlay className="size-3.5 flex-none" aria-hidden="true" />
                              ) : (
                                <MapPin className="size-3.5 flex-none" aria-hidden="true" />
                              )}
                              <span className="truncate">
                                {e.modality === "Telehealth"
                                  ? "Video visit"
                                  : [e.site?.address || e.location, e.site?.siteName]
                                      .filter(Boolean)
                                      .join(" · ")}
                              </span>
                            </p>
                            {risk && (
                              <p className="mt-2 flex items-start gap-2 rounded-control bg-over-bg px-3 py-2 text-small text-ink-900">
                                <ShieldAlert
                                  className="mt-0.5 size-4 flex-none text-over"
                                  aria-hidden="true"
                                />{" "}
                                {risk.label}
                              </p>
                            )}
                            {todo.length > 0 && (
                              <ul className="mt-2 flex flex-wrap gap-1.5">
                                {todo.map((label) => (
                                  <li
                                    key={label}
                                    className="inline-flex items-center gap-1 rounded-tag bg-watch-bg px-2 py-0.5 text-label font-semibold text-watch"
                                  >
                                    <CircleAlert className="size-3" aria-hidden="true" />
                                    {label}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:justify-between">
                            {e.status === "Held" ? (
                              <Link
                                href="/therapist"
                                className="inline-flex h-8 items-center rounded-control bg-accent-fill px-3 text-caption font-semibold text-on-accent hover:no-underline"
                              >
                                Accept or decline
                              </Link>
                            ) : (
                              startable &&
                              v && (
                                <Button size="sm" variant="primary" onClick={() => setVisiting(v)}>
                                  <PlayCircle className="size-3.5" aria-hidden="true" />{" "}
                                  {e.status === "In Progress" ? "Continue visit" : "Start visit"}
                                </Button>
                              )
                            )}
                            <span className="flex items-center gap-3">
                              {(e.rawStatus === "booked" || e.rawStatus === "tentative") &&
                                new Date(e.start).getTime() > now && (
                                  <button
                                    type="button"
                                    onClick={() => setAsking(e)}
                                    className="cursor-pointer text-caption font-semibold text-ink-700 hover:text-ink-900"
                                  >
                                    Request change
                                  </button>
                                )}
                              <Link
                                href={`/therapist/sessions/${e.id}`}
                                className="text-caption font-semibold text-accent"
                              >
                                Open visit
                              </Link>
                              <Link
                                href={`/therapist/patients/${e.clientId}`}
                                className="text-caption font-semibold text-ink-700 hover:text-ink-900"
                              >
                                Open patient
                              </Link>
                            </span>
                          </div>
                        </article>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <section className="overflow-hidden rounded-card border border-border bg-surface shadow-lift">
            <header className="flex items-center gap-2 border-b border-border px-4 py-3">
              <BellRing className="size-4 text-accent" aria-hidden="true" />
              <h3 className="text-small font-semibold">New patient requests</h3>
              <span
                className={cn(
                  "ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-label font-semibold",
                  schedule.data.pending ? "bg-over-bg text-over" : "bg-sunken text-ink-700",
                )}
              >
                {schedule.data.pending}
              </span>
            </header>
            <p className="px-4 py-3 text-small text-ink-700">
              {schedule.data.pending
                ? "A first visit is held for each. Accept to book the series."
                : "Nothing waiting for you."}
            </p>
            {schedule.data.pending > 0 && (
              <div className="px-4 pb-4">
                <Link href="/therapist" className="text-small font-semibold text-accent">
                  Review requests →
                </Link>
              </div>
            )}
          </section>
          <section className="overflow-hidden rounded-card border border-border bg-surface shadow-lift">
            <header className="flex items-center gap-2 border-b border-border px-4 py-3">
              <FileSignature className="size-4 text-accent" aria-hidden="true" />
              <h3 className="text-small font-semibold">Notes to finish</h3>
              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-sunken px-1.5 text-label font-semibold text-ink-700">
                {toWrite.length}
              </span>
            </header>
            {toWrite.length === 0 ? (
              <p className="px-4 py-3 text-small text-ink-500">
                Every completed visit has a signed note.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {toWrite.slice(0, 8).map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      onClick={() => setNoting(v)}
                      className="flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-canvas"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-small font-semibold text-ink-900">
                          {v.clientName}
                        </span>
                        <span className="block text-caption text-ink-500">
                          {fmt(v.start, {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </span>
                      </span>
                      <Tag tone="watch">{v.note ? v.note.status : "Not started"}</Tag>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {visiting && (
        <VisitSheet
          visit={visiting}
          onClose={() => setVisiting(null)}
          onChanged={reload}
          onCheckedOut={(v) => {
            setVisiting(null);
            setNoting(v);
          }}
        />
      )}
      {noting && <NoteSheet visit={noting} onClose={() => setNoting(null)} onSaved={reload} />}
      {asking && (
        <ChangeSheet
          e={asking}
          onClose={() => setAsking(null)}
          onDone={() => {
            setAsking(null);
            reload();
          }}
        />
      )}
      {after}
    </>
  );
}

/** One week, Monday to Sunday: a column a day on a wide screen, a stack on a narrow one. */
function WeekGrid({
  days,
  events,
  today,
  highlight,
}: {
  days: string[];
  events: ScheduleEventDto[];
  today: string;
  highlight: string | null;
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
                    <Link
                      id={`visit-${e.id}`}
                      href={`/therapist/sessions/${e.id}`}
                      className={cn(
                        "block rounded-control border border-border bg-surface px-2.5 py-2 text-left hover:border-accent hover:no-underline",
                        highlight === e.id &&
                          "border-accent-fill bg-accent-tint ring-2 ring-accent-fill",
                      )}
                    >
                      <span className="block text-caption font-semibold text-ink-900">
                        {time(e.start)}
                      </span>
                      <span className="block truncate text-small font-semibold text-ink-900">
                        {e.patient}
                      </span>
                      <span className="block truncate text-caption text-ink-500">
                        {e.modality === "Telehealth" ? "Video" : "In person"} · {e.support}
                      </span>
                      {e.status === "Held" && (
                        <span className="mt-1 inline-block rounded-tag bg-watch-bg px-1.5 py-0.5 text-label font-semibold text-watch">
                          Awaiting you
                        </span>
                      )}
                    </Link>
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
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-card border border-border bg-border">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-3 bg-surface px-5 py-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-4 rounded-card border border-border p-4">
              <Skeleton className="h-10 w-16" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-64" />
                <Skeleton className="h-3 w-40" />
              </div>
              <Skeleton className="h-9 w-28" />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-6">
          <Skeleton className="h-28" />
          <Skeleton className="h-64" />
        </div>
      </div>
    </div>
  );
}

function ChangeSheet({
  e,
  onClose,
  onDone,
}: {
  e: ScheduleEventDto;
  onClose: () => void;
  onDone: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      title={`Request a change to ${e.ref}`}
      description={`${e.patient} · ${fmt(e.start, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={note.trim().length < 5}
            onClick={async () => {
              setBusy(true);
              try {
                await api("/api/care/schedule/mine", { body: { appointmentId: e.id, note } });
                toast("Sent to scheduling", {
                  tone: "success",
                  detail: "The visit stays as booked until they change it.",
                });
                onDone();
              } catch (err) {
                toast("Couldn't send", {
                  tone: "error",
                  detail: err instanceof Error ? err.message : "",
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            Send to scheduling
          </Button>
        </>
      }
    >
      <TextArea
        label="What needs to change?"
        required
        rows={3}
        value={note}
        onChange={setNote}
        placeholder="For example, I'm at a school assessment until 11; could this move to the afternoon?"
      />
    </Sheet>
  );
}
