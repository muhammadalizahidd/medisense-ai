"use client";

import {
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  HeartPulse,
  Stethoscope,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { DonutChart } from "@/components/charts/donut-chart";
import { colour as chartColour } from "@/components/charts/chart-kit";
import { cn } from "@/lib/cn";
import { verdictOf } from "@/lib/ops-audit/compare";
import { placeLabel, type Place } from "@/lib/ops-audit/daily";
import type {
  OperationalReport as Report,
  OpsModule,
  OpsTotals,
} from "@/lib/ops-audit/operational";
import { IconTile } from "./bits";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const dayFmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** "+3" in green or red, or "Same", for a figure that has a period before. */
function Delta({
  before,
  after,
  upIsBad,
  onTint = false,
}: {
  before: number;
  after: number;
  upIsBad?: boolean;
  /** On a coloured tile the pill sits on white so it stays readable. */
  onTint?: boolean;
}) {
  const d = after - before;
  const v = verdictOf(before, after, upIsBad);
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-caption font-semibold tabular-nums",
        onTint && "bg-surface",
        v === "good"
          ? cn(!onTint && "bg-healthy-bg", "text-healthy")
          : v === "bad"
            ? cn(!onTint && "bg-over-bg", "text-over")
            : cn(!onTint && "bg-sunken", "text-ink-500"),
      )}
    >
      {d === 0 ? "Same" : `${d > 0 ? "+" : "−"}${Math.abs(d)}`}
    </span>
  );
}

/* ----------------------------------------------------------------------------------------------
 * The dark strip of headline figures under the summary.
 * -------------------------------------------------------------------------------------------- */

const KPIS: { key: keyof OpsTotals; label: string; icon: LucideIcon; upIsBad?: boolean }[] = [
  { key: "visits", label: "Visits", icon: CalendarClock },
  { key: "done", label: "Sessions done", icon: CheckCircle2 },
  { key: "cancelled", label: "Cancelled", icon: CalendarX2, upIsBad: true },
  { key: "newPatients", label: "New patients", icon: UserPlus },
  { key: "patientsSeen", label: "Patients seen", icon: HeartPulse },
  { key: "therapistsWorking", label: "Therapists", icon: Stethoscope },
];

export function DarkKpis({ report }: { report: Report }) {
  return (
    <section
      aria-label="Headline figures"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6"
    >
      {KPIS.map((k, i) => {
        const Icon = k.icon;
        // The first figure, visits, leads in the dark colour; the rest stay light and calm.
        const lead = i === 0;
        return (
          <div
            key={k.key}
            className={cn(
              "flex min-w-0 flex-col gap-2 rounded-card px-4 py-3.5 transition-[transform,box-shadow] duration-(--duration-fast) hover:-translate-y-0.5",
              lead ? "bg-sidebar" : "border border-border bg-surface hover:shadow-lift",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  "truncate text-caption font-semibold",
                  lead ? "text-sidebar-muted" : "text-ink-700",
                )}
              >
                {k.label}
              </span>
              <Icon
                className={cn("size-4 flex-none", lead ? "text-sidebar-muted" : "text-ink-500")}
                aria-hidden="true"
              />
            </span>
            <span
              className={cn(
                "type-display text-h2 leading-none tabular-nums",
                lead ? "text-sidebar-ink" : "text-ink-900",
              )}
            >
              {report.now[k.key]}
            </span>
            <span className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  "text-caption tabular-nums",
                  lead ? "text-sidebar-muted" : "text-ink-500",
                )}
              >
                was {report.then[k.key]}
              </span>
              <Delta
                before={report.then[k.key]}
                after={report.now[k.key]}
                upIsBad={k.upIsBad}
                onTint={lead}
              />
            </span>
          </div>
        );
      })}
    </section>
  );
}

/* ----------------------------------------------------------------------------------------------
 * Visits: the counts, a ring of where they happened and a pie of what they were for.
 * -------------------------------------------------------------------------------------------- */

const PLACE_COLOUR: Record<Place, string> = {
  Home: chartColour.series1,
  School: chartColour.series2,
  Telehealth: chartColour.series3,
  Daycare: chartColour.series4,
  "Day program": chartColour.accent,
  Community: chartColour.watch,
};
const PURPOSE_COLOURS = [
  chartColour.series1,
  chartColour.series2,
  chartColour.series3,
  chartColour.series4,
  chartColour.accent,
];

