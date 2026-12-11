"use client";

import { AlertTriangle, CalendarOff, ChevronDown, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { photoFor, type PhotoKind } from "@/lib/avatars";
import { useNow } from "@/lib/live/client";
import type { ScheduleBoardDto, ScheduleEventDto } from "@/lib/live/scheduling";
import { cn } from "@/lib/cn";

/* ------------------------------------------------------------ Brisbane time */

const TZ = "Australia/Brisbane";
const OFFSET = 10 * 3_600_000;
export const DAY = 86_400_000;
/** Midnight Brisbane, as a UTC timestamp. */
export const dayStart = (ms: number) => Math.floor((ms + OFFSET) / DAY) * DAY - OFFSET;
export const keyOf = (ms: number) => new Date(ms + OFFSET).toISOString().slice(0, 10);
export const minutesOf = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + OFFSET);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
export const weekdayOf = (ms: number) => ((new Date(ms + OFFSET).getUTCDay() + 6) % 7) + 1;
export const monthOf = (ms: number) => keyOf(ms).slice(0, 7);
export const fmt = (ms: number | string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...opts }).format(new Date(ms));
export const time = (iso: string) => fmt(iso, { hour: "numeric", minute: "2-digit" });
/** "9:00", "2:15": a slot's clock time without am or pm. */
const clock = (ms: number) =>
  fmt(ms, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?[ap]m$/i, "");
