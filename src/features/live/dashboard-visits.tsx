"use client";

import Link from "next/link";
import { useState } from "react";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import { useResource, useSession } from "@/lib/live/client";
import {
  defaultSystemFilters,
  periodLabel,
  systemOverviewUrl,
  type SystemOverview,
} from "@/lib/live/system-reports";
import { todayInput } from "@/lib/live/time";
import { ErrorNote, Skeleton } from "./bits";
import { Figures } from "./reports-overview";

type Period = "today" | "week" | "month";

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The Brisbane dates a period covers: today, this Monday to Sunday, or this calendar month. */
function rangeOf(period: Period) {
  const today = todayInput();
  if (period === "today") return { from: today, to: today };
  if (period === "month") {
    const { from, to } = defaultSystemFilters();
    return { from, to };
  }
  const t = Date.parse(`${today}T00:00:00Z`);
  const monday = t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
  return { from: iso(monday), to: iso(monday + 6 * DAY) };
}

/**
 * The dashboard's visit counts: how many appointments there are, and how many of each kind
 * (home, telehealth, school…), for today, this week or this month. Counted by the same server
 * code as the system reports, so the two always agree.
 */
export function DashboardVisits({
  inApp,
  onAllReports,
  className,
}: {
  /** Drawn inside a phone app: two cards across, and All reports opens within the app. */
  inApp?: boolean;
  onAllReports?: () => void;
  className?: string;
}) {
  const { user } = useSession();
  const [period, setPeriod] = useState<Period>("today");
  const allowed = Boolean(user?.permissions.includes("reports.detail.scheduling"));
  const range = rangeOf(period);
  const { data, error, reload } = useResource<{ overview: SystemOverview }>(
    allowed ? systemOverviewUrl({ ...defaultSystemFilters(), ...range }) : null,
  );
  if (user && !allowed) return null;
  const o = data?.overview ?? null;
  const fresh = Boolean(o && o.request.startsWith(`${range.from}|${range.to}|`));

  return (
    <section aria-labelledby="visits-title" className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="visits-title"
            className={cn("text-ink-900", inApp ? "type-app-title" : "text-section font-semibold")}
          >
            {inApp ? "Appointments and Visits" : "Appointments and visits"}
          </h2>
          <p className="text-caption text-ink-500">
            {periodLabel(range.from, range.to)} · compared with the period before
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Segmented<Period>
            label="Period"
            value={period}
            onChange={setPeriod}
            options={[
              { id: "today", label: "Today" },
              { id: "week", label: "This week" },
              { id: "month", label: "This month" },
            ]}
          />
          {onAllReports ? (
            <button
              type="button"
              onClick={onAllReports}
              className="min-h-11 cursor-pointer text-caption font-semibold whitespace-nowrap text-accent"
            >
              All reports
            </button>
          ) : (
            <Link href="/care/reports" className="text-caption font-semibold whitespace-nowrap">
              All reports
            </Link>
          )}
        </div>
      </div>
      {error && !o ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : !o || !fresh ? (
        <div className={cn("grid grid-cols-2 gap-3", !inApp && "md:grid-cols-4")}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-[92px]" />
          ))}
        </div>
      ) : (
        // The width that counts in the app is the phone's, not the browser's.
        <Figures o={o} className={inApp ? "md:grid-cols-2!" : undefined} />
      )}
    </section>
  );
}