/** Where visits happened (ring) and what they were for (pie): the page's only two charts. */
export function VisitCharts({
  report,
  onOpenPlace,
}: {
  report: Report;
  onOpenPlace: (place: Place) => void;
}) {
  const places = report.places.filter((p) => p.visits > 0);
  const purposes = report.purposes.filter((p) => p.visits > 0);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-3 rounded-card border border-border bg-canvas p-5">
        <div>
          <h3 className="text-section text-ink-900">Where visits happened</h3>
          <p className="text-caption text-ink-500">Click a part of the ring to see its visits</p>
        </div>
        {places.length ? (
          <DonutChart
            label="Visits by place"
            slices={places.map((p) => ({
              id: p.place,
              label: placeLabel[p.place],
              value: p.visits,
              colour: PLACE_COLOUR[p.place],
            }))}
            centre={report.now.visits}
            centreCaption="visits"
            onSelect={(id) => {
              if (id) onOpenPlace(id as Place);
            }}
          />
        ) : (
          <p className="py-8 text-center text-small text-ink-500">No visits in this period.</p>
        )}
      </div>
      <div className="flex flex-col gap-3 rounded-card border border-border bg-canvas p-5">
        <div>
          <h3 className="text-section text-ink-900">What visits were for</h3>
          <p className="text-caption text-ink-500">The reason given on each booking</p>
        </div>
        {purposes.length ? (
          <DonutChart
            pie
            label="Visits by what they were for"
            slices={purposes.map((p, i) => ({
              id: p.purpose,
              label: p.purpose === "Not given" ? "Not given on the booking" : p.purpose,
              value: p.visits,
              colour:
                p.purpose === "Not given"
                  ? chartColour.stone
                  : (PURPOSE_COLOURS[i % PURPOSE_COLOURS.length] ?? chartColour.accent),
            }))}
          />
        ) : (
          <p className="py-8 text-center text-small text-ink-500">No visits in this period.</p>
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------------------------
 * Patients: who joined, and who had sessions delivered.
 * -------------------------------------------------------------------------------------------- */

const NEW_STATE = {
  "has-therapist": { label: "Has a therapist", tone: "bg-healthy-bg text-healthy" },
  "needs-therapist": { label: "Needs a therapist", tone: "bg-over-bg text-over" },
  "no-service": { label: "No service yet", tone: "bg-sunken text-ink-700" },
} as const;

export function PatientLists({ report }: { report: Report }) {
  const delivered = new Map<string, { name: string; count: number; therapies: Set<string> }>();
  for (const v of report.visits) {
    if (v.status !== "done") continue;
    const row = delivered.get(v.patientId) ?? {
      name: v.patient,
      count: 0,
      therapies: new Set<string>(),
    };
    row.count += 1;
    row.therapies.add(v.therapy);
    delivered.set(v.patientId, row);
  }
  const deliveredRows = [...delivered.entries()].sort((a, b) => b[1].count - a[1].count);
  const listBox = "flex flex-col overflow-hidden rounded-card border border-border bg-surface";
  const listHead = "flex items-center justify-between gap-2 border-b border-border px-4 py-3";
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={listBox}>
        <div className={listHead}>
          <span className="flex items-center gap-2 text-small font-semibold text-ink-900">
            <IconTile icon={UserPlus} tone="bg-kind-teal/12 text-kind-teal" size="sm" />
            New patients
          </span>
          <span className="rounded-full bg-kind-teal/12 px-2.5 py-0.5 text-caption font-semibold text-kind-teal">
            {report.newPatients.length}
          </span>
        </div>
        {report.newPatients.length ? (
          <ul className="divide-y divide-border">
            {report.newPatients.slice(0, 6).map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-small font-semibold text-ink-900">
                    {p.name}
                  </span>
                  <span className="block truncate text-caption text-ink-500">
                    Joined {dayFmt.format(new Date(p.joined))}
                    {p.therapies.length ? ` · ${p.therapies.join(", ")}` : ""}
                  </span>
                </span>
                <span
                  className={cn(
                    "flex-none rounded-tag px-2 py-0.5 text-caption font-semibold",
                    NEW_STATE[p.state].tone,
                  )}
                >
                  {NEW_STATE[p.state].label}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 text-center text-small text-ink-500">
            No new patients in this period.
          </p>
        )}
        {report.newPatients.length > 6 && (
          <p className="border-t border-border px-4 py-2 text-caption text-ink-500">
            {plural(report.newPatients.length - 6, "more patient")} in the New patients tab below
          </p>
        )}
      </div>
      <div className={listBox}>
        <div className={listHead}>
          <span className="flex items-center gap-2 text-small font-semibold text-ink-900">
            <IconTile icon={CheckCircle2} tone="bg-healthy-bg text-healthy" size="sm" />
            Sessions delivered to
          </span>
          <span className="rounded-full bg-healthy-bg px-2.5 py-0.5 text-caption font-semibold text-healthy">
            {plural(deliveredRows.length, "patient")}
          </span>
        </div>
        {deliveredRows.length ? (
          <ul className="divide-y divide-border">
            {deliveredRows.slice(0, 6).map(([id, p]) => (
              <li key={id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-small font-semibold text-ink-900">
                    {p.name}
                  </span>
                  <span className="block truncate text-caption text-ink-500">
                    {[...p.therapies].join(", ")}
                  </span>
                </span>
                <span className="flex-none rounded-full bg-healthy-bg px-2.5 py-0.5 text-caption font-semibold text-healthy tabular-nums">
                  {plural(p.count, "session")}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 text-center text-small text-ink-500">
            No sessions were done in this period.
          </p>
        )}
        {deliveredRows.length > 6 && (
          <p className="border-t border-border px-4 py-2 text-caption text-ink-500">
            {plural(deliveredRows.length - 6, "more patient")} in the Sessions tab below
          </p>
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------------------------
 * Sessions and assessments.
 * -------------------------------------------------------------------------------------------- */

const waitingOf = (mods: OpsModule[], ids: OpsModule["id"][]) =>
  mods.filter((m) => ids.includes(m.id)).flatMap((m) => m.open.filter((o) => o.count > 0));

/** What is waiting right now across assessments, plans and progress reports. */
export function AssessmentsWaiting({ report }: { report: Report }) {
  const waiting = waitingOf(report.system, ["assessments", "plans", "progress"]);
  if (!waiting.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-caption font-semibold text-ink-700">Waiting right now:</span>
      {waiting.map((o) => (
        <span
          key={o.label}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-tag px-2.5 py-1 text-caption font-semibold",
            o.level === "alert"
              ? "bg-over-bg text-over"
              : o.level === "watch"
                ? "bg-watch-bg text-watch"
                : "bg-sunken text-ink-700",
          )}
        >
          {o.label} · {o.count}
        </span>
      ))}
    </div>
  );
}