const shortDay = (ms: number | string) =>
  fmt(ms, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");

const START_HOUR = 8;
const END_HOUR = 18;
/** Clinic hours: a visit outside these is flagged to check. */
const OPEN = START_HOUR * 60;
const CLOSE = END_HOUR * 60;
const PAGE_SIZE = 10;

export type View = "day" | "week" | "month";
export type TeamMember = ScheduleBoardDto["therapists"][number];

/* ------------------------------------------------------------ visit kinds */

export type Kind = "assessment" | "session" | "review";

export function kindOf(e: Pick<ScheduleEventDto, "purpose">): Kind {
  const p = e.purpose.toLowerCase();
  if (p.includes("assessment")) return "assessment";
  if (p.includes("review")) return "review";
  return "session";
}

const KIND = {
  assessment: {
    block: "border-l-kind-violet bg-kind-violet/12",
    text: "text-kind-violet",
    dot: "bg-kind-violet",
    label: "Assessment",
  },
  session: {
    block: "border-l-healthy-dot bg-healthy-bg",
    text: "text-healthy",
    dot: "bg-healthy-dot",
    label: "Session",
  },
  review: {
    block: "border-l-watch-dot bg-watch-bg",
    text: "text-watch",
    dot: "bg-watch-dot",
    label: "Review",
  },
} as const;

export const settings = ["Home", "School", "Telehealth", "Day Program", "Community"] as const;
export type Setting = (typeof settings)[number];

export function settingOf(e: Pick<ScheduleEventDto, "location" | "modality">): Setting {
  if (e.modality === "Telehealth" || e.location === "Telehealth") return "Telehealth";
  const l = e.location.toLowerCase();
  if (l.includes("school")) return "School";
  if (l.includes("day program") || l.includes("daycare") || l.includes("clinic"))
    return "Day Program";
  if (l.includes("community")) return "Community";
  return "Home";
}

const ICON: Record<Setting, string> = {
  Home: "🏠",
  School: "🏫",
  Telehealth: "💻",
  "Day Program": "🏢",
  Community: "📍",
};

function SettingIcon({ s }: { s: Setting }) {
  return (
    <span role="img" aria-label={s} className="text-label leading-none">
      {ICON[s]}
    </span>
  );
}

/** "Initial assess", "S4/10", "Review": the second line of a visit on the day timeline. */
function shortPurpose(e: ScheduleEventDto) {
  const k = kindOf(e);
  if (k === "assessment")
    return e.purpose === "Assessment Continuation" ? "Assess cont." : "Initial assess";
  if (k === "review") return "Review";
  if (e.series) return `S${e.series.index}/${e.series.total}`;
  if (e.purpose === "Telehealth Consultation") return "Telehealth";
  return e.purpose === "Treatment Session" ? "Session" : e.purpose;
}

/** "Initial assessment", "Session 5/10": the second line in a clinician's week. */
function longPurpose(e: ScheduleEventDto) {
  const k = kindOf(e);
  if (k === "assessment")
    return e.purpose === "Assessment Continuation" ? "Assessment continued" : "Initial assessment";
  if (k === "review") return "Review";
  if (e.series) return `Session ${e.series.index}/${e.series.total}`;
  if (e.purpose === "Telehealth Consultation") return "Telehealth";
  return e.purpose === "Treatment Session" ? "Session" : e.purpose;
}

/** "Muhammad Z." */
export const shortName = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0]?.toUpperCase()}.` : (first ?? name);
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export const disciplineShort = (d: string) =>
  (
    ({
      "Occupational Therapy": "OT",
      "Speech Pathology": "Speech",
      "Speech Therapy": "Speech",
      "Exercise Physiology": "Exercise Phys",
      Physiotherapy: "Physio",
    }) as Record<string, string>
  )[d] ?? d;

export const listed = (e: ScheduleEventDto) =>
  e.status !== "Cancelled" && e.status !== "Rescheduled";
const done = (e: ScheduleEventDto) =>
  e.status === "Completed" || e.status === "No-show" || e.status === "Unable to Complete";
export const outOfHours = (e: ScheduleEventDto) =>
  listed(e) && (minutesOf(e.start) < OPEN || minutesOf(e.end) > CLOSE || minutesOf(e.end) < OPEN);
const lengthOf = (e: ScheduleEventDto) =>
  (new Date(e.end).getTime() - new Date(e.start).getTime()) / 60_000;

/** A visit can be dragged to a new time while it's still ahead and not yet closed. */
const movable = (e: ScheduleEventDto, now: number) =>
  (e.rawStatus === "booked" || e.rawStatus === "tentative") && new Date(e.start).getTime() > now;

const hoursText = (minutes: number) => {
  const h = minutes / 60;
  return `${h >= 100 ? Math.round(h) : Math.round(h * 10) / 10} h`;
};

/* ------------------------------------------------------------ small parts */

/** A person's photo when one is on file; otherwise their initials ("Qasim Mirza" = QM). */
export function PersonBadge({
  name,
  kind,
  size = 36,
}: {
  name: string;
  kind?: PhotoKind;
  size?: number;
}) {
  if (photoFor(name, kind)) return <Avatar name={name} kind={kind} size={size} />;
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="flex flex-none items-center justify-center rounded-full bg-ink-900 text-caption font-bold text-surface"
    >
      {initials(name)}
    </span>
  );
}

export type ChipTone = "watch" | "over" | "healthy" | "neutral";
const CHIP: Record<ChipTone, string> = {
  watch: "bg-watch-bg text-watch",
  over: "bg-over-bg text-over",
  healthy: "bg-healthy-bg text-healthy",
  neutral: "bg-sunken text-ink-700",
};

export function Chip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-tag px-2 py-0.5 text-caption font-semibold whitespace-nowrap",
        CHIP[tone],
      )}
    >
      {children}
    </span>
  );
}

/** A segmented switch whose chosen option is solid ink, as on the calendar's header. */
export function InkSegmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface p-1"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "h-8 cursor-pointer rounded-control px-3 text-small transition-colors duration-(--duration-fast)",
            value === o.id
              ? "bg-ink-900 font-semibold text-surface"
              : "text-ink-700 hover:text-ink-900",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** "Clinician All ▾": a filter that opens a short list under itself. */
export function FilterPill({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (ev: MouseEvent) => {
      if (!box.current?.contains(ev.target as Node)) setOpen(false);
    };
    const key = (ev: KeyboardEvent) => ev.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const chosen = options.find((o) => o.id === value);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "inline-flex h-9 cursor-pointer items-center gap-1 rounded-control border bg-surface px-3 text-small whitespace-nowrap text-ink-700 transition-colors hover:border-border-strong",
          open ? "border-border-strong" : "border-border",
        )}
      >
        {label} <span className="font-semibold text-ink-900">{chosen?.label ?? "All"}</span>
        <ChevronDown className="size-3.5 text-ink-900" strokeWidth={2.5} aria-hidden="true" />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={label}
          className="absolute top-full left-0 z-30 mt-1 max-h-72 min-w-48 overflow-y-auto rounded-control border border-border bg-raised p-1 shadow-overlay"
        >
          {[{ id: "", label: "All" }, ...options].map((o) => (
            <li key={o.id || "all"}>
              <button
                type="button"
                role="option"
                aria-selected={o.id === value}
                onClick={() => {
                  onChange(o.id);
                  setOpen(false);
                }}
                className={cn(
                  "w-full cursor-pointer rounded-control px-3 py-1.5 text-left text-small whitespace-nowrap hover:bg-sunken",
                  o.id === value ? "bg-accent-tint font-semibold text-accent" : "text-ink-900",
                )}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export type Kpi = { label: string; value: string; sub: string; tone?: "watch" | "over" };

export function KpiCards({ items, bare = false }: { items: Kpi[]; bare?: boolean }) {
  const cards = items.map((k) => (
    <div
      key={k.label}
      className={cn(
        "rounded-card border px-4 py-3.5",
        k.tone === "watch"
          ? "border-watch-dot/25 bg-watch-bg"
          : k.tone === "over"
            ? "border-over-dot/25 bg-over-bg"
            : "border-border bg-surface",
      )}
    >
      <p className="label-caps text-ink-700">{k.label}</p>
      <p
        className={cn(
          "mt-1 text-h2 leading-tight font-bold tracking-tight",
          k.tone === "watch" ? "text-watch" : k.tone === "over" ? "text-over" : "text-ink-900",
        )}
      >
        {k.value}
      </p>
      <p className="mt-0.5 text-small text-ink-500">{k.sub}</p>
    </div>
  ));
  // `bare` hands the cards to a grid of the caller's own (a page with five figures, say).
  return bare ? (
    cards
  ) : (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{cards}</div>
  );
}

function Swatch({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn("size-3 flex-none rounded-[3px]", className)} />;
}

function SettingsLegend() {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {(["Home", "School", "Telehealth", "Day Program"] as const).map((s, i) => (
        <span key={s} className="inline-flex items-center gap-1">
          {i > 0 && <span aria-hidden="true">·</span>}
          <SettingIcon s={s} /> {s}
        </span>
      ))}
    </span>
  );
}

export function Legend({ view }: { view: "day" | "week" | "month" }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border px-4 py-2.5 text-small text-ink-500">
      {view === "month" ? (
        <>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className={KIND.assessment.dot} /> Assessments
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className={KIND.session.dot} /> Sessions
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className={KIND.review.dot} /> Reviews
          </span>
          <span>Thin bar = % of team time booked</span>
          <span>Grey days = weekend (outside Mon–Fri 9–5)</span>
          <span>Click a day to open it</span>
        </>
      ) : (
        <>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className={KIND.assessment.dot} /> Assessment
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className={KIND.session.dot} />
            {view === "day" ? "Session (S7/12 = session 7 of 12)" : "Session (S7 = session 7)"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className={KIND.review.dot} /> Review
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className="border-2 border-over-dot bg-surface" />
            {view === "day" ? "Clash" : "Clash or out of hours"}
          </span>
          <SettingsLegend />
          {view === "day" && <span>Faded = done</span>}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ figures */

export type Period = { from: number; to: number };

export function periodOf(view: View, anchor: number): Period {
  if (view === "day") return { from: anchor, to: anchor + DAY };
  if (view === "week") {
    const monday = anchor - (weekdayOf(anchor) - 1) * DAY;
    return { from: monday, to: monday + 5 * DAY };
  }
  const first = dayStart(Date.parse(`${monthOf(anchor)}-01T12:00:00+10:00`));
  const next = new Date(first + OFFSET);
  next.setUTCMonth(next.getUTCMonth() + 1, 1);
  return { from: first, to: dayStart(next.getTime() - OFFSET + 12 * 3_600_000) };
}

export const within = (e: ScheduleEventDto, p: Period) => {
  const s = new Date(e.start).getTime();
  return s >= p.from && s < p.to;
};

/** Booked and rostered minutes for a group of clinicians across some days. */
function capacity(team: TeamMember[], events: ScheduleEventDto[], days: number[]) {
  let rostered = 0;
  let booked = 0;
  for (const d of days) {
    const key = keyOf(d);
    for (const t of team) {
      const r = t.weekly.find((w) => w.weekday === weekdayOf(d));
      const away = t.timeOff.some((o) => o.from <= key && key <= o.to);
      if (r && !away) rostered += r.end - r.start;
    }
  }
  for (const e of events) if (listed(e)) booked += lengthOf(e);
  return { rostered, booked };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function kindCounts(events: ScheduleEventDto[]) {
  const c = { assessment: 0, session: 0, review: 0 };
  for (const e of events) if (listed(e)) c[kindOf(e)] += 1;
  return c;
}

/* ------------------------------------------------------------ exceptions */

export type ExceptionItem = {
  id: string;
  group: "leave" | "dayoff" | "hours" | "clash" | "blocked" | "change";
  title: string;
  detail: string;
  tag: string;
  event: ScheduleEventDto;
};

const GROUP_TITLE: Record<ExceptionItem["group"], string> = {
  clash: "Clashes",
  leave: "Clinician on leave",
  dayoff: "Booked on a day off",
  hours: "Outside business hours",
  blocked: "Clinician can't deliver",
  change: "Change requested",
};

/**
 * True when a visit falls on a day its clinician isn't rostered (and isn't already on leave, which
 * has its own exception).
 */
export function onDayOff(e: ScheduleEventDto, team: TeamMember[]) {
  const t = team.find((x) => x.id === e.therapistId);
  if (!t || e.flags.some((f) => f.kind === "leave")) return false;
  const day = new Date(e.start).getTime();
  return !t.weekly.some((w) => w.weekday === weekdayOf(day));
}

/** Everything in a period someone has to fix, one line each; a clash pair is one line. */
export function exceptionsOf(events: ScheduleEventDto[], team: TeamMember[] = []): ExceptionItem[] {
  const out: ExceptionItem[] = [];
  const paired = new Set<string>();
  const when = (e: ScheduleEventDto) => `${shortDay(e.start)}, ${time(e.start)}`;
  for (const e of events) {
    if (!listed(e)) continue;
    const conflict = e.flags.find((f) => f.kind === "conflict");
    if (conflict && !paired.has(e.id)) {
      const other = events.find(
        (o) =>
          o.id !== e.id &&
          o.therapistId === e.therapistId &&
          listed(o) &&
          o.start < e.end &&
          e.start < o.end,
      );
      paired.add(e.id);
      if (other) paired.add(other.id);
      out.push({
        id: `clash-${e.id}`,
        group: "clash",
        title: other ? `${e.patient} · ${other.patient}` : e.patient,
        detail: other
          ? `${e.therapist} double-booked · ${time(e.start).replace(/\s?[ap]m$/i, "")} & ${time(other.start)}`
          : conflict.label,
        tag: "Clash",
        event: e,
      });
    }
    if (e.flags.some((f) => f.kind === "leave"))
      out.push({
        id: `leave-${e.id}`,
        group: "leave",
        title: `${e.patient} · ${when(e)}`,
        detail: `${e.therapist} is on leave`,
        tag: "Reassign",
        event: e,
      });
    if (onDayOff(e, team))
      out.push({
        id: `dayoff-${e.id}`,
        group: "dayoff",
        title: `${e.patient} · ${when(e)}`,
        detail: `${e.therapist} doesn't work ${fmt(e.start, { weekday: "long" })}s`,
        tag: "Move or reassign",
        event: e,
      });
    const blocked = e.flags.find((f) => f.kind === "blocked");
    if (blocked) {
      const expired = /registration expired (\d{4}-\d{2}-\d{2})/i.exec(blocked.label);
      out.push({
        id: `blocked-${e.id}`,
        group: "blocked",
        title: `${e.patient} · ${shortDay(e.start)}`,
        detail: expired
          ? `Clinician registration expired ${fmt(`${expired[1]}T12:00:00+10:00`, { day: "numeric", month: "short" })}`
          : blocked.label.replace(/^Clinician can't deliver: /, ""),
        tag: "Reassign",
        event: e,
      });
    }
    if (outOfHours(e))
      out.push({
        id: `hours-${e.id}`,
        group: "hours",
        title: `${e.patient} · ${shortDay(e.start)}`,
        detail: `Booked at ${time(e.start)}`,
        tag: "Check time",
        event: e,
      });
    const change = e.flags.find((f) => f.kind === "change");
    if (change)
      out.push({
        id: `change-${e.id}`,
        group: "change",
        title: `${e.patient} · ${when(e)}`,
        detail: change.label,
        tag: "Reply",
        event: e,
      });
  }
  return out;
}

