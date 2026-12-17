"use client";

import { CalendarClock, Home, School, Users, Video } from "lucide-react";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import type { PatientSummaryDto } from "@/lib/live/patient-summary";
import { shortDate, timeOfDay } from "@/lib/live/time";
import type { AppointmentDto, ClientDetailDto } from "@/lib/live/types";
import { CloseOffSheet } from "../../close-off-sheet";
import { Chip } from "../../unified/bits";
import { visitHref, bne } from "../care-parts";
import { firstName, isMine, noteState, settingOf, shortTherapy } from "./shared";

type Card = "upcoming" | "closeoff" | "nonote" | "attended" | "dna" | "all";

const minutes = (v: AppointmentDto) =>
  Math.round((new Date(v.end).getTime() - new Date(v.start).getTime()) / 60_000);

const outsideHours = (v: AppointmentDto) => {
  const hour = Number(bne(v.start, { hour: "numeric", hourCycle: "h23" }));
  return hour < 8 || hour >= 17;
};

const statusChip = (v: AppointmentDto, upcoming: boolean) => {
  if (v.status === "completed") return <Chip tone="healthy">Attended</Chip>;
  if (v.status === "no-show") return <Chip tone="over">Did not attend</Chip>;
  if (v.status === "cancelled" || v.status === "late-cancelled")
    return <Chip>{v.status === "cancelled" ? "Cancelled" : "Late cancellation"}</Chip>;
  if (v.status !== "booked") return <Chip>{v.status}</Chip>;
  if (!upcoming) return <Chip tone="watch">To close off</Chip>;
  return v.confirmedByPatient ? (
    <Chip tone="healthy">Confirmed</Chip>
  ) : (
    <Chip tone="available">Booked</Chip>
  );
};

/** Six months, a year or everything, counted back from now. Visits ahead always show. */
const ranges = [
  { value: "183", label: "Date: last 6 months" },
  { value: "366", label: "Date: last 12 months" },
  { value: "0", label: "Date: all time" },
];

