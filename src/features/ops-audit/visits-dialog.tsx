"use client";

import { ArrowUpRight, CalendarDays, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { PLACES, visitStatusLabel, type Place, type VisitLine } from "@/lib/ops-audit/daily";
import { PlaceChip } from "./bits";

const timeFmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  hour: "numeric",
  minute: "2-digit",
});

const dayFmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  weekday: "short",
  day: "numeric",
  month: "short",
});

const statusTone: Record<VisitLine["status"], string> = {
  done: "bg-healthy-bg text-healthy",
  cancelled: "bg-over-bg text-over",
  "did-not-attend": "bg-watch-bg text-watch",
  booked: "bg-sunken text-ink-700",
};

/** Every visit on the report's day: who, which therapy, where and with whom. */
export function VisitsDialog({
  visits,
  dayLabel,
  place: startPlace = "all",
  therapy: startTherapy = "all",
  title,
  multiDay = false,
  onClose,
}: {
  visits: VisitLine[];
  dayLabel: string;
  place?: Place | "all";
  therapy?: string;
  title?: string;
  /** The visits span several days, so each row shows its date too. */
  multiDay?: boolean;
  onClose: () => void;
}) {
  const [place, setPlace] = useState<Place | "all">(startPlace);
  const [therapy, setTherapy] = useState(startTherapy);
  const [query, setQuery] = useState("");
  const places = PLACES.filter((p) => visits.some((v) => v.place === p));
  const therapies = [...new Set(visits.map((v) => v.therapy))].sort();
  const q = query.trim().toLowerCase();
  const rows = visits.filter(
    (v) =>
      (place === "all" || v.place === place) &&
      (therapy === "all" || v.therapy === therapy) &&
      (!q || `${v.patient} ${v.therapist} ${v.ref}`.toLowerCase().includes(q)),
  );

  return (
    <Dialog
      title={title ?? `Visits on ${dayLabel}`}
      description="Every visit that was planned, with the therapy, where it happened and the therapist."
      onRequestClose={onClose}
      toolbar={
        <div className="flex flex-wrap items-center gap-3">
          <Segmented<Place | "all">
            label="Where"
            value={place}
            onChange={setPlace}
            options={[
              { id: "all", label: `All ${visits.length}` },
              ...places.map((p) => ({
                id: p,
                label: `${p} ${visits.filter((v) => v.place === p).length}`,
              })),
            ]}
          />
          <Select
            aria-label="Therapy"
            value={therapy}
            onChange={(e) => setTherapy(e.target.value)}
            className="w-56"
          >
            <option value="all">Every therapy</option>
            {therapies.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
          <label className="relative ml-auto">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500"
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patient or therapist"
              aria-label="Search visits"
              className="h-10 w-64 rounded-control border border-border-strong bg-surface pr-3 pl-9 text-small"
            />
          </label>
        </div>
      }
    >
      {rows.length === 0 ? (
        <p className="m-5 rounded-card border border-dashed border-border-strong px-4 py-8 text-center text-small text-ink-500">
          No visits match these filters.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((v) => (
            <li
              key={v.id}
              className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-4 px-5 py-3 md:grid-cols-[6.5rem_minmax(0,1fr)_auto_7.5rem_1.25rem]"
            >
              <span className="flex flex-col">
                {multiDay && (
                  <span className="text-caption font-semibold text-ink-500">
                    {dayFmt.format(new Date(v.start))}
                  </span>
                )}
                <span className="text-small font-semibold text-ink-900 tabular-nums">
                  {timeFmt.format(new Date(v.start))}
                </span>
                {v.ref && (
                  <span className="font-mono text-caption whitespace-nowrap text-ink-500">
                    {v.ref}
                  </span>
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-small font-semibold text-ink-900">
                  {v.patient}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-caption">
                  <span className="font-semibold text-accent">{v.therapy}</span>
                  <span className="text-ink-500">with {v.therapist}</span>
                </span>
              </span>
              <PlaceChip place={v.place} />
              <span
                className={cn(
                  "hidden h-6 items-center justify-center rounded-full px-2.5 text-caption font-semibold md:inline-flex",
                  statusTone[v.status],
                )}
              >
                {visitStatusLabel[v.status]}
              </span>
              <Link
                href={`/care/${v.patientId}`}
                aria-label={`Open ${v.patient}'s record`}
                className="hidden text-ink-400 hover:text-accent md:block"
              >
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="flex items-center gap-2 border-t border-border bg-sunken px-5 py-3 text-caption text-ink-500">
        <CalendarDays className="size-3.5" aria-hidden="true" />
        Showing {rows.length} of {visits.length} visits. Times are Brisbane time.
      </p>
    </Dialog>
  );
}
