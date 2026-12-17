"use client";

import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  MapPin,
  ShieldCheck,
  Timer,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, useResource } from "@/lib/live/client";
import { shortDate, timeOfDay } from "@/lib/live/time";
import {
  addDays,
  awayLabel,
  closedDays,
  hm,
  hourGroups,
  hoursFor,
  mondayOf,
  takesTime,
  weekHours,
  weekdayOf,
  type ScheduleRequestDto,
  type ScheduleVisit,
} from "@/lib/live/schedule-view";
import type { TherapistHomeDto, TimeOffDto, WeeklyHoursDto } from "@/lib/live/types";
import { AvailabilityEditor } from "../availability-editor";
import {
  clock12,
  dayMonth,
  dayNumber,
  firstName,
  hourLabel,
  monthYear,
  weekdayShort,
} from "./format";
import type { ScheduleState } from "./state";

export function RailCard({
  title,
  icon: Icon,
  count,
  action,
  children,
}: {
  title: string;
  icon?: typeof Inbox;
  count?: number;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <header className="mb-3 flex items-center gap-2">
        {Icon && <Icon className="size-4.5 text-ink-700" aria-hidden="true" />}
        <h2 className="text-section font-semibold text-ink-900">{title}</h2>
        {count ? (
          <span className="rounded-full bg-over-bg px-2 py-0.5 text-caption font-semibold text-over">
            {count}
          </span>
        ) : null}
        <span className="ml-auto">{action}</span>
      </header>
      {children}
    </section>
  );
}

/** A month the size of the rail. The days of the week being looked at are filled in. */
export function MiniMonth({ s }: { s: ScheduleState }) {
  const first = `${s.focus.slice(0, 7)}-01`;
  const start = mondayOf(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = days.length / 7;
  const shown = s.view === "month" ? null : s.week;
  const isFiveDay = (day: string) => weekdayOf(day) <= 5;
  const move = (n: number) => {
    const [y = 2026, m = 1] = first.slice(0, 7).split("-").map(Number);
    s.go(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10));
  };
  const closed = closedDays(
    first,
    addDays(first, 40).slice(0, 7) === first.slice(0, 7)
      ? addDays(first, 40)
      : first.slice(0, 7) + "-31",
    s.data?.holidays ?? [],
    [],
  ).filter((c) => c.kind === "holiday" && c.day.slice(0, 7) === first.slice(0, 7));
  const upcoming = (s.data?.holidays ?? []).filter(
    (h) => h.day >= s.today && h.day <= addDays(s.today, 21),
  );
  const note = upcoming.length ? upcoming : closed.map((c) => ({ day: c.day, name: c.label }));
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-section font-semibold text-ink-900">{monthYear(first)}</h2>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => move(-1)}
            className="flex size-8 cursor-pointer items-center justify-center rounded-control text-ink-700 hover:bg-sunken"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => move(1)}
            className="flex size-8 cursor-pointer items-center justify-center rounded-control text-ink-700 hover:bg-sunken"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>
      <div
        role="grid"
        aria-label={monthYear(first)}
        className="grid grid-cols-7 gap-y-1 text-center"
      >
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span
            key={i}
            role="columnheader"
            className="pb-1 text-caption font-semibold text-ink-500"
          >
            {d}
          </span>
        ))}
        {days.slice(0, weeks * 7).map((day) => {
          const inMonth = day.slice(0, 7) === first.slice(0, 7);
          const inWeek = shown && day >= shown.from && day <= shown.to && isFiveDay(day);
          const isToday = day === s.today;
          return (
            <button
              key={day}
              type="button"
              role="gridcell"
              aria-label={`${dayNumber(day)} ${monthYear(day)}`}
              aria-current={isToday ? "date" : undefined}
              onClick={() => s.go(day)}
              className={cn(
                "mx-auto flex h-9 w-full cursor-pointer items-center justify-center text-small",
                "rounded-full",
                isToday
                  ? "bg-accent-fill font-bold text-on-accent"
                  : inWeek
                    ? "bg-accent-tint font-semibold text-accent"
                    : "hover:bg-sunken",
                !inMonth && !inWeek && !isToday && "text-ink-400",
              )}
            >
              {dayNumber(day)}
            </button>
          );
        })}
      </div>
      {note.length > 0 && (
        <p className="mt-3 rounded-control border border-dashed border-border-strong px-3 py-2.5 text-small text-ink-700">
          {note.map((h) => dayMonth(h.day)).join(", ")} {note.length === 1 ? "is a" : "are"} QLD
          public {note.length === 1 ? "holiday" : "holidays"}
        </p>
      )}
    </section>
  );
}

const requestLine = (r: ScheduleRequestDto) => {
  const when = `${weekdayShort(r.from.start.slice(0, 10))} ${clock12(r.from.start)}`;
  if (r.kind === "setting" && r.to.setting) return `${when} · ${r.from.setting} → ${r.to.setting}`;
  if (r.to.start) {
    const fit =
      r.fit === "free"
        ? "you're free"
        : r.fit === "clash"
          ? `clash with ${r.clashWith ?? "a visit"}`
          : r.fit === "closed"
            ? "you're away"
            : "outside your hours";
    return `Asks ${clock12(r.to.start)} · ${fit}`;
  }
  return `${when} · ${r.reason || "Asks for a change"}`;
};

