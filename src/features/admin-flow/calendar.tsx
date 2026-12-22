"use client";

import {
  AlertTriangle,
  Car,
  CalendarOff,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Pencil,
  CircleCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type DragEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import {
  changeCounts,
  closeOffTotals,
  dayStats,
  firstName,
  missedCounts,
  referralCounts,
  therapistOf,
} from "@/lib/admin-flow/derive";
import {
  closureApplies,
  closureForAll,
  closureOn,
  dayBlocks,
  hoursOn,
  offLabel,
  spanLabel,
  weekDaysLabel,
  weekOn,
} from "@/lib/admin-flow/people";
import {
  addBusinessDays,
  clock,
  clockBare,
  CLOSE_MIN,
  dateOf,
  dayLong,
  dayShort,
  duration,
  holidayName,
  holidaysBetween,
  isHoliday,
  isWeekend,
  isWorkday,
  mondayOf,
  monthName,
  nowMin,
  OPEN_MIN,
  weekdayName,
  yearOf,
} from "@/lib/admin-flow/time";
import {
  AREAS,
  DISCIPLINES,
  type FlowState,
  type Therapist,
  type Visit,
  type VisitType,
} from "@/lib/admin-flow/types";
import { Closures } from "./people/closures";
import { RecordLeave } from "./people/people-hr";
import { visitDot, visitEdge } from "./book-visit";
import { act, setQueryParam } from "./use-flow";
import { FlowScreen, Initials, StageCard } from "./ui";
import { VisitPopup } from "./visit-popup";
import { must } from "@/lib/admin-flow/time";

const START = 8 * 60;
const END = 18 * 60;
const SPAN = END - START;
const pct = (m: number) => `${((Math.min(Math.max(m, START), END) - START) / SPAN) * 100}%`;
const inView = (m: number) => m >= START && m <= END;
const width = (a: number, b: number) =>
  `${((Math.min(b, END) - Math.max(a, START)) / SPAN) * 100}%`;

const tint: Record<VisitType, string> = {
  Assessment: "bg-visit-assessment/12",
  Session: "bg-visit-session/12",
  Review: "bg-visit-review/14",
  Discharge: "bg-visit-discharge/12",
  "Case conference": "bg-visit-meeting/14",
};

type View = "day" | "week" | "month" | "closures";

export function FlowCalendar() {
  return <FlowScreen>{(state) => <Calendar state={state} />}</FlowScreen>;
}

function upcomingHolidays(from: number, n = 3) {
  return holidaysBetween(from, from + 400).slice(0, n);
}

function Calendar({ state }: { state: FlowState }) {
  const [view, setView] = useState<View>("day");
  const [d, setD] = useState(() => (isWorkday(0) ? 0 : addBusinessDays(0, 1)));
  const [therapistId, setTherapistId] = useState("sarah-thompson");
  const [area, setArea] = useState("all");
  const [group, setGroup] = useState<"service" | "area">("service");
  // The address is written back only after it was read, or the defaults would wipe it on load.
  const [urlRead, setUrlRead] = useState(false);
  const [query, setQuery] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);
  const [open, setOpen] = useState<Visit | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    // Read the address once after mount, as the server renders the default view.
    /* eslint-disable react-hooks/set-state-in-effect */
    const p = new URLSearchParams(window.location.search);
    const v = p.get("view");
    if (v === "week" || v === "month" || v === "day" || v === "closures") setView(v);
    if (p.get("d")) setD(Number(p.get("d")));
    if (p.get("therapist")) setTherapistId(p.get("therapist") ?? "sarah-thompson");
    // The URL may say "north" or "North"; the filter uses the stored name.
    const a = p.get("area")?.toLowerCase();
    setArea(AREAS.find((x) => x.toLowerCase() === a) ?? "all");
    setUrlRead(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    if (!urlRead) return;
    setQueryParam("view", view === "day" ? null : view);
    setQueryParam("d", d === 0 ? null : String(d));
    setQueryParam("therapist", view === "week" ? therapistId : null);
    setQueryParam("area", area === "all" ? null : area.toLowerCase());
  }, [urlRead, view, d, therapistId, area]);

  const step = view === "day" ? 1 : view === "week" ? 7 : 28;
  const move = (dir: number) => {
    let x = d + dir * step;
    if (view === "day") while (isWeekend(x)) x += dir;
    setD(x);
  };
  const today = () => setD(0);
  const label =
    view === "day"
      ? `${dayShort(d)} ${yearOf(d)}`
      : view === "week"
        ? `${dateOf(mondayOf(d))} – ${dateOf(mondayOf(d) + 4)} ${monthName(mondayOf(d) + 4)} ${yearOf(mondayOf(d) + 4)}`
        : `${monthName(d)} ${yearOf(d)}`;
  const holidays = upcomingHolidays(Math.min(d, 0));
  // A visit lives in the shared state; the open popup follows its latest copy.
  const live = open ? (state.visits.find((v) => v.id === open.id) ?? null) : null;

  if (view === "closures") return <Closures state={state} onView={setView} />;
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-h1-compact font-bold text-ink-900">Calendar</h1>
          <p className="mt-1 text-body text-ink-700">
            Brisbane time · Mon–Fri 9 am – 5 pm · public holidays blocked:{" "}
            {holidays.map((h) => dayShort(h.d)).join(", ")}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setView("closures")}>
            Opening hours and closures
          </Button>
          <Button onClick={() => setAdding(true)}>
            <CalendarOff className="size-4" aria-hidden="true" />
            Add leave
          </Button>
          <ButtonLink
            variant="primary"
            href={`/care/schedule/book${view === "week" ? `?therapist=${therapistId}` : ""}`}
          >
            <CalendarPlus className="size-4" aria-hidden="true" />
            Book a visit
          </ButtonLink>
        </div>
      </header>

      {view === "day" && <CountCards state={state} d={d} area={area} />}

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="View"
          className="flex rounded-control border border-border bg-surface p-1"
        >
          {(["day", "week", "month"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cn(
                "h-8 cursor-pointer rounded-[8px] px-4 text-small font-semibold capitalize",
                view === v ? "bg-select text-on-select" : "text-ink-700 hover:bg-sunken",
              )}
            >
              {v}
            </button>
          ))}
        </div>
        <Button size="icon" aria-label="Previous" onClick={() => move(-1)}>
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Button>
        <Button onClick={today}>
          {view === "week" ? "This week" : view === "month" ? "This month" : "Today"}
        </Button>
        <Button size="icon" aria-label="Next" onClick={() => move(1)}>
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
        <h2 className="ml-2 text-h2 font-bold text-ink-900">{label}</h2>
        {view === "day" && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <SearchField
              label="Find a therapist"
              placeholder="Find a therapist"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-10 w-56"
            />
            <Select
              chip
              prefix="Group"
              value={group}
              onChange={(e) => setGroup(e.target.value as "service" | "area")}
            >
              <option value="service">Service</option>
              <option value="area">Area</option>
            </Select>
            <Select chip prefix="Area" value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="all">All</option>
              {AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </Select>
            <span className="flex h-10 items-center gap-2 rounded-control border border-border bg-surface px-3 text-small font-semibold text-ink-900">
              <Switch
                on={freeOnly}
                label="Free time only"
                onToggle={() => setFreeOnly((f) => !f)}
              />
              Free time only
            </span>
          </div>
        )}
        {view === "week" && (
          <span className="ml-auto text-small text-ink-500">
            Week view shows one therapist at a time
          </span>
        )}
      </div>

      {view === "day" && (
        <DayView
          state={state}
          d={d}
          area={area}
          group={group}
          query={query}
          freeOnly={freeOnly}
          onOpen={setOpen}
        />
      )}
      {view === "week" && (
        <WeekView
          state={state}
          d={d}
          therapistId={therapistId}
          setTherapistId={setTherapistId}
          onOpen={setOpen}
        />
      )}
      {view === "month" && (
        <MonthView
          state={state}
          d={d}
          onPick={(x) => {
            setD(x);
            setView("day");
          }}
        />
      )}
      {adding && (
        <RecordLeave
          state={state}
          therapistId={view === "week" ? therapistId : undefined}
          onClose={() => setAdding(false)}
        />
      )}
      {live && <VisitPopup state={state} visit={live} onClose={() => setOpen(null)} />}
    </div>
  );
}