export function TherapistVisits({
  p,
  summary,
  me,
  visits,
  now,
  onChanged,
  onReviewRequest,
}: {
  p: ClientDetailDto;
  summary: PatientSummaryDto | undefined;
  me: string | undefined;
  visits: AppointmentDto[];
  now: number;
  onChanged: () => void;
  onReviewRequest: (appointmentId: string, start: string) => void;
}) {
  const mine = p.needs.find((n) => isMine(n.therapistName, me))?.discipline ?? "all";
  const [card, setCard] = useState<Card>("all");
  const [therapy, setTherapy] = useState<string | null>(null);
  const [setting, setSetting] = useState("all");
  const [type, setType] = useState("all");
  const [range, setRange] = useState("183");
  const [limit, setLimit] = useState(8);
  const [closing, setClosing] = useState<string | null>(null);
  const chosen = therapy ?? mine;

  const ahead = (v: AppointmentDto) => v.status === "booked" && new Date(v.end).getTime() >= now;
  const from = range === "0" ? 0 : now - Number(range) * 86_400_000;
  const base = visits.filter(
    (v) =>
      (chosen === "all" || v.discipline === chosen) &&
      (setting === "all" || settingOf(v, p) === setting) &&
      (type === "all" || (type === "series") === Boolean(v.series)) &&
      new Date(v.start).getTime() >= from,
  );
  const tests: Record<Card, (v: AppointmentDto) => boolean> = {
    upcoming: ahead,
    closeoff: (v) => v.status === "booked" && !ahead(v),
    nonote: (v) => v.status === "completed" && (!v.note || v.note.status === "Draft"),
    attended: (v) => v.status === "completed",
    dna: (v) => v.status === "no-show",
    all: () => true,
  };
  const count = (c: Card) => base.filter(tests[c]).length;
  const shown = base.filter(tests[card]);
  const upcoming = shown.filter(ahead).sort((a, b) => a.start.localeCompare(b.start));
  const past = shown.filter((v) => !ahead(v)).sort((a, b) => b.start.localeCompare(a.start));
  const months = past.slice(0, limit).reduce<[string, AppointmentDto[]][]>((acc, v) => {
    const month = bne(v.start, { month: "long" });
    const last = acc.at(-1);
    if (last?.[0] === month) last[1].push(v);
    else acc.push([month, [v]]);
    return acc;
  }, []);
  const settings = [...new Set(visits.map((v) => settingOf(v, p)))];
  const therapies = [
    ...new Set([...p.needs.map((n) => n.discipline), ...visits.map((v) => v.discipline)]),
  ];
  const label = chosen === "all" ? "All visits" : `All ${shortTherapy(chosen)} visits`;

  const cards: { id: Card; label: string; tone?: string }[] = [
    { id: "upcoming", label: "Upcoming", tone: "text-available" },
    { id: "closeoff", label: "To close off" },
    { id: "nonote", label: "Notes missing" },
    { id: "attended", label: "Attended", tone: "text-healthy" },
    { id: "dna", label: "Did not attend" },
    { id: "all", label },
  ];

  const row = (v: AppointmentDto, isAhead: boolean) => {
    const own = v.therapistName === me;
    const where = settingOf(v, p);
    const Where =
      where === "Telehealth"
        ? Video
        : where === "Home"
          ? Home
          : where === "School"
            ? School
            : Users;
    const request = summary?.changeRequests.find((r) => r.appointmentId === v.id);
    const sub = [
      isAhead ? "" : v.status === "completed" ? noteState(v) : "",
      summary?.moved.includes(v.id) ? "moved by the family" : "",
      outsideHours(v) ? "outside hours" : "",
      own ? "" : v.discipline,
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <li key={v.id} className="border-t border-border first:border-0">
        <div className="grid grid-cols-2 items-center gap-x-4 gap-y-2 px-5 py-3 text-small md:grid-cols-[9rem_minmax(0,2fr)_minmax(0,1.4fr)_7rem_7rem_15rem]">
          <span>
            <b className="block text-ink-900">{shortDate(v.start)}</b>
            <span className="text-caption text-ink-500">
              {timeOfDay(v.start)} · {minutes(v)} min
            </span>
          </span>
          <span>
            <b className="block text-ink-900">
              {v.series ? `Session ${v.series.index} of ${v.series.total}` : "One-off visit"}
            </b>
            <span className="text-caption text-ink-500">{sub}</span>
          </span>
          <span className="text-ink-900">
            {own ? `${firstName(v.therapistName)} (you)` : v.therapistName}
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-900">
            <Where className="size-4 flex-none text-ink-500" aria-hidden="true" />
            {where}
          </span>
          <span>{statusChip(v, isAhead)}</span>
          <span className="flex justify-end gap-2">
            {!own ? (
              <Chip>View only</Chip>
            ) : (
              <>
                {v.status === "booked" && !isAhead && (
                  <Button size="sm" onClick={() => setClosing(v.id)}>
                    Close off
                  </Button>
                )}
                <ButtonLink
                  href={visitHref("/therapist", v.id)}
                  size="sm"
                  variant={isAhead && v.id === upcoming[0]?.id ? "primary" : "secondary"}
                >
                  {v.status === "completed" ? "View note" : "Open"}
                </ButtonLink>
              </>
            )}
          </span>
        </div>
        {request && (
          <div className="mx-5 mb-3 flex flex-wrap items-center gap-2 rounded-control border border-watch-dot bg-watch-bg px-4 py-2.5 text-small text-ink-900">
            <CalendarClock className="size-4 flex-none text-watch" aria-hidden="true" />
            <b>Change request</b>
            <span className="min-w-0 flex-1">
              from {request.by}
              {request.setting ? ` · ${where} → ${request.setting}` : ""} · {request.reason}
            </span>
            <Button size="sm" variant="secondary" onClick={() => onReviewRequest(v.id, v.start)}>
              Review request
            </Button>
          </div>
        )}
      </li>
    );
  };

  const section = "overflow-hidden rounded-card border border-border bg-surface";
  const done = base.filter((v) => !ahead(v));

  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label="Visit counts"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
      >
        {cards.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={card === c.id}
            onClick={() => setCard(c.id)}
            className={cn(
              "cursor-pointer rounded-card bg-surface px-4 py-3 text-left",
              card === c.id
                ? "border-2 border-accent-fill"
                : "border border-border hover:bg-sunken",
            )}
          >
            <span
              className={cn(
                "block text-h2 font-bold",
                count(c.id) ? (c.tone ?? "text-ink-900") : "text-ink-900",
              )}
            >
              {count(c.id)}
            </span>
            <span className="block text-small text-ink-500">{c.label}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="w-64">
          <Select aria-label="Therapy" value={chosen} onChange={(e) => setTherapy(e.target.value)}>
            <option value="all">Therapy: all</option>
            {therapies.map((d) => (
              <option key={d} value={d}>
                Therapy: {d}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-44">
          <Select aria-label="Setting" value={setting} onChange={(e) => setSetting(e.target.value)}>
            <option value="all">Setting: all</option>
            {settings.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-44">
          <Select aria-label="Visit type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">Visit type: all</option>
            <option value="series">Series session</option>
            <option value="single">One-off visit</option>
          </Select>
        </div>
        <div className="w-52">
          <Select aria-label="Date" value={range} onChange={(e) => setRange(e.target.value)}>
            {ranges.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </div>
        {chosen !== "all" && (
          <Button variant="ghost" className="ml-auto" onClick={() => setTherapy("all")}>
            Show all therapies (view only)
          </Button>
        )}
      </div>

      {shown.length === 0 && (
        <p className="rounded-card border border-dashed border-border-strong bg-surface px-6 py-10 text-center text-small text-ink-500">
          {visits.length ? "No visits match these filters." : "No visits yet. Admin books them."}
        </p>
      )}

      {upcoming.length > 0 && (
        <section className={section} aria-label="Upcoming visits">
          <h2 className="border-b border-border px-5 py-3 text-section font-bold text-ink-900">
            Upcoming{" "}
            <span className="text-caption font-normal text-ink-500">{upcoming.length} booked</span>
          </h2>
          <ul>{upcoming.map((v) => row(v, true))}</ul>
        </section>
      )}

      {past.length > 0 && (
        <section className={section} aria-label="Past visits">
          <h2 className="border-b border-border px-5 py-3 text-section font-bold text-ink-900">
            Past visits{" "}
            <span className="text-caption font-normal text-ink-500">
              {done.filter(tests.attended).length} attended · {done.filter(tests.dna).length} did
              not attend ·{" "}
              {done.filter((v) => v.status === "cancelled" || v.status === "late-cancelled").length}{" "}
              cancelled
            </span>
          </h2>
          {months.map(([month, list]) => (
            <div key={month}>
              <h3 className="border-y border-border bg-sunken px-5 py-2 label-caps text-ink-500">
                {month}
              </h3>
              <ul>{list.map((v) => row(v, false))}</ul>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-small text-ink-500">
            {past.length > limit ? (
              <Button variant="ghost" size="sm" onClick={() => setLimit(limit + 10)}>
                Show {Math.min(10, past.length - limit)} more
              </Button>
            ) : (
              <span />
            )}
            <span>Other therapies’ visits are view only</span>
          </div>
        </section>
      )}
      {closing && (
        <CloseOffSheet visitId={closing} onClose={() => setClosing(null)} onSaved={onChanged} />
      )}
    </div>
  );
}