export function RequestsCard({
  s,
  onReview,
}: {
  s: ScheduleState;
  onReview: (appointmentId: string) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const requests = s.data?.requests ?? [];
  const pending = s.data?.pending ?? 0;
  async function accept(r: ScheduleRequestDto) {
    setBusy(`${r.appointmentId}:${r.index}`);
    try {
      await api("/api/me/requests", {
        body: { appointmentId: r.appointmentId, index: r.index, decision: "accept" },
      });
      toast("Request accepted. The visit moved.");
      s.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't accept that request.", { tone: "error" });
    } finally {
      setBusy(null);
    }
  }
  return (
    <RailCard title="Requests" icon={Inbox} count={requests.length}>
      <ul className="flex flex-col divide-y divide-border">
        {requests.map((r) => {
          const quick = r.fit === "free" && r.to.start !== null;
          const Icon = r.kind === "time" ? Clock : CalendarClock;
          return (
            <li
              key={`${r.appointmentId}:${r.index}`}
              className="flex items-start gap-3 py-3 first:pt-0"
            >
              <Icon className="mt-0.5 size-4.5 flex-none text-watch" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-small font-semibold text-ink-900">
                  Change {r.kind === "setting" ? "setting" : "time"} · {firstName(r.patient)}
                </p>
                <p className="text-caption text-ink-500">{requestLine(r)}</p>
              </div>
              {quick ? (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busy !== null}
                  onClick={() => accept(r)}
                >
                  Accept
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => onReview(r.appointmentId)}>
                  Review
                </Button>
              )}
            </li>
          );
        })}
        <li className="flex items-start gap-3 py-3 last:pb-0">
          <Users className="mt-0.5 size-4.5 flex-none text-ink-700" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-small font-semibold text-ink-900">New patient requests</p>
            <p className="text-caption text-ink-500">
              {pending ? `${pending} waiting` : "None waiting"}
            </p>
          </div>
          {pending > 0 && (
            <a
              href="/therapist"
              className="inline-flex h-8 items-center rounded-control border border-border-strong px-3 text-small font-semibold text-ink-900 hover:bg-sunken"
            >
              Review
            </a>
          )}
        </li>
      </ul>
    </RailCard>
  );
}

export function useWeekStats(s: ScheduleState) {
  const d = s.data;
  if (!d) return null;
  return weekHours(d.events, d.blocks, d.away, d.hours, s.week.from);
}