function inArea(t: Therapist, area: string) {
  return area === "all" || t.area === area;
}

function CountCards({ state, d, area }: { state: FlowState; d: number; area: string }) {
  const ids = new Set(state.therapists.filter((t) => inArea(t, area)).map((t) => t.id));
  const stats = dayStats(state, d, area === "all" ? undefined : ids);
  const ch = changeCounts(state);
  const ms = missedCounts(state);
  const co = closeOffTotals(state);
  const rf = referralCounts(state);
  return (
    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
      <StageCard
        icon={Clock}
        label={d === 0 ? "Visits today" : `Visits ${dayShort(d)}`}
        value={stats.total}
        sub={`${stats.done} done · ${stats.toGo} to go${stats.cancelled ? ` · ${stats.cancelled} cancelled` : ""}`}
        tone="healthy"
      />
      <StageCard
        icon={Pencil}
        label="Not closed off yet"
        value={stats.notClosed.length}
        sub={
          stats.notClosed
            .map(
              (v) => `${v.patient} · ${firstName(therapistOf(state, v.therapistId)?.name ?? "")}`,
            )
            .join(", ") || "All closed off"
        }
        tone="watch"
        href="/care/operations/close-off"
      />
      <StageCard
        icon={CalendarPlus}
        label="Change requests"
        value={ch.new}
        sub={`new · ${ch.waiting} waiting on family`}
        tone="available"
        href="/care/operations/changes"
      />
      <StageCard
        icon={AlertTriangle}
        label="Cancelled and did not attend"
        value={ms.needYou}
        sub="need you"
        tone="over"
        href="/care/operations/missed"
      />
      <StageCard
        icon={Pencil}
        label="Visits to close off"
        value={co.late}
        sub="late, all therapists"
        tone="watch"
        href="/care/operations/close-off"
      />
      <StageCard
        icon={CircleCheck}
        label="Ready to match"
        value={rf.ready}
        sub="Referrals"
        tone="healthy"
        href="/care/referrals"
      />
    </div>
  );
}

