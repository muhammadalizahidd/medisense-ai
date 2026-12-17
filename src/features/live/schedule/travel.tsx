"use client";

import { Car, Home, MapPin } from "lucide-react";
import { dayOf, hm, minuteOf, type ScheduleVisit } from "@/lib/live/schedule-view";
import { RailCard } from "./rail";
import type { ScheduleState } from "./state";

/* The day as a route. The drive times are the ones booked before each visit; the distance is an
   estimate from them (about 36 km an hour across Brisbane) and the real travel is confirmed at
   close-off. */

const KM_PER_MIN = 0.6;
const km = (min: number) => Math.round(min * KM_PER_MIN);
const clock = (minute: number) => {
  const h24 = Math.floor(minute / 60) % 24;
  const m = String(minute % 60).padStart(2, "0");
  return `${h24 % 12 === 0 ? 12 : h24 % 12}:${m} ${h24 < 12 ? "am" : "pm"}`;
};

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border py-2 text-small last:border-0">
      <dt className="text-ink-500">{k}</dt>
      <dd className="text-right font-semibold text-ink-900">{v}</dd>
    </div>
  );
}

export function TravelCards({ s }: { s: ScheduleState }) {
  const day = s.focus;
  const visits = s.live
    .filter((e) => dayOf(e.start) === day && e.modality !== "Telehealth")
    .sort((a, b) => a.start.localeCompare(b.start));
  const week = s.live.filter(
    (e) =>
      e.modality !== "Telehealth" && dayOf(e.start) >= s.week.from && dayOf(e.start) <= s.week.to,
  );
  if (!s.data) return null;

  const drives = visits.map((e) => e.travelMinutes ?? 0);
  const driving = drives.reduce((a, b) => a + b, 0);
  // The drive home after the last visit is not booked, so it is taken to match the first drive out.
  const home = visits.length ? (drives[0] ?? 0) : 0;
  const gaps = visits.map((e, i) => {
    const next = visits[i + 1];
    return next ? minuteOf(next.start) - (next.travelMinutes ?? 0) - minuteOf(e.end) : null;
  });
  const free = gaps.reduce<number>((n, g) => n + Math.max(0, g ?? 0), 0);
  const areas = [...new Set(week.map((e) => e.suburb).filter(Boolean))];
  const longest = week.reduce((m, e) => Math.max(m, e.travelMinutes ?? 0), 0);
  const trips = visits.length + (visits.length ? 1 : 0);

  return (
    <>
      <RailCard title="Travel today" icon={Car}>
        {visits.length === 0 ? (
          <p className="text-small text-ink-500">No home or community visits today.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                [hm(driving + home), "driving"],
                [`≈ ${km(driving + home)} km`, "estimate"],
                [String(trips), trips === 1 ? "trip" : "trips"],
              ].map(([n, l]) => (
                <div key={l} className="rounded-control bg-sunken px-2 py-2">
                  <p className="text-section font-bold text-ink-900">{n}</p>
                  <p className="text-caption text-ink-500">{l}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-caption text-ink-500">
              {hm(free)} free between visits · the real travel is confirmed at close-off
            </p>
            <ol className="mt-3 flex flex-col">
              <li className="flex items-start gap-3 py-2 text-small">
                <Home className="mt-0.5 size-4 flex-none text-ink-500" aria-hidden="true" />
                <span className="text-ink-900">
                  Start from home
                  <span className="block text-caption text-ink-500">
                    leave {clock(minuteOf(visits[0]!.start) - (visits[0]!.travelMinutes ?? 0))}
                  </span>
                </span>
              </li>
              {visits.map((e: ScheduleVisit, i) => (
                <li
                  key={e.id}
                  className="flex items-start gap-3 border-t border-border py-2 text-small"
                >
                  <MapPin className="mt-0.5 size-4 flex-none text-accent" aria-hidden="true" />
                  <span className="min-w-0 text-ink-900">
                    <span className="block font-semibold">
                      {clock(minuteOf(e.start))} · {e.patient}
                    </span>
                    <span className="block truncate text-caption text-ink-500">
                      {e.suburb || e.location}
                      {e.travelMinutes
                        ? ` · drive ${e.travelMinutes} min · ≈ ${km(e.travelMinutes)} km`
                        : ""}
                    </span>
                    {gaps[i] !== null && gaps[i] !== undefined && (
                      <span className="block text-caption text-ink-500">
                        {gaps[i]! >= 0
                          ? `${hm(gaps[i]!)} spare before the next drive`
                          : "Not enough time before the next visit"}
                      </span>
                    )}
                  </span>
                </li>
              ))}
              <li className="flex items-start gap-3 border-t border-border py-2 text-small">
                <Home className="mt-0.5 size-4 flex-none text-ink-500" aria-hidden="true" />
                <span className="text-ink-900">
                  Back home
                  <span className="block text-caption text-ink-500">
                    about {clock(minuteOf(visits[visits.length - 1]!.end) + home)}
                  </span>
                </span>
              </li>
            </ol>
          </>
        )}
      </RailCard>

      <RailCard title="My travel" icon={MapPin}>
        <dl>
          <Row k="Start and finish" v="Home" />
          <Row
            k="Areas covered"
            v={areas.length ? areas.slice(0, 3).join(", ") : "None this week"}
          />
          <Row k="Longest drive" v={longest ? hm(longest) : "None"} />
          <Row
            k="Gap after each visit"
            v={
              visits.length
                ? hm(Math.max(0, Math.min(...gaps.filter((g): g is number => g !== null), 60)))
                : "None"
            }
          />
        </dl>
        <p className="mt-2 text-caption text-ink-500">Admin only offers times that fit.</p>
      </RailCard>
    </>
  );
}