/** The week's booked time against the hours worked, split into visits, meetings, travel and leave. */
export function ThisWeekCard({ s }: { s: ScheduleState }) {
  const w = useWeekStats(s);
  if (!w) return null;
  const pct = (n: number) => (w.capacityMin ? Math.min(100, (n / w.capacityMin) * 100) : 0);
  const rows = [
    { label: `Visits ${hm(w.visitMin)}`, dot: "bg-visit-session", n: w.visitMin },
    { label: `Meeting ${hm(w.meetingMin)}`, dot: "bg-ink-500", n: w.meetingMin },
    { label: `Travel ${hm(w.travelMin)}`, dot: "bg-ink-400", n: w.travelMin },
    { label: `Leave ${hm(w.leaveMin)}`, dot: "bg-border-strong", n: w.leaveMin },
  ];
  return (
    <RailCard title="This week" icon={Timer}>
      <p className="flex items-baseline justify-between text-small">
        <span className="text-ink-700">Booked</span>
        <span className="font-semibold text-ink-900">
          {hm(w.bookedMin)} of {hm(w.capacityMin)}
        </span>
      </p>
      <div
        role="img"
        aria-label={`Booked ${hm(w.bookedMin)} of ${hm(w.capacityMin)}`}
        className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-sunken"
      >
        {rows.map((r) => (
          <i key={r.label} className={r.dot} style={{ width: `${pct(r.n)}%` }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-small text-ink-900">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            <i aria-hidden="true" className={cn("size-3.5 rounded-[4px]", r.dot)} />
            {r.label}
          </li>
        ))}
      </ul>
    </RailCard>
  );
}

const colours: { label: string; dot: string }[] = [
  { label: "Assessment", dot: "bg-visit-assessment" },
  { label: "Session", dot: "bg-visit-session" },
  { label: "Review", dot: "bg-visit-review" },
  { label: "Discharge", dot: "bg-visit-discharge" },
  { label: "Meeting", dot: "bg-visit-meeting" },
];

export function ColoursCard() {
  return (
    <RailCard title="Colours">
      <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-small text-ink-900">
        {colours.map((c) => (
          <li key={c.label} className="flex items-center gap-2">
            <i aria-hidden="true" className={cn("size-3.5 rounded-[4px]", c.dot)} />
            {c.label}
          </li>
        ))}
        <li className="flex items-center gap-2 font-semibold text-available">Telehealth</li>
      </ul>
    </RailCard>
  );
}

/** What is still open on this week's visits, so none is a surprise at the door. */
export function BeforeVisitsCard({ events }: { events: ScheduleVisit[] }) {
  const groups = [
    { id: "consent", title: "Consent to confirm", icon: ShieldCheck, tone: "text-watch" },
    { id: "address", title: "Address to check", icon: MapPin, tone: "text-over" },
    { id: "access", title: "Access notes missing", icon: TriangleAlert, tone: "text-watch" },
  ] as const;
  const live = events.filter(takesTime);
  const rows = groups
    .map((g) => ({
      ...g,
      names: [
        ...new Set(
          live
            .filter((e) => e.readiness.some((r) => r.id === g.id))
            .map((e) => firstName(e.patient)),
        ),
      ],
    }))
    .filter((g) => g.names.length);
  return (
    <RailCard title="Before this week's visits">
      {rows.length === 0 ? (
        <p className="text-small text-ink-500">Nothing is waiting on this week&apos;s visits.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {rows.map((g) => (
            <li key={g.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              <g.icon className={cn("mt-0.5 size-4.5 flex-none", g.tone)} aria-hidden="true" />
              <div>
                <p className="text-small font-semibold text-ink-900">{g.title}</p>
                <p className="text-caption text-ink-500">{g.names.join(" · ")}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </RailCard>
  );
}

type Mine = { weekly: WeeklyHoursDto[]; timeOff: TimeOffDto[] };

export function AvailabilityCard({ s }: { s: ScheduleState }) {
  const [open, setOpen] = useState(false);
  const mine = useResource<Mine>("/api/me/availability");
  const w = useWeekStats(s);
  const d = s.data;
  if (!d) return null;
  const monday = s.week.from;
  const groups = hourGroups(
    Array.from({ length: 5 }, (_, i) => addDays(monday, i)).flatMap((day, i) => {
      const open = hoursFor(day, d.hours);
      return open ? [{ weekday: i + 1, ...open }] : [];
    }),
  );
  const leave = Array.from({ length: 5 }, (_, i) => addDays(monday, i)).flatMap((day) => {
    const l = awayLabel(day, d.away);
    return l
      ? [
          `${weekdayShort(day)} ${dayMonth(day)} · ${l.replace(/^Leave /, "").replace("On leave", "all day")}`,
        ]
      : [];
  });
  return (
    <RailCard
      title="My availability"
      action={
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="cursor-pointer text-small font-semibold text-accent hover:underline"
        >
          Edit
        </button>
      }
    >
      <dl className="flex flex-col divide-y divide-dashed divide-border-strong text-small">
        {groups.map((g) => (
          <Row key={g.days} k={g.days} v={`${clock12Min(g.start)} – ${clock12Min(g.end)}`} />
        ))}
        {groups.length === 0 && <Row k="Mon–Fri" v="Not working" />}
        <Row k="Leave" v={leave[0] ?? "None this week"} />
        {w && <Row k="This week" v={`${hm(w.bookedMin)} of ${hm(w.capacityMin)} booked`} />}
      </dl>
      {open && mine.data && (
        <Sheet
          title="My availability"
          description="Your working days and hours."
          onClose={() => setOpen(false)}
        >
          <AvailabilityEditor
            weekly={mine.data.weekly}
            timeOff={mine.data.timeOff}
            onSaved={() => {
              mine.reload();
              s.reload();
            }}
          />
        </Sheet>
      )}
    </RailCard>
  );
}

const clock12Min = (min: number) => {
  const h = Math.floor(min / 60);
  return `${h % 12 === 0 ? 12 : h % 12}${min % 60 ? `:${String(min % 60).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-ink-700">{k}</dt>
      <dd className="text-right font-semibold text-ink-900">{v}</dd>
    </div>
  );
}

/** Past visits with no attendance recorded: the same list and count as the Today card. */
export function ToCloseOffCard({ onOpen }: { onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const home = useResource<TherapistHomeDto>("/api/care/therapist", (e) => e.type === "care");
  const waiting = home.data?.toRecord ?? [];
  if (waiting.length === 0) return null;
  return (
    <RailCard title={`To close off · ${waiting.length}`}>
      <ul className="flex flex-col gap-2">
        {waiting.slice(0, all ? undefined : 5).map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0 text-small">
              <b className="block truncate text-ink-900">{v.clientName}</b>
              <span className="text-caption text-ink-500">
                {shortDate(v.start)} · {timeOfDay(v.start)}
              </span>
            </span>
            <Button size="sm" variant="secondary" onClick={() => onOpen(v.id)}>
              Close off
            </Button>
          </li>
        ))}
      </ul>
      {waiting.length > 5 && (
        <Button size="sm" variant="ghost" className="mt-2" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${waiting.length}`}
        </Button>
      )}
      <ButtonLink
        size="sm"
        variant="secondary"
        className="mt-2"
        href="/therapist/schedule/close-off"
      >
        Close off several at once
      </ButtonLink>
    </RailCard>
  );
}

export { hourLabel };