/** "1 clash · 1 registration expired", "3 leave clashes · 3 out of hours". */
export function exceptionSummary(items: ExceptionItem[]) {
  const n = (g: ExceptionItem["group"]) => items.filter((i) => i.group === g).length;
  const parts = [
    n("clash") && plural(n("clash"), "clash", "clashes"),
    n("leave") && plural(n("leave"), "leave clash", "leave clashes"),
    n("dayoff") && `${n("dayoff")} on a day off`,
    n("blocked") &&
      (items.some((i) => i.group === "blocked" && i.detail.includes("registration"))
        ? `${n("blocked")} registration expired`
        : `${n("blocked")} can't deliver`),
    n("hours") && `${n("hours")} out of hours`,
    n("change") && plural(n("change"), "change request"),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "nothing to fix";
}

/** How many visits an exception list covers (a clash counts both visits). */
export const exceptionCount = (items: ExceptionItem[]) =>
  items.reduce((n, i) => n + (i.group === "clash" && i.title.includes(" · ") ? 2 : 1), 0);

/* ------------------------------------------------------------ KPI sets */

export function dayKpis(
  board: ScheduleBoardDto,
  team: TeamMember[],
  events: ScheduleEventDto[],
  anchor: number,
  now: number,
  exceptions: ExceptionItem[],
): Kpi[] {
  const today = keyOf(anchor) === keyOf(now);
  const day = events.filter((e) => keyOf(new Date(e.start).getTime()) === keyOf(anchor));
  const live = day.filter(listed);
  const finished = live.filter(done).length;
  const { rostered, booked } = capacity(team, live, [anchor]);
  const conditional = board.unscheduled.filter((u) => u.readiness !== "Ready").length;
  const oldest = board.pending.reduce(
    (m, p) => Math.max(m, Math.floor((now - new Date(p.since).getTime()) / DAY)),
    0,
  );
  const label = today ? "today" : shortDay(anchor);
  return [
    {
      label: `Visits ${label}`,
      value: String(live.length),
      sub: `${finished} done · ${live.length - finished} to go · ${plural(kindCounts(live).assessment, "assessment")}`,
    },
    {
      label: `Free time ${label}`,
      value: hoursText(Math.max(rostered - booked, 0)),
      sub: rostered
        ? `${Math.round((booked / rostered) * 100)}% of rostered time booked`
        : "nobody rostered",
    },
    ...queueKpis(board, conditional, oldest),
    {
      label: "Exceptions",
      value: String(exceptionCount(exceptions)),
      sub: exceptionSummary(exceptions),
      tone: "over",
    },
    {
      label: "Reminders failed",
      value: String(board.counts.remindersFailed),
      sub: "check phone numbers",
      tone: "over",
    },
  ];
}

function queueKpis(board: ScheduleBoardDto, conditional: number, oldest: number): Kpi[] {
  return [
    {
      label: "To book",
      value: String(board.unscheduled.length),
      sub: `${conditional} booking conditional`,
      tone: "watch",
    },
    {
      label: "Awaiting clinician",
      value: String(board.pending.length),
      sub: board.pending.length ? `oldest ${plural(oldest, "day")}` : "none waiting",
      tone: "watch",
    },
  ];
}

export function weekKpis(
  board: ScheduleBoardDto,
  team: TeamMember[],
  events: ScheduleEventDto[],
  period: Period,
  now: number,
  exceptions: ExceptionItem[],
): Kpi[] {
  const inWeek = events.filter((e) => within(e, period) && listed(e));
  const days = [0, 1, 2, 3, 4].map((i) => period.from + i * DAY);
  const { rostered, booked } = capacity(team, inWeek, days);
  const k = kindCounts(inWeek);
  const conditional = board.unscheduled.filter((u) => u.readiness !== "Ready").length;
  const oldest = board.pending.reduce(
    (m, p) => Math.max(m, Math.floor((now - new Date(p.since).getTime()) / DAY)),
    0,
  );
  const current = period.from <= now && now < period.from + 7 * DAY;
  return [
    {
      label: current ? "Visits this week" : "Visits that week",
      value: String(inWeek.length),
      sub: `${plural(k.assessment, "assessment")} · ${plural(k.session, "session")} · ${plural(k.review, "review")}`,
    },
    {
      label: "Free time",
      value: hoursText(Math.max(rostered - booked, 0)),
      sub: rostered
        ? `${Math.round((booked / rostered) * 100)}% of rostered time booked`
        : "nobody rostered",
    },
    ...queueKpis(board, conditional, oldest),
    {
      label: "Exceptions",
      value: String(exceptions.length),
      sub: exceptionSummary(exceptions),
      tone: "over",
    },
    {
      label: "Reminders failed",
      value: String(
        inWeek.reduce((n, e) => n + e.reminders.filter((r) => r.status === "Failed").length, 0),
      ),
      sub: "check phone numbers",
      tone: "over",
    },
  ];
}

export function monthKpis(
  board: ScheduleBoardDto,
  team: TeamMember[],
  events: ScheduleEventDto[],
  period: Period,
  now: number,
  exceptions: ExceptionItem[],
): Kpi[] {
  const inMonth = events.filter((e) => within(e, period) && listed(e));
  const k = kindCounts(inMonth);
  let busiest = { day: period.from, visits: 0, pct: 0 };
  for (let d = period.from; d < period.to; d += DAY) {
    const visits = inMonth.filter((e) => keyOf(new Date(e.start).getTime()) === keyOf(d));
    if (visits.length > busiest.visits) {
      const { rostered, booked } = capacity(team, visits, [d]);
      busiest = { day: d, visits: visits.length, pct: rostered ? (booked / rostered) * 100 : 0 };
    }
  }
  const current = monthOf(period.from) === monthOf(now);
  const conditional = board.unscheduled.filter((u) => u.readiness !== "Ready").length;
  const oldest = board.pending.reduce(
    (m, p) => Math.max(m, Math.floor((now - new Date(p.since).getTime()) / DAY)),
    0,
  );
  const failed = inMonth.reduce(
    (n, e) => n + e.reminders.filter((r) => r.status === "Failed").length,
    0,
  );
  return [
    {
      label: current ? "Visits this month" : `Visits in ${fmt(period.from, { month: "long" })}`,
      value: String(inMonth.length),
      sub: `${plural(k.assessment, "assessment")} · ${plural(k.session, "session")} · ${plural(k.review, "review")}`,
    },
    {
      label: "Busiest day",
      value: busiest.visits ? fmt(busiest.day, { weekday: "short", day: "numeric" }) : "None",
      sub: busiest.visits
        ? `${busiest.visits} visits · ${Math.round(busiest.pct)}% booked`
        : "no visits this month",
    },
    ...queueKpis(board, conditional, oldest),
    {
      label: "Exceptions",
      value: String(exceptions.length),
      sub: exceptionSummary(exceptions),
      tone: "over",
    },
    { label: "Reminders failed", value: String(failed), sub: "check phone numbers", tone: "over" },
  ];
}

/* ------------------------------------------------------------ day timeline */

type Row = {
  t: TeamMember;
  visits: ScheduleEventDto[];
  clashes: Set<string>;
  roster: { start: number; end: number } | null;
  leave: TeamMember["timeOff"][number] | null;
  booked: number;
  load: number;
};

function clashesIn(visits: ScheduleEventDto[]) {
  return new Set(
    visits.flatMap((a, i) =>
      visits.slice(i + 1).flatMap((b) => (b.start < a.end && a.start < b.end ? [a.id, b.id] : [])),
    ),
  );
}

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A part-time roster in as few words as fit: "Off Tue" or "Mon, Tue only". Null for full time. */
function partTimeDays(t: TeamMember): { short: string; full: string } | null {
  const days = new Set(t.weekly.map((w) => w.weekday));
  const on = [1, 2, 3, 4, 5].filter((d) => days.has(d));
  const off = [1, 2, 3, 4, 5].filter((d) => !days.has(d));
  if (days.size === 0 || off.length === 0) return null;
  const names = (ds: number[]) => ds.map((d) => WEEKDAY_SHORT[d - 1]).join(", ");
  return {
    short: off.length <= 2 ? `Off ${names(off)}` : `${names(on)} only`,
    full: `Works ${names(on)} · day off ${names(off)}`,
  };
}

function ClinicianCell({ t, load, leave }: { t: TeamMember; load: number; leave: boolean }) {
  const works = partTimeDays(t);
  return (
    <div className="flex items-center gap-3 border-r border-border px-3 py-2">
      <PersonBadge name={t.name} kind="staff" />
      <div className="min-w-0 flex-1">
        <p className="text-small leading-tight font-semibold text-ink-900">{t.name}</p>
        <p className="truncate text-caption text-ink-500">
          {disciplineShort(t.discipline)}
          {works && <span title={works.full}> · {works.short}</span>}
        </p>
        {leave ? (
          <p className="text-caption font-semibold text-watch">On leave</p>
        ) : (
          <span className="mt-1 block h-1 w-full max-w-24 overflow-hidden rounded-full bg-sunken">
            <span
              className={cn(
                "block h-full rounded-full",
                load >= 70 ? "bg-over-dot" : "bg-healthy-dot",
              )}
              style={{ width: `${Math.max(load, 4)}%` }}
            />
          </span>
        )}
      </div>
      <span className="flex-none text-small text-ink-700 tabular-nums">
        {leave ? "" : `${load}%`}
      </span>
    </div>
  );
}

function Pager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (p: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav
      aria-label="Clinician pages"
      className="flex items-center gap-1.5 text-caption text-ink-500"
    >
      <button
        type="button"
        aria-label="Previous clinicians"
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
        className="cursor-pointer px-0.5 hover:text-ink-900 disabled:cursor-default disabled:opacity-40"
      >
        ‹
      </button>
      {Array.from({ length: pages }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Clinicians page ${i + 1}`}
          aria-current={i === page ? "page" : undefined}
          onClick={() => onPage(i)}
          className={cn(
            "cursor-pointer tabular-nums hover:text-ink-900",
            i === page && "font-semibold text-ink-900",
          )}
        >
          {i + 1}
        </button>
      ))}
      <button
        type="button"
        aria-label="Next clinicians"
        disabled={page >= pages - 1}
        onClick={() => onPage(page + 1)}
        className="cursor-pointer px-0.5 hover:text-ink-900 disabled:cursor-default disabled:opacity-40"
      >
        ›
      </button>
    </nav>
  );
}

const pct = (min: number) => ((Math.min(Math.max(min, OPEN), CLOSE) - OPEN) / (CLOSE - OPEN)) * 100;
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);
const hourLabel = (h: number) => (h === 12 ? "12 pm" : h > 12 ? `${h - 12} pm` : `${h} am`);

export function DayTimeline({
  day,
  events,
  team,
  showAll,
  onOpen,
  onMove,
  onBook,
}: {
  day: number;
  events: ScheduleEventDto[];
  team: TeamMember[];
  /** A clinician was picked: list them even when they aren't on duty. */
  showAll: boolean;
  onOpen: (e: ScheduleEventDto) => void;
  onMove: (e: ScheduleEventDto, start: string) => void;
  onBook: (t: TeamMember, after: string) => void;
}) {
  const now = useNow() ?? 0;
  const [page, setPage] = useState(0);
  const [over, setOver] = useState<string | null>(null);
  const key = keyOf(day);
  const rows: Row[] = team.map((t) => {
    const visits = events
      .filter(
        (e) => e.therapistId === t.id && keyOf(new Date(e.start).getTime()) === key && listed(e),
      )
      .sort((a, b) => a.start.localeCompare(b.start));
    const leave = t.timeOff.find((o) => o.from <= key && key <= o.to) ?? null;
    const roster = leave ? null : (t.weekly.find((w) => w.weekday === weekdayOf(day)) ?? null);
    const booked = visits.reduce((m, e) => m + lengthOf(e), 0);
    const load = roster
      ? Math.min(100, Math.round((booked / (roster.end - roster.start)) * 100))
      : 0;
    return { t, visits, clashes: clashesIn(visits), roster, leave, booked, load };
  });
  const onDuty = rows.filter((r) => r.roster || r.visits.length);
  const shownRows = (showAll ? rows : onDuty).sort(
    (a, b) => b.load - a.load || b.booked - a.booked || a.t.name.localeCompare(b.t.name),
  );
  const pages = Math.ceil(shownRows.length / PAGE_SIZE);
  const at = Math.min(page, Math.max(0, pages - 1));
  const shown = shownRows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  const nowMin = minutesOf(new Date(now).toISOString());
  const showNow = key === keyOf(now) && nowMin > OPEN && nowMin < CLOSE;

  const drop = (ev: React.DragEvent<HTMLElement>, therapistId: string) => {
    ev.preventDefault();
    setOver(null);
    const e = events.find((x) => x.id === ev.dataTransfer.getData("text/plain"));
    if (!e || e.therapistId !== therapistId) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    const raw = OPEN + ((ev.clientX - rect.left) / rect.width) * (CLOSE - OPEN);
    const minutes = Math.min(CLOSE - 15, Math.max(OPEN, Math.round(raw / 15) * 15));
    const start = new Date(day + minutes * 60_000).toISOString();
    if (start !== new Date(e.start).toISOString()) onMove(e, start);
  };

  return (
    <div className="flex flex-col">
      {shown.length === 0 ? (
        <p className="px-6 py-16 text-center text-small text-ink-500">
          Nobody is rostered this day. Pick another day or clear the filters.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <div className="relative min-w-[900px]">
            <div className="grid grid-cols-[230px_1fr] border-b border-border">
              <div />
              <div className="relative h-9">
                {HOURS.map((h) => (
                  <span
                    key={h}
                    className="absolute top-2.5 -translate-x-1/2 text-caption whitespace-nowrap text-ink-700 tabular-nums"
                    style={{ left: `${pct(h * 60)}%` }}
                  >
                    {hourLabel(h)}
                  </span>
                ))}
              </div>
            </div>
            <ul>
              {shown.map((r) => (
                <li key={r.t.id} className="grid grid-cols-[230px_1fr] border-b border-border">
                  <ClinicianCell t={r.t} load={r.load} leave={Boolean(r.leave)} />
                  <div
                    onDragOver={(ev) => {
                      ev.preventDefault();
                      setOver(r.t.id);
                    }}
                    onDragLeave={() => setOver(null)}
                    onDrop={(ev) => drop(ev, r.t.id)}
                    onClick={(ev) => {
                      if (!r.roster || (ev.target as HTMLElement).closest("button")) return;
                      const rect = ev.currentTarget.getBoundingClientRect();
                      const raw = OPEN + ((ev.clientX - rect.left) / rect.width) * (CLOSE - OPEN);
                      const minutes = Math.max(OPEN, Math.floor(raw / 15) * 15);
                      if (minutes < r.roster.start || minutes >= r.roster.end) return;
                      onBook(r.t, new Date(day + minutes * 60_000).toISOString());
                    }}
                    title={r.roster ? `Click free time to book with ${r.t.name}` : undefined}
                    className={cn(
                      "relative h-[68px]",
                      r.roster && "cursor-copy",
                      over === r.t.id && "bg-accent-tint",
                    )}
                  >
                    {HOURS.map((h) => (
                      <span
                        key={h}
                        aria-hidden="true"
                        className="absolute inset-y-0 w-px bg-border"
                        style={{ left: `${pct(h * 60)}%` }}
                      />
                    ))}
                    {r.leave && (
                      <span className="absolute inset-2 flex items-center justify-center rounded-control border border-dashed border-watch-dot/60 bg-watch-bg text-caption font-semibold text-watch">
                        On leave{r.leave.reason ? `: ${r.leave.reason}` : ""}
                      </span>
                    )}
                    {r.visits.map((e) => {
                      const s0 = minutesOf(e.start);
                      const s1 = minutesOf(e.end);
                      const k = KIND[kindOf(e)];
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => onOpen(e)}
                          {...(movable(e, now)
                            ? {
                                draggable: true,
                                onDragStart: (ev: React.DragEvent<HTMLElement>) => {
                                  ev.dataTransfer.setData("text/plain", e.id);
                                  ev.dataTransfer.effectAllowed = "move";
                                },
                              }
                            : {})}
                          title={`${time(e.start)}–${time(e.end)} · ${e.patient} · ${e.support} · ${e.status}`}
                          className={cn(
                            "absolute top-[7px] bottom-[7px] z-[5] flex min-w-22 cursor-pointer flex-col justify-center overflow-hidden rounded-control border-l-[3px] px-2 text-left transition-shadow duration-(--duration-fast) hover:z-20 hover:shadow-lift",
                            k.block,
                            done(e) && "opacity-50",
                            r.clashes.has(e.id) &&
                              "outline-2 -outline-offset-1 outline-over-dot outline-solid",
                          )}
                          style={{
                            left: `${pct(s0)}%`,
                            width: `${Math.max(pct(s1) - pct(s0), 2)}%`,
                          }}
                        >
                          <span className="truncate text-small leading-tight font-semibold text-ink-900">
                            {shortName(e.patient)}
                          </span>
                          <span
                            className={cn(
                              "flex items-center gap-1 overflow-hidden text-caption font-semibold whitespace-nowrap",
                              k.text,
                            )}
                          >
                            <span>{shortPurpose(e)}</span>
                            <span aria-hidden="true">·</span>
                            <SettingIcon s={settingOf(e)} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
            {showNow && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 left-[230px] z-10"
              >
                <span
                  className="absolute top-0 bottom-0 w-0.5 -translate-x-1/2 bg-over-dot"
                  style={{ left: `${pct(nowMin)}%` }}
                />
                <span
                  className="absolute top-2 -translate-x-1/2 rounded-tag bg-over-dot px-1 text-label font-bold text-on-accent tabular-nums"
                  style={{ left: `${pct(nowMin)}%` }}
                >
                  {clock(now)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-caption text-ink-500">
          {shown.length} of {plural(onDuty.length, "clinician")} on duty · busiest first
        </span>
        <Pager page={at} pages={pages} onPage={setPage} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ team week */

export function TeamWeek({
  days,
  events,
  team,
  onOpen,
  onPick,
}: {
  days: number[];
  events: ScheduleEventDto[];
  team: TeamMember[];
  onOpen: (e: ScheduleEventDto) => void;
  onPick: (t: TeamMember) => void;
}) {
  const now = useNow() ?? 0;
  const [page, setPage] = useState(0);
  const rows = team
    .map((t) => {
      const perDay = days.map((d) => {
        const key = keyOf(d);
        const visits = events
          .filter(
            (e) =>
              e.therapistId === t.id && keyOf(new Date(e.start).getTime()) === key && listed(e),
          )
          .sort((a, b) => a.start.localeCompare(b.start));
        const leave = t.timeOff.find((o) => o.from <= key && key <= o.to) ?? null;
        const roster = t.weekly.find((w) => w.weekday === weekdayOf(d)) ?? null;
        return { d, key, visits, leave, roster, clashes: clashesIn(visits) };
      });
      const { rostered, booked } = capacity(
        [t],
        perDay.flatMap((c) => c.visits),
        days,
      );
      return {
        t,
        perDay,
        booked,
        load: rostered ? Math.min(100, Math.round((booked / rostered) * 100)) : 0,
        working: rostered > 0 || booked > 0,
      };
    })
    .filter((r) => r.working)
    .sort((a, b) => b.load - a.load || a.t.name.localeCompare(b.t.name));
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const at = Math.min(page, Math.max(0, pages - 1));
  const shown = rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  const todayKey = keyOf(now);
  const cols = "grid-cols-[230px_repeat(5,minmax(140px,1fr))]";
  return (
    <div className="flex flex-col">
      <div className="overflow-x-auto">
        <div className="min-w-[960px]">
          <div className={cn("grid border-b border-border", cols)}>
            <div className="px-4 py-2.5 text-caption text-ink-500">
              Pick a clinician to see their week hour by hour
            </div>
            {days.map((d) => (
              <div
                key={d}
                className={cn(
                  "border-l border-border px-3 py-2",
                  keyOf(d) === todayKey && "bg-healthy-bg",
                )}
              >
                <p className="text-small font-semibold text-ink-900">{shortDay(d)}</p>
              </div>
            ))}
          </div>
          <ul>
            {shown.map((r) => (
              <li key={r.t.id} className={cn("grid border-b border-border", cols)}>
                <button
                  type="button"
                  onClick={() => onPick(r.t)}
                  className="cursor-pointer text-left hover:bg-sunken"
                  title={`Open ${r.t.name}'s week`}
                >
                  <ClinicianCell t={r.t} load={r.load} leave={false} />
                </button>
                {r.perDay.map((c) => (
                  <div
                    key={c.key}
                    className={cn(
                      "flex min-h-[68px] flex-col gap-1 border-l border-border p-1.5",
                      c.leave ? "bg-watch-bg" : !c.roster && "bg-sunken",
                      !c.leave && !c.roster && !c.visits.length && "items-center justify-center",
                    )}
                  >
                    {c.leave ? (
                      <span className="px-1 text-caption font-semibold text-watch">On leave</span>
                    ) : (
                      !c.roster && (
                        <span className="inline-flex items-center gap-1 self-center rounded-tag border border-over bg-over-bg px-2 py-0.5 text-caption font-semibold text-over">
                          <CalendarOff aria-hidden className="size-3.5" />
                          Day off
                        </span>
                      )
                    )}
                    {c.visits.map((e) => {
                      const k = KIND[kindOf(e)];
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => onOpen(e)}
                          title={`${time(e.start)}–${time(e.end)} · ${e.patient} · ${e.support}`}
                          className={cn(
                            "flex w-full cursor-pointer items-center gap-1.5 overflow-hidden rounded-control border-l-[3px] px-2 py-1 text-left hover:shadow-lift",
                            k.block,
                            done(e) && "opacity-50",
                            (c.clashes.has(e.id) || outOfHours(e) || (!c.leave && !c.roster)) &&
                              "outline-2 -outline-offset-1 outline-over-dot outline-solid",
                          )}
                        >
                          <span className="flex-none text-label font-semibold text-ink-700 tabular-nums">
                            {time(e.start)}
                          </span>
                          <span className="truncate text-caption font-semibold text-ink-900">
                            {shortName(e.patient)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-caption text-ink-500">
          {shown.length} of {plural(rows.length, "clinician")} on duty · busiest first
        </span>
        <Pager page={at} pages={pages} onPage={setPage} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ one clinician's week */

const WEEK_START = 8 * 60 + 15;
const WEEK_END = 17 * 60 + 45;
const HOUR_PX = 66;
const ypx = (min: number) =>
  ((Math.min(Math.max(min, WEEK_START), WEEK_END) - WEEK_START) / 60) * HOUR_PX;

export type DayPlan = {
  d: number;
  key: string;
  visits: ScheduleEventDto[];
  leave: TeamMember["timeOff"][number] | null;
  roster: { start: number; end: number } | null;
  free: { start: number; end: number }[];
  freeMinutes: number;
};

/** Each working day: visits, leave, and the free gaps of an hour or more still ahead. */
export function planWeek(t: TeamMember, days: number[], events: ScheduleEventDto[], now: number) {
  return days.map((d): DayPlan => {
    const key = keyOf(d);
    const visits = events
      .filter(
        (e) => e.therapistId === t.id && keyOf(new Date(e.start).getTime()) === key && listed(e),
      )
      .sort((a, b) => a.start.localeCompare(b.start));
    const leave = t.timeOff.find((o) => o.from <= key && key <= o.to) ?? null;
    const roster = leave ? null : (t.weekly.find((w) => w.weekday === weekdayOf(d)) ?? null);
    const free: { start: number; end: number }[] = [];
    let freeMinutes = 0;
    if (roster) {
      const busy = visits
        .map((e) => ({
          start: minutesOf(e.start) - (settingOf(e) === "Home" ? (e.travelMinutes ?? 0) : 0),
          end: minutesOf(e.end),
        }))
        .sort((a, b) => a.start - b.start);
      const earliest =
        key === keyOf(now) ? Math.ceil(minutesOf(new Date(now).toISOString()) / 15) * 15 : 0;
      let cursor = roster.start;
      for (const b of [...busy, { start: roster.end, end: roster.end }]) {
        const gapStart = Math.max(cursor, earliest);
        const gapEnd = Math.min(b.start, roster.end);
        if (gapEnd - gapStart > 0) freeMinutes += gapEnd - gapStart;
        if (gapEnd - gapStart >= 60 && d + gapEnd * 60_000 > now)
          free.push({ start: gapStart, end: gapEnd });
        cursor = Math.max(cursor, b.end);
      }
    }
    return { d, key, visits, leave, roster, free, freeMinutes };
  });
}

export function ClinicianWeek({
  t,
  plan,
  onOpen,
  onBook,
}: {
  t: TeamMember;
  plan: DayPlan[];
  onOpen: (e: ScheduleEventDto) => void;
  onBook: (t: TeamMember, after: string) => void;
}) {
  const now = useNow() ?? 0;
  const todayKey = keyOf(now);
  const height = ypx(WEEK_END);
  const lines = [9, 10, 11, 12, 13, 14, 15, 16, 17];
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[880px] grid-cols-[64px_repeat(5,minmax(150px,1fr))]">
        <div className="border-b border-border" />
        {plan.map((c) => (
          <div
            key={c.key}
            className={cn(
              "border-b border-l border-border px-2.5 py-2",
              c.key === todayKey && "bg-healthy-bg",
            )}
          >
            <p className="text-small font-semibold text-ink-900">{shortDay(c.d)}</p>
            <p className="text-caption text-ink-500">
              {c.leave
                ? "On leave"
                : c.roster
                  ? `${plural(c.visits.length, "visit")} · ${hoursText(c.freeMinutes)} free`
                  : c.visits.length
                    ? `${plural(c.visits.length, "visit")} · on a day off`
                    : null}
            </p>
            {!c.leave && !c.roster && !c.visits.length && (
              <span className="mt-0.5 inline-flex items-center gap-1 rounded-tag border border-over bg-over-bg px-2 py-0.5 text-caption font-semibold text-over">
                <CalendarOff aria-hidden className="size-3.5" />
                Day off
              </span>
            )}
          </div>
        ))}
        <div className="relative" style={{ height }}>
          {lines.map((h) => (
            <span
              key={h}
              className="absolute right-2 -translate-y-1/2 text-caption whitespace-nowrap text-ink-700"
              style={{ top: ypx(h * 60) }}
            >
              {hourLabel(h)}
            </span>
          ))}
        </div>
        {plan.map((c) => (
          <div key={c.key} className="relative border-l border-border" style={{ height }}>
            {lines.map((h) => (
              <span
                key={h}
                aria-hidden="true"
                className="absolute inset-x-0 h-px bg-border"
                style={{ top: ypx(h * 60) }}
              />
            ))}
            {c.leave && (
              <div className="absolute inset-x-1.5 top-0 bottom-1.5 flex items-center justify-center rounded-control bg-sunken text-small font-semibold text-ink-700">
                {c.leave.reason
                  ? `${c.leave.reason[0]?.toUpperCase()}${c.leave.reason.slice(1)}`
                  : "On leave"}
              </div>
            )}
            {c.free.map((f) => (
              <button
                key={f.start}
                type="button"
                onClick={() => onBook(t, new Date(c.d + f.start * 60_000).toISOString())}
                className="absolute inset-x-1.5 flex cursor-pointer items-center justify-center rounded-control border border-dashed border-healthy-dot/50 bg-healthy-bg/50 text-small font-semibold text-healthy transition-colors hover:bg-healthy-bg"
                style={{ top: ypx(f.start) + 2, height: ypx(f.end) - ypx(f.start) - 4 }}
              >
                + Book · {clock(c.d + f.start * 60_000)}–{clock(c.d + f.end * 60_000)}
              </button>
            ))}
            {c.visits.map((e) => {
              const s0 = minutesOf(e.start);
              const s1 = minutesOf(e.end);
              const travel = settingOf(e) === "Home" ? (e.travelMinutes ?? 0) : 0;
              const k = KIND[kindOf(e)];
              const flagged =
                outOfHours(e) || e.flags.some((f) => f.kind === "conflict" || f.kind === "leave");
              return (
                <div key={e.id}>
                  {travel > 0 && (
                    <div
                      className="travel-hatch absolute inset-x-1.5 flex items-center overflow-hidden rounded-control px-1.5 text-label text-ink-500"
                      style={{
                        top: ypx(s0 - travel),
                        height: Math.max(ypx(s0) - ypx(s0 - travel) - 2, 14),
                      }}
                    >
                      Travel {travel} min
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpen(e)}
                    title={`${time(e.start)}–${time(e.end)} · ${e.patient} · ${e.support} · ${e.status}`}
                    className={cn(
                      "absolute inset-x-1.5 z-[5] flex cursor-pointer flex-col items-start overflow-hidden rounded-control border-l-[3px] px-2.5 py-1.5 text-left transition-shadow hover:shadow-lift",
                      k.block,
                      done(e) && "opacity-60",
                      flagged && "outline-2 -outline-offset-1 outline-over-dot outline-solid",
                    )}
                    style={{ top: ypx(s0), height: Math.max(ypx(s1) - ypx(s0), 28) }}
                  >
                    <span className="truncate text-small leading-tight font-semibold text-ink-900">
                      {e.patient}
                    </span>
                    <span className="flex items-center gap-1 truncate text-caption text-ink-500">
                      {longPurpose(e)} · <SettingIcon s={settingOf(e)} />
                      {settingOf(e) !== "Telehealth" && e.suburb && <span>{e.suburb}</span>}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** "Showing one clinician: [Emma Clarke · OT ×] Caseload 16% · usual area …" */
export function OneClinicianBar({
  t,
  load,
  onClear,
}: {
  t: TeamMember;
  load: number;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-4 py-2.5 text-small text-ink-500">
      <span>Showing one clinician:</span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-ink-900 py-0.5 pr-1.5 pl-2.5 text-small font-semibold text-surface">
        {t.name} · {disciplineShort(t.discipline)}
        <button
          type="button"
          aria-label="Show every clinician"
          onClick={onClear}
          className="flex size-4 cursor-pointer items-center justify-center rounded-full hover:bg-surface/20"
        >
          <X className="size-3" strokeWidth={3} aria-hidden="true" />
        </button>
      </span>
      <span>
        Caseload {load}% · usual area {t.region} · travel shown between home visits
      </span>
    </div>
  );
}

export function clinicianWeekKpis(
  t: TeamMember,
  plan: DayPlan[],
  due: DueItem[],
  now: number,
): Kpi[] {
  const visits = plan.flatMap((c) => c.visits);
  const k = kindCounts(visits);
  const working = plan.filter((c) => c.roster).length;
  const free = plan.reduce((m, c) => m + c.freeMinutes, 0);
  const travel = visits.reduce(
    (m, e) => m + (settingOf(e) === "Home" ? (e.travelMinutes ?? 0) : 0),
    0,
  );
  const unsigned = visits.filter((e) => e.note === "none" || e.note === "draft");
  const leave = plan.find((c) => c.leave);
  const upcoming = t.timeOff
    .filter((o) => o.to >= keyOf(now))
    .sort((a, b) => a.from.localeCompare(b.from))[0];
  const leaveDay = leave
    ? leave.d
    : upcoming
      ? Date.parse(`${upcoming.from}T12:00:00+10:00`)
      : null;
  return [
    {
      label: `${firstName(t.name)} this week`,
      value: plural(visits.length, "visit"),
      sub: `${plural(k.assessment, "assessment")} · ${plural(k.session, "session")} · ${plural(k.review, "review")}`,
    },
    {
      label: "Free time",
      value: hoursText(free),
      sub: `across ${plural(working, "working day")}`,
    },
    {
      label: "Travel",
      value: hoursText(travel),
      sub: "between home visits",
    },
    {
      label: "Patients due",
      value: String(due.length),
      sub: "not booked yet",
      tone: due.length ? "watch" : undefined,
    },
    {
      label: "Notes unsigned",
      value: String(unsigned.length),
      sub: unsigned.length
        ? unsigned
            .slice(0, 2)
            .map((e) => `${shortName(e.patient)} (${fmt(e.start, { weekday: "short" })})`)
            .join(", ")
        : "all signed",
      tone: unsigned.length ? "watch" : undefined,
    },
    {
      label: "Leave",
      value: leaveDay ? shortDay(leaveDay) : "None",
      sub: leave?.leave?.reason || upcoming?.reason || "no leave booked",
    },
  ];
}

/* ------------------------------------------------------------ patients due */

export type DueItem = {
  clientId: string;
  patient: string;
  sub: string;
  tag: string | null;
};

/** The clinician's patients seen recently with nothing booked from now on. */
export function patientsDue(t: TeamMember, events: ScheduleEventDto[], now: number): DueItem[] {
  const mine = events.filter((e) => e.therapistId === t.id && listed(e));
  const byPatient = new Map<string, ScheduleEventDto[]>();
  for (const e of mine) byPatient.set(e.clientId, [...(byPatient.get(e.clientId) ?? []), e]);
  const out: DueItem[] = [];
  for (const [clientId, list] of byPatient) {
    const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start));
    if (sorted.some((e) => new Date(e.start).getTime() >= now)) continue;
    const last = sorted.at(-1);
    if (!last) continue;
    const ago = Math.floor((now - new Date(last.start).getTime()) / DAY);
    const next =
      last.series && last.series.index < last.series.total
        ? `Session ${last.series.index + 1} of ${last.series.total} due`
        : kindOf(last) === "review"
          ? `Review last ${shortDay(last.start)}`
          : `Last seen ${shortDay(last.start)}`;
    out.push({
      clientId,
      patient: last.patient,
      sub: `${disciplineShort(last.discipline)} · ${next}${last.suburb ? ` · ${last.suburb}` : ""}`,
      tag: kindOf(last) === "review" ? "Review due" : ago >= 7 ? "Due this week" : null,
    });
  }
  return out.sort((a, b) => a.patient.localeCompare(b.patient));
}

/* ------------------------------------------------------------ month */

export function MonthBoard({
  anchor,
  events,
  team,
  onDay,
}: {
  anchor: number;
  events: ScheduleEventDto[];
  team: TeamMember[];
  onDay: (d: number) => void;
}) {
  const month = monthOf(anchor);
  const first = dayStart(Date.parse(`${month}-01T12:00:00+10:00`));
  const gridStart = first - (weekdayOf(first) - 1) * DAY;
  const lastDay = periodOf("month", anchor).to - DAY;
  const gridEnd = lastDay + (7 - weekdayOf(lastDay)) * DAY;
  const days: number[] = [];
  for (let d = gridStart; d <= gridEnd; d += DAY) days.push(d);
  // Weekends have no roster: their share is against an average weekday.
  const weekdays = days.filter((d) => weekdayOf(d) <= 5);
  const average =
    weekdays.reduce((m, d) => m + capacity(team, [], [d]).rostered, 0) /
    Math.max(weekdays.length, 1);
  return (
    <div>
      <div className="grid grid-cols-7 border-b border-border">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="px-3 py-2.5 label-caps text-ink-700">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const key = keyOf(d);
          const all = events.filter((e) => keyOf(new Date(e.start).getTime()) === key);
          const visits = all.filter(listed);
          const cancelled = all.filter((e) => e.status === "Cancelled").length;
          const k = kindCounts(visits);
          const weekend = weekdayOf(d) > 5;
          const other = monthOf(d) !== month;
          const { rostered, booked } = capacity(team, visits, [d]);
          const cap = weekend ? average : rostered;
          const share = cap ? Math.min(100, Math.round((booked / cap) * 100)) : 0;
          const late = visits.filter(outOfHours);
          const leaveClash = visits.filter((e) => e.flags.some((f) => f.kind === "leave")).length;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onDay(d)}
              aria-label={`${fmt(d, { weekday: "long", day: "numeric", month: "long" })}: ${plural(visits.length, "visit")}`}
              className={cn(
                "flex min-h-36 cursor-pointer flex-col gap-1.5 border-r border-b border-border p-3 text-left transition-colors hover:bg-accent-tint [&:nth-child(7n)]:border-r-0",
                weekend && "bg-sunken",
              )}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span
                  className={cn(
                    "text-section font-semibold tabular-nums",
                    other ? "text-ink-400" : "text-ink-900",
                  )}
                >
                  {fmt(d, { day: "numeric" })}
                </span>
                {visits.length ? (
                  <span className="text-small font-semibold text-ink-900">
                    {plural(visits.length, "visit")}
                  </span>
                ) : (
                  <span className="text-caption text-ink-400">No visits</span>
                )}
              </span>
              {visits.length > 0 && (
                <>
                  <span className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full">
                    {(["assessment", "session", "review"] as const).map(
                      (kind) =>
                        k[kind] > 0 && (
                          <span
                            key={kind}
                            className={cn(
                              "h-full first:rounded-l-full last:rounded-r-full",
                              KIND[kind].dot,
                            )}
                            style={{ flexGrow: k[kind] }}
                          />
                        ),
                    )}
                  </span>
                  <span className="text-caption leading-snug text-ink-500">
                    {k.assessment} assess · {plural(k.session, "session")} ·{" "}
                    {plural(k.review, "review")}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-sunken">
                      <span
                        className={cn(
                          "block h-full rounded-full",
                          share >= 85 ? "bg-over-dot" : "bg-healthy-dot",
                        )}
                        style={{ width: `${Math.max(share, 3)}%` }}
                      />
                    </span>
                    <span className="text-caption whitespace-nowrap text-ink-500">
                      {share}% booked
                    </span>
                  </span>
                </>
              )}
              <span className="mt-auto flex flex-col items-start gap-1">
                {cancelled > 0 && <Chip tone="neutral">{cancelled} cancelled</Chip>}
                {late.length > 0 && (
                  <Chip tone="watch">
                    <span aria-hidden="true">🌙</span>
                    {late.length} at {time(late[0]!.start)}
                  </Chip>
                )}
                {leaveClash > 0 && (
                  <Chip tone="over">
                    <AlertTriangle className="size-3" strokeWidth={2.5} aria-hidden="true" />
                    {plural(leaveClash, "leave clash", "leave clashes")}
                  </Chip>
                )}
                {weekend && visits.length > 0 && (
                  <Chip tone="watch">Weekend · {plural(visits.length, "visit")}</Chip>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ side panel */

type Unscheduled = ScheduleBoardDto["unscheduled"][number];

function Row({
  title,
  sub,
  tags,
  action,
  onAction,
}: {
  title: ReactNode;
  sub: ReactNode;
  tags?: ReactNode;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <li className="flex items-start gap-3 border-b border-border px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-small font-semibold text-ink-900">{title}</p>
        <p className="text-small text-ink-500">{sub}</p>
        {tags && <p className="mt-1.5 flex flex-wrap gap-1.5">{tags}</p>}
      </div>
      {action && (
        <Button size="sm" variant="primary" onClick={onAction}>
          {action}
        </Button>
      )}
    </li>
  );
}

function SectionLabel({ children, over }: { children: ReactNode; over?: boolean }) {
  return (
    <li className={cn("px-4 pt-4 pb-1 label-caps", over ? "text-over" : "text-ink-700")}>
      {children}
    </li>
  );
}

/** "Agreement not started", "Payer route missing": the first gate holding a booking back. */
function blockerTags(u: Unscheduled) {
  const tags: { tone: ChipTone; label: string }[] = [];
  if (u.funding !== "Verified")
    tags.push({
      tone: "over",
      label: u.funding === "Exception" ? "Funding exception" : "Funding not reviewed",
    });
  if (u.risk) tags.push({ tone: "over", label: "Risk review" });
  for (const b of u.blockers ?? []) {
    const m = /^([^:]+):\s*([^(]+)/.exec(b);
    if (!m) continue;
    tags.push({ tone: "watch", label: `${m[1]!.trim()} ${m[2]!.trim().toLowerCase()}` });
    break;
  }
  if (!tags.length && u.readiness === "Ready") tags.push({ tone: "healthy", label: "Ready" });
  return tags.slice(0, 2);
}

function ToBookList({ items, onBook }: { items: Unscheduled[]; onBook: (u: Unscheduled) => void }) {
  const groups: [string, Unscheduled[]][] = [
    ["Booking conditional", items.filter((u) => u.readiness === "Conditional")],
    ["Booking blocked", items.filter((u) => u.readiness === "Blocked")],
    ["Ready to book", items.filter((u) => !u.readiness || u.readiness === "Ready")],
  ];
  return (
    <>
      {groups.map(
        ([label, list]) =>
          list.length > 0 && (
            <ul key={label}>
              <SectionLabel>{label}</SectionLabel>
              {list.map((u) => (
                <Row
                  key={u.needId}
                  title={u.patient}
                  sub={`${u.support} · ${disciplineShort(u.discipline)} · ${u.location}`}
                  tags={blockerTags(u).map((t) => (
                    <Chip key={t.label} tone={t.tone}>
                      {t.label}
                    </Chip>
                  ))}
                  action="Book"
                  onAction={() => onBook(u)}
                />
              ))}
            </ul>
          ),
      )}
    </>
  );
}

function ExceptionList({
  items,
  onFix,
}: {
  items: ExceptionItem[];
  onFix: (e: ScheduleEventDto) => void;
}) {
  const order: ExceptionItem["group"][] = [
    "leave",
    "dayoff",
    "hours",
    "clash",
    "blocked",
    "change",
  ];
  return (
    <>
      {order.map((g) => {
        const list = items.filter((i) => i.group === g);
        return (
          list.length > 0 && (
            <ul key={g}>
              <SectionLabel over>{GROUP_TITLE[g]}</SectionLabel>
              {list.map((i) => (
                <Row
                  key={i.id}
                  title={i.title}
                  sub={i.detail}
                  tags={<Chip tone="over">{i.tag}</Chip>}
                  action="Fix"
                  onAction={() => onFix(i.event)}
                />
              ))}
            </ul>
          )
        );
      })}
    </>
  );
}

function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: T; label: string; count: number }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="flex border-b border-border">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            "-mb-px flex flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-2 py-3 text-small transition-colors",
            value === t.id
              ? "border-accent font-semibold text-ink-900"
              : "border-transparent text-ink-700 hover:text-ink-900",
          )}
        >
          {t.label}
          {t.count > 0 && (
            <span className="rounded-full bg-over-bg px-1.5 text-label font-semibold text-over tabular-nums">
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

type PanelTab = "book" | "awaiting" | "exceptions";

export function QueuePanel({
  board,
  exceptions,
  monthStats,
  onBook,
  onFix,
  now,
}: {
  board: ScheduleBoardDto;
  exceptions: ExceptionItem[];
  /** Month view: the four small figures above the tabs; exceptions open first. */
  monthStats?: { value: number; label: string }[];
  onBook: (u: Unscheduled) => void;
  onFix: (e: ScheduleEventDto) => void;
  now: number;
}) {
  const [tab, setTab] = useState<PanelTab>(monthStats ? "exceptions" : "book");
  const book = { id: "book" as const, label: "To book", count: board.unscheduled.length };
  const awaiting = {
    id: "awaiting" as const,
    label: monthStats ? "Awaiting" : "Awaiting clinician",
    count: board.pending.length,
  };
  const exc = { id: "exceptions" as const, label: "Exceptions", count: exceptions.length };
  return (
    <aside
      aria-label="Booking queues"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface"
    >
      {monthStats && (
        <div className="grid grid-cols-4 gap-2 p-3">
          {monthStats.map((s) => (
            <div key={s.label} className="rounded-control bg-sunken px-2.5 py-2">
              <p className="text-section font-bold text-ink-900 tabular-nums">{s.value}</p>
              <p className="text-caption leading-snug text-ink-500">{s.label}</p>
            </div>
          ))}
        </div>
      )}
      <Tabs
        tabs={monthStats ? [exc, book, awaiting] : [book, awaiting, exc]}
        value={tab}
        onChange={setTab}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "book" &&
          (board.unscheduled.length ? (
            <>
              <ToBookList items={board.unscheduled} onBook={onBook} />
              {!monthStats && exceptions.length > 0 && (
                <ExceptionList items={exceptions} onFix={onFix} />
              )}
            </>
          ) : (
            <p className="px-4 py-8 text-center text-small text-ink-500">
              Every accepted service has a clinician or a request.
            </p>
          ))}
        {tab === "awaiting" &&
          (board.pending.length ? (
            <ul>
              {board.pending.map((p, i) => {
                const days = Math.floor((now - new Date(p.since).getTime()) / DAY);
                return (
                  <Row
                    key={i}
                    title={p.patient}
                    sub={`${p.support} · asked ${p.therapist} ${fmt(p.since, { weekday: "short", day: "numeric", month: "short" })}`}
                    tags={
                      <Chip tone={days >= 14 ? "over" : "watch"}>
                        Waiting {plural(days, "day")}
                      </Chip>
                    }
                  />
                );
              })}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-small text-ink-500">No requests waiting.</p>
          ))}
        {tab === "exceptions" &&
          (exceptions.length ? (
            <ExceptionList items={exceptions} onFix={onFix} />
          ) : (
            <p className="px-4 py-8 text-center text-small text-ink-500">
              No clashes, leave conflicts or visits out of hours.
            </p>
          ))}
      </div>
    </aside>
  );
}

export function DuePanel({
  t,
  due,
  onBook,
}: {
  t: TeamMember;
  due: DueItem[];
  onBook: () => void;
}) {
  return (
    <aside
      aria-label={`${firstName(t.name)}'s patients due`}
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface"
    >
      <h2 className="border-b-2 border-accent px-4 py-3 text-center text-small font-semibold text-ink-900">
        {firstName(t.name)}&apos;s patients due
      </h2>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ul>
          {due.length ? (
            due.map((d) => (
              <Row
                key={d.clientId}
                title={d.patient}
                sub={d.sub}
                tags={d.tag ? <Chip tone="watch">{d.tag}</Chip> : undefined}
                action="Book"
                onAction={onBook}
              />
            ))
          ) : (
            <li className="px-4 py-8 text-center text-small text-ink-500">
              Everyone seen recently has a visit booked.
            </li>
          )}
        </ul>
        <div className="px-4 py-4">
          <p className="label-caps text-ink-700">How to book</p>
          <p className="mt-1 text-small text-ink-700">
            Click a dashed <span className="font-semibold text-healthy">+ Book</span> slot, then
            pick a patient. Travel time is added automatically.
          </p>
        </div>
      </div>
    </aside>
  );
}

export function ClearFilters({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="ml-auto inline-flex h-9 cursor-pointer items-center gap-1 px-1 text-small font-semibold text-accent hover:underline"
    >
      <RotateCcw className="size-3.5" strokeWidth={2.5} aria-hidden="true" /> Clear filters
    </button>
  );
}