/** The hours someone can be booked on a day, after leave, closures and their own finish time. */
function bookable(state: FlowState, t: Therapist, d: number) {
  const h = hoursOn(t, d);
  const blocks = dayBlocks(state, t, d);
  if (!h || blocks.some((b) => b.start <= h.start && b.end >= h.end)) return null;
  // A block part-way through ends the bookable day; one at the start pushes it later.
  const start = Math.max(h.start, ...blocks.filter((b) => b.start <= h.start).map((b) => b.end));
  const end = Math.min(h.end, ...blocks.filter((b) => b.start > h.start).map((b) => b.start));
  return start < end ? { start, end } : null;
}

function freeGaps(state: FlowState, d: number, visits: Visit[], t: Therapist, minGap = 60) {
  const day = bookable(state, t, d);
  if (!day) return [];
  const { start: from, end } = day;
  const list = visits.filter((v) => v.status !== "cancelled").sort((a, b) => a.start - b.start);
  const out: { start: number; end: number }[] = [];
  let cursor = from;
  for (const v of list) {
    if (v.start - cursor >= minGap)
      out.push({ start: cursor + (cursor === from ? 0 : 15), end: v.start - 15 });
    cursor = Math.max(cursor, v.start + v.length);
  }
  if (end - cursor >= minGap) out.push({ start: cursor + (cursor === from ? 0 : 15), end });
  return out;
}

