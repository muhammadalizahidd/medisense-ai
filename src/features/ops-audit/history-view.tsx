"use client";

import {
  ArrowRight,
  GitCompareArrows,
  History,
  Minus,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import type { DailyReport, DailyReportSummary } from "@/lib/ops-audit/daily";
import { EmptyNote } from "@/features/live/bits";
import { AreaTile, Card, areaName, fmtWhen } from "./bits";
import type { DailyData } from "./daily-audit";

/** Every report as it was made, a small trend of open items, and a side-by-side compare. */
export function HistoryView({
  reports,
  current,
}: {
  reports: DailyReportSummary[];
  current: string | null;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-2)));
  const trend = [...reports]
    .filter((r, i, all) => all.findIndex((x) => x.day === r.day) === i)
    .slice(0, 14)
    .reverse();
  const max = Math.max(1, ...trend.map((t) => t.counts.open));

  if (!reports.length)
    return (
      <EmptyNote title="No reports yet">
        The first one is made at the time set in Report settings.
      </EmptyNote>
    );

  return (
    <>
      {trend.length > 1 && (
        <Card
          title="Open items, day by day"
          hint="The latest report for each day. Shorter is better."
          icon={TrendingDown}
          tone="bg-healthy-bg text-healthy"
        >
          <ol className="flex h-36 items-end gap-2">
            {trend.map((t) => (
              <li
                key={t.id}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
              >
                <span className="text-caption font-semibold text-ink-900 tabular-nums">
                  {t.counts.open}
                </span>
                <span
                  className={cn(
                    "w-full max-w-12 rounded-t-control",
                    t.counts.urgent ? "bg-over-dot" : "bg-accent-fill",
                  )}
                  style={{ height: `${Math.max(4, (t.counts.open / max) * 100)}%` }}
                  title={`${t.dayLabel}: ${t.counts.open} open, ${t.counts.urgent} urgent`}
                />
                <span className="truncate text-caption text-ink-500">
                  {t.dayLabel.split(" ").slice(1).join(" ")}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Card
        title="Every report"
        hint="Tick two to compare them. A report made again the same day is kept as a new revision."
        icon={History}
        flush
        action={
          <Button
            variant="primary"
            disabled={picked.length !== 2}
            onClick={() => setComparing(true)}
          >
            <GitCompareArrows className="size-4" aria-hidden="true" />
            {picked.length === 2 ? "Compare these two" : `Pick ${2 - picked.length} to compare`}
          </Button>
        }
      >
        <div className="hidden grid-cols-[2rem_minmax(0,1.4fr)_minmax(0,1fr)_7rem_6rem_6rem_6rem_6rem_1.25rem] gap-3 border-b border-border bg-sunken px-5 py-2.5 lg:grid">
          {[
            "",
            "Day reviewed",
            "Made",
            "Fully checked",
            "To do",
            "Urgent",
            "New today",
            "Fixed",
            "",
          ].map((h, i) => (
            <span
              key={i}
              className={cn("label-caps text-ink-500", i >= 3 && i <= 7 && "text-right")}
            >
              {h}
            </span>
          ))}
        </div>
        <ul className="divide-y divide-border">
          {reports.map((r) => (
            <li
              key={r.id}
              className={cn(
                "grid grid-cols-[2rem_minmax(0,1fr)_1.25rem] items-center gap-3 px-5 py-3 lg:grid-cols-[2rem_minmax(0,1.4fr)_minmax(0,1fr)_7rem_6rem_6rem_6rem_6rem_1.25rem]",
                r.id === current && "bg-accent-tint",
              )}
            >
              <input
                type="checkbox"
                aria-label={`Compare ${r.dayLabel}`}
                checked={picked.includes(r.id)}
                onChange={() => toggle(r.id)}
                className="size-4 accent-(--color-accent-fill)"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-2">
                  <span className="text-small font-semibold text-ink-900">{r.dayLabel}</span>
                  {r.revision > 1 && (
                    <span className="inline-flex h-5 items-center rounded-tag bg-kind-orange/12 px-1.5 text-caption font-semibold text-kind-orange">
                      Revision {r.revision}
                    </span>
                  )}
                  {r.id === current && (
                    <span className="inline-flex h-5 items-center rounded-tag bg-accent-fill px-1.5 text-caption font-semibold text-on-accent">
                      Open now
                    </span>
                  )}
                </span>
                <span className="block text-caption text-ink-500">
                  {r.status === "complete"
                    ? "Every check ran"
                    : r.status === "partial"
                      ? "Some checks didn't run"
                      : "Checks failed"}
                </span>
              </span>
              <span className="hidden text-caption text-ink-700 lg:block">
                {fmtWhen(r.generatedAt)}
                <span className="block text-ink-500">
                  {r.trigger === "schedule" ? "Daily schedule" : r.byName}
                </span>
              </span>
              <span className="hidden text-right text-small text-ink-700 tabular-nums lg:block">
                {r.coverage.checked}/{r.coverage.total}
              </span>
              <span className="hidden text-right text-small font-semibold text-ink-900 tabular-nums lg:block">
                {r.counts.open}
              </span>
              <span
                className={cn(
                  "hidden text-right text-small tabular-nums lg:block",
                  r.counts.urgent ? "font-semibold text-over" : "text-ink-500",
                )}
              >
                {r.counts.urgent}
              </span>
              <span className="hidden text-right text-small text-kind-blue tabular-nums lg:block">
                {r.counts.fresh}
              </span>
              <span className="hidden text-right text-small text-healthy tabular-nums lg:block">
                {r.counts.fixed}
              </span>
              <Link
                href={`/care/daily-audit?report=${r.id}`}
                aria-label={`Open the report for ${r.dayLabel}`}
                className="text-ink-400 hover:text-accent"
              >
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      {comparing && picked.length === 2 && (
        <Compare ids={picked as [string, string]} onClose={() => setComparing(false)} />
      )}
    </>
  );
}

/** Two reports side by side, area by area, older on the left. */
function Compare({ ids, onClose }: { ids: [string, string]; onClose: () => void }) {
  const a = useResource<DailyData>(`/api/care/daily-audit?report=${ids[0]}`);
  const b = useResource<DailyData>(`/api/care/daily-audit?report=${ids[1]}`);
  const ra = a.data?.report;
  const rb = b.data?.report;
  if (!ra || !rb)
    return (
      <Card title="Comparing…" icon={GitCompareArrows}>
        <p className="text-small text-ink-500">Loading both reports.</p>
      </Card>
    );
  const [older, newer]: [DailyReport, DailyReport] =
    ra.day < rb.day || (ra.day === rb.day && ra.revision < rb.revision) ? [ra, rb] : [rb, ra];
  const rows = [
    {
      label: "Visits done",
      o: older.activity.visits.completed,
      n: newer.activity.visits.completed,
      good: "up",
    },
    {
      label: "Cancelled",
      o: older.activity.visits.cancelled + older.activity.visits.lateCancelled,
      n: newer.activity.visits.cancelled + newer.activity.visits.lateCancelled,
      good: "down",
    },
    { label: "To do", o: older.counts.open, n: newer.counts.open, good: "down" },
    { label: "Urgent", o: older.counts.urgent, n: newer.counts.urgent, good: "down" },
    {
      label: "New referrals",
      o: older.activity.referrals.received,
      n: newer.activity.referrals.received,
      good: "up",
    },
  ];
  return (
    <Card
      title={`${older.dayLabel} compared with ${newer.dayLabel}`}
      hint="Both reports exactly as they were made. Changes are measured, not explained."
      icon={GitCompareArrows}
      tone="bg-kind-violet/12 text-kind-violet"
      action={
        <Button variant="ghost" onClick={onClose}>
          <X className="size-4" aria-hidden="true" /> Close
        </Button>
      }
    >
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {rows.map((r) => {
          const d = r.n - r.o;
          const better = d === 0 ? null : d > 0 === (r.good === "up");
          return (
            <li key={r.label} className="rounded-control border border-border p-3.5">
              <p className="text-caption font-semibold text-ink-500">{r.label}</p>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="text-small text-ink-500 tabular-nums">{r.o}</span>
                <ArrowRight className="size-3.5 text-ink-400" aria-hidden="true" />
                <span className="type-display text-h2 leading-none text-ink-900 tabular-nums">
                  {r.n}
                </span>
              </p>
              <Delta d={d} better={better} />
            </li>
          );
        })}
      </ul>
      <table className="mt-5 w-full text-small">
        <thead className="bg-sunken">
          <tr>
            <th className="px-3 py-2 text-left label-caps text-ink-500">Area</th>
            <th className="px-3 py-2 text-right label-caps text-ink-500">{older.dayLabel}</th>
            <th className="px-3 py-2 text-right label-caps text-ink-500">{newer.dayLabel}</th>
            <th className="px-3 py-2 text-right label-caps text-ink-500">Change</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {newer.areas.map((n) => {
            const o = older.areas.find((x) => x.id === n.id);
            const d = n.open - (o?.open ?? 0);
            return (
              <tr key={n.id}>
                <td className="px-3 py-2.5">
                  <span className="flex items-center gap-2 font-semibold text-ink-900">
                    <AreaTile id={n.id} size="sm" /> {areaName(n.id)}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right text-ink-700 tabular-nums">
                  {o?.open ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-right font-semibold text-ink-900 tabular-nums">
                  {n.open}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Delta d={d} better={d === 0 ? null : d < 0} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function Delta({ d, better }: { d: number; better: boolean | null }) {
  const Icon = d === 0 ? Minus : d > 0 ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        "mt-1 inline-flex items-center gap-1 text-caption font-semibold tabular-nums",
        better === null ? "text-ink-500" : better ? "text-healthy" : "text-over",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {d === 0 ? "No change" : `${d > 0 ? "+" : ""}${d}`}
    </span>
  );
}