function DayView({
  state,
  d,
  area,
  group,
  query,
  freeOnly,
  onOpen,
}: {
  state: FlowState;
  d: number;
  area: string;
  group: "service" | "area";
  query: string;
  freeOnly: boolean;
  onOpen: (v: Visit) => void;
}) {
  const router = useRouter();
  const holiday = holidayName(d);
  const tall = area !== "all" || !!query.trim() || freeOnly;
  const [closed, setClosed] = useState<Record<string, boolean>>({ Nursing: true });
  const all = state.therapists.filter(
    (t) =>
      t.status !== "invited" &&
      t.status !== "inactive" &&
      inArea(t, area) &&
      t.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const off = all.filter((t) => offLabel(state, t, d));
  const workingList = all.filter((t) => !off.includes(t));
  const dayVisits = (t: Therapist) =>
    state.visits.filter((v) => v.d === d && v.therapistId === t.id);
  const rows = workingList.filter(
    (t) => !freeOnly || freeGaps(state, d, dayVisits(t), t).length > 0,
  );
  const groups = (group === "service" ? DISCIPLINES : AREAS).map((g) => ({
    key: g as string,
    list: rows.filter((t) => (group === "service" ? t.discipline : t.area) === g),
    offCount: off.filter((t) => (group === "service" ? t.discipline : t.area) === g).length,
  }));
  const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17];

  if (holiday || isWeekend(d)) {
    return (
      <div className="hatch-shut rounded-card border border-over-dot/40 p-10 text-center">
        <p className="text-h2 font-bold text-over">{holiday ?? weekdayName(d)}</p>
        <p className="mt-1 text-body text-ink-700">
          {holiday ? "Public holiday · no bookings" : "Outside business hours · no bookings"}
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-card border border-border bg-surface">
      <div className="min-w-240">
        <div className="sticky top-0 z-10 flex border-b border-border bg-sunken">
          <div className="w-64 flex-none px-4 py-3 label-caps text-ink-700">
            {workingList.length} of {all.length} working{area !== "all" ? ` · ${area}` : ""}
          </div>
          <div className="relative h-11 flex-1">
            {hours.map((h) => (
              <span
                key={h}
                className="absolute top-3 -translate-x-1/2 text-small font-semibold text-ink-700"
                style={{ left: pct(h * 60) }}
              >
                {h === 12 ? "12 pm" : h > 12 ? `${h - 12} pm` : `${h} am`}
              </span>
            ))}
            {d === 0 && inView(nowMin()) && (
              <span
                className="absolute top-2.5 -translate-x-1/2 rounded-tag bg-over px-1.5 py-0.5 text-caption font-bold text-surface"
                style={{ left: pct(nowMin()) }}
              >
                {clockBare(nowMin())}
              </span>
            )}
          </div>
        </div>
        {groups
          .filter((g) => g.list.length || g.offCount)
          .map((g) => {
            const shut = closed[g.key] && !tall;
            const visits = g.list
              .flatMap(dayVisits)
              .filter((v) => v.status !== "cancelled" && v.status !== "held");
            return (
              <div key={g.key}>
                <button
                  type="button"
                  aria-expanded={!shut}
                  onClick={() => setClosed((c) => ({ ...c, [g.key]: !shut }))}
                  className="flex w-full cursor-pointer items-center border-b border-border bg-canvas text-left text-small hover:bg-sunken"
                >
                  <span className="flex w-64 flex-none items-center gap-2 px-4 py-2.5">
                    {shut ? (
                      <ChevronRight className="size-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-4" aria-hidden="true" />
                    )}
                    <b className="text-ink-900">{g.key}</b>
                    <span className="text-ink-500">{g.list.length} working</span>
                  </span>
                  <span className="text-ink-500">
                    {visits.length} visits{d === 0 ? " today" : ""}
                    {g.offCount ? ` · ${g.offCount} off` : ""}
                    {shut ? " · tap to show" : ""}
                  </span>
                </button>
                {!shut &&
                  g.list.map((t) => (
                    <Row
                      key={t.id}
                      state={state}
                      t={t}
                      d={d}
                      visits={dayVisits(t)}
                      tall={tall}
                      freeOnly={freeOnly}
                      onOpen={onOpen}
                      onFree={(start) =>
                        router.push(`/care/schedule/book?therapist=${t.id}&d=${d}&start=${start}`)
                      }
                    />
                  ))}
              </div>
            );
          })}
        {off.length > 0 && (
          <p className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3 text-small text-ink-700">
            <CalendarOff className="size-4" aria-hidden="true" />
            <b className="text-ink-900">
              {off.length} not working {d === 0 ? "today" : "that day"}:
            </b>
            {off
              .map((t) => `${t.name} (${t.discipline}, ${offLabel(state, t, d) ?? ""})`)
              .join(" · ")}
          </p>
        )}
        <Legend
          extra={
            tall
              ? "Click free time to book · click a visit to open it"
              : "Compact rows · filter by area to see travel and free time"
          }
        />
      </div>
    </div>
  );
}

function Row({
  state,
  t,
  d,
  visits,
  tall,
  freeOnly,
  onOpen,
  onFree,
}: {
  state: FlowState;
  t: Therapist;
  d: number;
  visits: Visit[];
  tall: boolean;
  freeOnly: boolean;
  onOpen: (v: Visit) => void;
  onFree: (start: number) => void;
}) {
  const sorted = [...visits].sort((a, b) => a.start - b.start);
  const counted = sorted.filter((v) => v.status !== "cancelled" && v.status !== "held");
  const gaps = tall ? freeGaps(state, d, visits, t) : [];
  const blocks = dayBlocks(state, t, d).filter((b) => b.kind !== "off");
  const h = hoursOn(t, d);
  return (
    <div className={cn("flex border-b border-border", tall ? "min-h-24" : "h-13")}>
      <Link
        href={`/care/schedule?view=week&therapist=${t.id}&d=${d}`}
        className="flex w-64 flex-none items-center gap-3 px-4 hover:no-underline"
      >
        <Initials name={t.name} size="sm" />
        <span className="min-w-0">
          <span className="block truncate text-small font-semibold text-ink-900">{t.name}</span>
          {tall && (
            <>
              <span className="block text-caption text-ink-500">
                {t.discipline} · {t.base}
              </span>
              <span className="text-caption font-semibold text-accent">
                {counted.length} visits
              </span>
            </>
          )}
        </span>
      </Link>
      <div className="relative flex-1">
        <div
          className="hatch-away absolute inset-y-0 left-0"
          style={{ width: width(START, h?.start ?? OPEN_MIN) }}
        />
        <div
          className="hatch-away absolute inset-y-0 right-0"
          style={{ width: width(h?.end ?? CLOSE_MIN, END) }}
        />
        {[9, 10, 11, 12, 13, 14, 15, 16, 17].map((h) => (
          <span
            key={h}
            className="absolute inset-y-0 border-l border-dashed border-border"
            style={{ left: pct(h * 60) }}
            aria-hidden="true"
          />
        ))}
        {blocks.map((b) => {
          const from = Math.max(b.start, OPEN_MIN);
          const shut = b.kind === "closure" || b.kind === "holiday";
          return (
            <div
              key={`${b.kind}${b.start}`}
              className={cn(
                "absolute inset-y-1.5 flex items-start overflow-hidden rounded-control border-l-4 px-2 py-1 text-caption font-semibold",
                shut
                  ? "hatch-shut border-l-over-dot text-over"
                  : "hatch-away border-l-ink-400 text-ink-700",
              )}
              style={{ left: pct(from), width: width(from, Math.min(b.end, CLOSE_MIN)) }}
            >
              <span className="truncate rounded-tag bg-surface px-1">{b.label}</span>
            </div>
          );
        })}
        {gaps.map((g) => (
          <button
            key={g.start}
            type="button"
            onClick={() => onFree(g.start)}
            className={cn(
              "absolute inset-y-2 cursor-pointer rounded-control border border-dashed px-2 text-left text-caption",
              freeOnly
                ? "border-accent-fill bg-accent-tint text-accent"
                : "border-border-strong text-ink-500 hover:border-accent-fill hover:text-accent",
            )}
            style={{ left: pct(g.start), width: width(g.start, g.end) }}
          >
            <b className="block">Free</b>
            {duration(g.end - g.start)}
          </button>
        ))}
        {!freeOnly &&
          sorted.map((v, i) => {
            const prev = sorted[i - 1];
            return (
              <span key={v.id}>
                {tall && prev && v.travel && v.status !== "cancelled" && (
                  <span
                    className="absolute bottom-1 flex items-center gap-1 text-caption font-semibold text-ink-500"
                    style={{ left: `calc(${pct(v.start)} - 44px)` }}
                  >
                    <Car className="size-3" aria-hidden="true" />
                    {v.travel.min}m
                  </span>
                )}
                <VisitBlock v={v} tall={tall} onOpen={onOpen} />
              </span>
            );
          })}
        {d === 0 && inView(nowMin()) && (
          <span
            className="absolute inset-y-0 w-0.5 bg-over"
            style={{ left: pct(nowMin()) }}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}

function VisitBlock({ v, tall, onOpen }: { v: Visit; tall: boolean; onOpen: (v: Visit) => void }) {
  const done = v.status === "done" || v.status === "dna";
  return (
    <button
      type="button"
      onClick={() => onOpen(v)}
      title={`${v.patient} · ${v.type} · ${clock(v.start)}`}
      className={cn(
        "absolute cursor-pointer overflow-hidden rounded-control border-l-4 px-2 text-left text-caption",
        tall ? "top-2 bottom-6 py-1" : "inset-y-1.5 py-1",
        visitEdge[v.type],
        v.status === "cancelled"
          ? "border border-dashed border-border-strong bg-surface text-ink-500 line-through"
          : v.status === "offer"
            ? "hatch-offer border border-dashed border-visit-assessment"
            : v.status === "held"
              ? "border border-dashed border-available bg-available-bg"
              : tint[v.type],
        done && "opacity-75",
      )}
      style={{ left: pct(v.start), width: width(v.start, v.start + v.length) }}
    >
      <span className="flex items-start justify-between gap-1">
        <b className={cn("truncate", done ? "text-ink-700" : "text-ink-900")}>
          {v.status === "held" ? `Held for ${v.heldFor ?? v.patient}` : v.patient}
        </b>
        {done &&
          (v.closedOff ? (
            <CircleCheck
              className="size-4 flex-none fill-healthy text-surface"
              aria-label="Closed off"
            />
          ) : (
            <span
              className="inline-flex size-4 flex-none items-center justify-center rounded-full bg-watch-dot text-surface"
              aria-label="Not closed off yet"
            >
              <Pencil className="size-2.5" aria-hidden="true" />
            </span>
          ))}
      </span>
      {tall && (
        <span className="block truncate text-ink-500">
          {v.status === "cancelled" && v.movedTo
            ? `moved to ${v.movedTo}`
            : `${v.label ?? v.type} · ${v.place}`}
        </span>
      )}
    </button>
  );
}

function Legend({ extra }: { extra?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-3 text-caption text-ink-700">
      {(Object.keys(visitDot) as VisitType[]).map((t) => (
        <span key={t} className="flex items-center gap-1.5">
          <i className={cn("size-2.5 rounded-sm", visitDot[t])} aria-hidden="true" />
          {t}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <CircleCheck className="size-3.5 fill-healthy text-surface" aria-hidden="true" />
        Closed off
      </span>
      <span className="flex items-center gap-1.5">
        <span
          className="inline-flex size-3.5 items-center justify-center rounded-full bg-watch-dot"
          aria-hidden="true"
        />
        Not closed off yet
      </span>
      <span className="flex items-center gap-1.5">
        <i
          className="size-2.5 rounded-sm border border-dashed border-border-strong"
          aria-hidden="true"
        />
        Cancelled
      </span>
      <span className="flex items-center gap-1.5">
        <i
          className="hatch-offer size-2.5 rounded-sm border border-dashed border-visit-assessment"
          aria-hidden="true"
        />
        Offer waiting
      </span>
      <span className="flex items-center gap-1.5">
        <i
          className="size-2.5 rounded-sm border border-dashed border-available bg-surface"
          aria-hidden="true"
        />
        Held, offered to family
      </span>
      <span className="flex items-center gap-1.5">
        <Car className="size-3.5" aria-hidden="true" />
        Travel
      </span>
      <span className="flex items-center gap-1.5">
        <i className="hatch-away size-2.5 rounded-sm" aria-hidden="true" />
        Leave, held or outside hours
      </span>
      <span className="flex items-center gap-1.5">
        <i className="hatch-shut size-2.5 rounded-sm" aria-hidden="true" />
        Public holiday or closure
      </span>
      {extra && <span className="ml-auto text-ink-500">{extra}</span>}
    </div>
  );
}

const W_START = 8 * 60 + 30;
const W_END = 17 * 60 + 30;
const W_HOUR_PX = 64;
const wy = (m: number) => ((m - W_START) / 60) * W_HOUR_PX;

function WeekView({
  state,
  d,
  therapistId,
  setTherapistId,
  onOpen,
}: {
  state: FlowState;
  d: number;
  therapistId: string;
  setTherapistId: (id: string) => void;
  onOpen: (v: Visit) => void;
}) {
  const t = therapistOf(state, therapistId) ?? must(state.therapists[0], "therapist");
  const mon = mondayOf(d);
  const days = [0, 1, 2, 3, 4].map((i) => mon + i);
  const [drag, setDrag] = useState<string | null>(null);
  const visits = state.visits.filter((v) => v.therapistId === t.id && v.d >= mon && v.d <= mon + 4);
  const counted = visits.filter(
    (v) => v.status === "booked" || v.status === "done" || v.status === "dna",
  );
  const offers = visits.filter((v) => v.status === "offer");
  const booked = counted.reduce((n, v) => n + v.length, 0);
  const travel = counted.reduce(
    (n, v) => n + (v.travel?.min ?? (v.place === "Telehealth" ? 0 : 15)),
    0,
  );
  const km = counted.reduce((n, v) => n + (v.travel?.km ?? (v.place === "Telehealth" ? 0 : 9)), 0);
  const openMinutes = days.reduce((n, x) => {
    const day = bookable(state, t, x);
    return n + (day ? day.end - day.start : 0);
  }, 0);
  /** Off for the whole day, for the header under the date. */
  const wholeDay = (x: number) => {
    if (bookable(state, t, x)) return null;
    const b = dayBlocks(state, t, x)[0];
    return b
      ? b.kind === "held"
        ? "Held for leave"
        : b.kind === "off"
          ? "Day off"
          : b.label
      : null;
  };
  const closes = (x: number) => {
    const c = closureOn(state, t, x);
    return c?.fromMin ? ` · closes ${clock(c.fromMin).replace(":00", "")}` : "";
  };
  const away = state.leave.filter(
    (l) =>
      l.therapistId === t.id && (l.status === "approved" || l.status === "pending") && l.toD >= mon,
  );
  const comingUp = [
    ...upcomingHolidays(mon).map((h) => ({ d: h.d, when: dayShort(h.d), what: h.name })),
    ...away.map((l) => ({
      d: l.fromD,
      when: spanLabel(l.fromD, l.toD),
      what:
        l.status === "pending"
          ? `${firstName(t.name)}'s days held`
          : `${firstName(t.name)} on ${l.type === "Annual leave" ? "annual leave" : "leave"}`,
    })),
    ...state.closures
      .filter((c) => c.toD >= mon && c.fromD <= mon + 45 && closureApplies(c, t))
      .map((c) => ({
        d: c.fromD,
        when: spanLabel(c.fromD, c.toD),
        what: `${c.name}${c.fromMin ? `, from ${clock(c.fromMin).replace(":00", "")}` : ""}`,
      })),
  ]
    .sort((a, b) => a.d - b.d)
    .slice(0, 6);
  const freeAfternoons = days.filter(
    (x) =>
      (bookable(state, t, x)?.end ?? 0) > 14 * 60 &&
      !visits.some((v) => v.d === x && v.start + v.length > 13 * 60 && v.status !== "cancelled"),
  );
  const patientIds = new Set(visits.map((v) => v.patientId));
  const attention = [
    ...state.referrals
      .filter((r) => r.offer?.therapistId === t.id && r.offer.status === "waiting")
      .map((r) => {
        const o = must(r.offer, "offer");
        const slot = must(o.times[o.chosen], "offer time");
        return {
          title: `${r.first} ${r.last} · offer`,
          sub: `${dayShort(slot.d).slice(0, 3)} ${clock(slot.start)} assessment · ${firstName(t.name)} to answer by ${dayShort(o.answerByD).slice(0, 3)} ${clock(o.answerByMin)}`,
        };
      }),
    ...state.changes
      .filter((c) => (c.status === "new" || c.status === "waiting") && patientIds.has(c.patientId))
      .map((c) => ({ title: `${firstName(c.patient)} · change request`, sub: c.summary })),
    ...state.patients.flatMap((p) =>
      p.dva && p.therapistId === t.id && p.dva.total - p.dva.used <= 2
        ? [
            {
              title: `${p.name} · DVA`,
              sub: `Session ${p.dva.used + 1} of ${p.dva.total} · new GP referral needed`,
            },
          ]
        : [],
    ),
  ];

  const drop = (e: DragEvent<HTMLDivElement>, day: number) => {
    e.preventDefault();
    const id = drag;
    setDrag(null);
    if (!id) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const raw = W_START + ((e.clientY - rect.top) / W_HOUR_PX) * 60;
    const start = Math.round(raw / 15) * 15;
    void act({ type: "visit.move", visitId: id, d: day, start });
  };

  const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17];
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <div className="grid min-w-180 grid-cols-[64px_repeat(5,minmax(0,1fr))]">
          <div className="border-b border-border bg-sunken" />
          {days.map((x) => {
            const list = visits.filter((v) => v.d === x);
            const c = list.filter((v) => v.status === "booked" || v.status === "done");
            const held = list.filter((v) => v.status === "held").length;
            const off = list.filter((v) => v.status === "offer").length;
            const k = c.reduce(
              (n, v) => n + (v.travel?.km ?? (v.place === "Telehealth" ? 0 : 9)),
              0,
            );
            return (
              <div
                key={x}
                className={cn(
                  "border-b border-l border-border bg-sunken px-3 py-2.5",
                  x === 0 && "bg-accent-tint",
                )}
              >
                <p
                  className={cn(
                    "text-small font-bold",
                    isHoliday(x) ? "text-over" : "text-ink-900",
                  )}
                >
                  {dayShort(x)}
                </p>
                <p className="text-caption text-ink-500">
                  {isHoliday(x)
                    ? "Public holiday"
                    : wholeDay(x)
                      ? wholeDay(x)
                      : c.length === 0 && held
                        ? `${held} times held`
                        : `${c.length} visits${off ? ` + ${off} offer` : ""}${k ? ` · ${k} km` : ""}`}
                  {!isHoliday(x) && !wholeDay(x) && closes(x)}
                </p>
              </div>
            );
          })}
          <div className="relative" style={{ height: wy(W_END) }}>
            {hours.map((h) => (
              <span
                key={h}
                className="absolute right-2 -translate-y-1/2 text-caption font-semibold text-ink-500"
                style={{ top: wy(h * 60) }}
              >
                {h === 12 ? "12 pm" : h > 12 ? `${h - 12} pm` : `${h} am`}
              </span>
            ))}
          </div>
          {days.map((x) => (
            <div
              key={x}
              className="relative border-l border-border"
              style={{ height: wy(W_END) }}
              onDragOver={(e) => !isHoliday(x) && !wholeDay(x) && e.preventDefault()}
              onDrop={(e) => drop(e, x)}
            >
              <div
                className="hatch-away absolute inset-x-0 top-0"
                style={{ height: wy(hoursOn(t, x)?.start ?? OPEN_MIN) }}
              />
              <div
                className="hatch-away absolute inset-x-0 bottom-0"
                style={{ top: wy(hoursOn(t, x)?.end ?? CLOSE_MIN) }}
              />
              {hours.map((h) => (
                <span
                  key={h}
                  className="absolute inset-x-0 border-t border-dashed border-border"
                  style={{ top: wy(h * 60) }}
                  aria-hidden="true"
                />
              ))}
              {isHoliday(x) ? (
                <div className="hatch-shut absolute inset-1.5 flex flex-col items-center justify-center rounded-control border border-over-dot/40 px-2 text-center">
                  <b className="text-section text-over">{holidayName(x)}</b>
                  <span className="text-small font-semibold text-over">
                    Public holiday · no bookings
                  </span>
                </div>
              ) : (
                <>
                  {dayBlocks(state, t, x).map((b) => {
                    const shut = b.kind === "closure";
                    const h = hoursOn(t, x);
                    const from = Math.max(b.start, W_START);
                    const to = shut ? W_END : Math.min(b.end, W_END);
                    const whole =
                      b.start <= (h?.start ?? OPEN_MIN) && b.end >= (h?.end ?? CLOSE_MIN);
                    return (
                      <div
                        key={`${b.kind}${b.start}`}
                        className={cn(
                          "absolute inset-x-1.5 flex flex-col items-center justify-center rounded-control border px-2 text-center",
                          shut
                            ? "hatch-shut border-over-dot/40 text-over"
                            : "hatch-away border-border text-ink-700",
                        )}
                        style={{
                          top: wy(from) + (whole ? 6 : 0),
                          height: wy(to) - wy(from) - (whole ? 12 : 0),
                        }}
                      >
                        <b className="rounded-tag bg-surface/80 px-1.5 text-small">
                          {shut
                            ? b.start > OPEN_MIN
                              ? `Closed from ${clock(b.start).replace(":00", "")}`
                              : "Closed"
                            : b.kind === "held"
                              ? "Day held"
                              : b.kind === "leave"
                                ? "On leave"
                                : "Day off"}
                        </b>
                        <span className="rounded-tag bg-surface/80 px-1.5 text-caption font-semibold">
                          {b.kind === "held"
                            ? "Leave waiting for HR"
                            : b.kind === "leave"
                              ? "No bookings"
                              : b.label}
                        </span>
                      </div>
                    );
                  })}
                  {visits
                    .filter((v) => v.d === x && v.status !== "cancelled")
                    .map((v) => (
                      <div key={v.id}>
                        {v.travel && v.status !== "held" && (
                          <span
                            className="absolute left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-tag bg-sunken px-1.5 text-caption font-semibold text-ink-500"
                            style={{ top: wy(v.start) - 20 }}
                          >
                            <Car className="size-3" aria-hidden="true" />
                            {v.travel.min}m
                          </span>
                        )}
                        <button
                          type="button"
                          draggable={v.status === "booked"}
                          onDragStart={() => setDrag(v.id)}
                          onClick={() => onOpen(v)}
                          className={cn(
                            "absolute inset-x-1.5 cursor-pointer overflow-hidden rounded-control border-l-4 px-2 py-1 text-left text-caption",
                            visitEdge[v.type],
                            v.status === "offer"
                              ? "hatch-offer border border-dashed border-visit-assessment"
                              : v.status === "held"
                                ? "border border-dashed border-available bg-surface"
                                : tint[v.type],
                          )}
                          style={{
                            top: wy(v.start) + 2,
                            height: Math.max(wy(v.start + v.length) - wy(v.start) - 4, 28),
                          }}
                        >
                          <b
                            className={cn(
                              "block truncate text-small",
                              v.status === "held" ? "text-available" : "text-ink-900",
                            )}
                          >
                            {v.status === "held"
                              ? `Held for ${firstName(v.heldFor ?? v.patient)}`
                              : v.patient}
                          </b>
                          <span className={cn("block text-ink-500", v.length < 60 && "truncate")}>
                            {v.status === "held"
                              ? (v.label ?? "Offered to the family")
                              : `${v.label ?? v.type} · ${v.place}${v.suburb ? ` · ${v.suburb}` : ""}`}
                          </span>
                          {v.status === "offer" && (
                            <b className="mt-0.5 block text-visit-assessment">
                              Offer waiting{v.offerUntil ? ` · answer by ${v.offerUntil}` : ""}
                            </b>
                          )}
                          {v.changeRequested && (
                            <b className="mt-0.5 inline-block rounded-tag bg-available-bg px-1.5 text-available">
                              Change requested
                            </b>
                          )}
                        </button>
                      </div>
                    ))}
                </>
              )}
            </div>
          ))}
        </div>
        <Legend extra="Drag a visit to move it · the same checks run as in Book a visit" />
      </div>

      <aside className="space-y-4">
        <label className="flex items-center gap-3 rounded-card border-2 border-accent-fill bg-surface p-3">
          <Initials name={t.name} size="lg" />
          <span className="min-w-0 flex-1">
            <Select
              value={t.id}
              onChange={(e) => setTherapistId(e.target.value)}
              aria-label="Therapist"
            >
              {state.therapists
                .filter((x) => x.status !== "invited" && x.status !== "inactive")
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </Select>
            <span className="mt-1 block text-caption text-ink-500">
              {t.discipline} · {t.base} · {weekDaysLabel(weekOn(t, mon))}
            </span>
          </span>
        </label>
        <section className="rounded-card border border-border bg-surface p-4 text-small">
          <h3 className="flex items-center gap-2 text-section font-semibold text-ink-900">
            <Clock className="size-4 text-accent" aria-hidden="true" />
            This week
          </h3>
          <dl className="mt-2 divide-y divide-border">
            {[
              ["Booked", `${duration(booked)} of ${Math.round(openMinutes / 60)} h`],
              ["Visits", `${counted.length}${offers.length ? ` + ${offers.length} offer` : ""}`],
              ["Travel", `${duration(travel)} · ${km} km`],
              [
                "Free afternoons",
                freeAfternoons.map((x) => weekdayName(x).slice(0, 3)).join(", ") || "None",
              ],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between py-2">
                <dt className="text-ink-500">{k}</dt>
                <dd className="font-semibold text-ink-900">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="rounded-card border border-border bg-surface p-4 text-small">
          <h3 className="flex items-center gap-2 text-section font-semibold text-ink-900">
            <AlertTriangle className="size-4 text-watch" aria-hidden="true" />
            Needs attention
          </h3>
          {attention.length === 0 ? (
            <p className="mt-2 text-ink-500">Nothing this week.</p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {attention.map((a) => (
                <li key={a.title} className="py-2">
                  <b className="block text-ink-900">{a.title}</b>
                  <span className="text-ink-700">{a.sub}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-card border border-border bg-surface p-4 text-small">
          <h3 className="flex items-center gap-2 text-section font-semibold text-ink-900">
            <CalendarOff className="size-4 text-accent" aria-hidden="true" />
            Coming up
          </h3>
          <dl className="mt-2 divide-y divide-border">
            {comingUp.map((h) => (
              <div key={`${h.when}${h.what}`} className="flex justify-between gap-3 py-2">
                <dt className="flex-none text-ink-500">{h.when}</dt>
                <dd className="text-right font-semibold text-ink-900">{h.what}</dd>
              </div>
            ))}
          </dl>
        </section>
      </aside>
    </div>
  );
}

function MonthView({
  state,
  d,
  onPick,
}: {
  state: FlowState;
  d: number;
  onPick: (d: number) => void;
}) {
  const month = monthName(d);
  // The grid starts on the Monday on or before the 1st.
  const first = d - (dateOf(d) - 1);
  const start = mondayOf(first);
  const cells = useMemo(
    () => Array.from({ length: 42 }, (_, i) => start + i).filter((x) => !isWeekend(x)),
    [start],
  );
  const weeks: number[][] = [];
  for (let i = 0; i < cells.length; i += 5) weeks.push(cells.slice(i, i + 5));
  const shown = weeks.filter((w) => w.some((x) => monthName(x) === month));
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <div className="grid grid-cols-5 border-b border-border bg-sunken">
        {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((w) => (
          <p key={w} className="px-3 py-2 label-caps text-ink-700">
            {w}
          </p>
        ))}
      </div>
      {shown.map((w) => (
        <div key={w[0]} className="grid grid-cols-5">
          {w.map((x) => {
            const stats = dayStats(state, x);
            const offers = state.visits.filter((v) => v.d === x && v.status === "offer").length;
            const out = monthName(x) !== month;
            return (
              <button
                key={x}
                type="button"
                onClick={() => onPick(x)}
                className={cn(
                  "min-h-28 cursor-pointer border-r border-b border-border p-3 text-left align-top hover:bg-sunken",
                  out && "bg-canvas text-ink-400",
                  isHoliday(x) && "hatch-closed",
                  x === 0 && "ring-2 ring-accent-fill ring-inset",
                )}
              >
                <span
                  className={cn(
                    "text-small font-bold",
                    isHoliday(x) ? "text-over" : "text-ink-900",
                  )}
                >
                  {dateOf(x)}
                </span>
                {isHoliday(x) ? (
                  <span className="mt-1 block text-caption font-semibold text-over">
                    {holidayName(x)}
                  </span>
                ) : (
                  <span className="mt-1 block space-y-0.5 text-caption text-ink-700">
                    <span className="block font-semibold">{stats.total} visits</span>
                    {(() => {
                      const c = closureForAll(state, x);
                      return c ? (
                        <span className="block font-semibold text-over">
                          {c.fromMin ? `Closes ${clock(c.fromMin).replace(":00", "")}` : c.name}
                        </span>
                      ) : null;
                    })()}
                    {stats.cancelled > 0 && (
                      <span className="block text-over">{stats.cancelled} cancelled</span>
                    )}
                    {offers > 0 && (
                      <span className="block text-visit-assessment">{offers} offer waiting</span>
                    )}
                    {x < 0 && stats.notClosed.length > 0 && (
                      <span className="block text-watch">
                        {stats.notClosed.length} not closed off
                      </span>
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
      <p className="flex items-center gap-2 px-4 py-3 text-caption text-ink-500">
        <ChevronUp className="size-3.5" aria-hidden="true" />
        Click a day to open it · {dayLong(0)} is today
      </p>
    </div>
  );
}
