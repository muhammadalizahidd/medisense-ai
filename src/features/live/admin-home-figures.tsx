"use client";

import { colour } from "@/components/charts/chart-kit";
import { Sparkline } from "@/components/charts/sparkline";
import { AppCard, AppKpiCards, AppSection, CountPill, type KpiCard } from "@/features/mobile/ui";
import { useFlow } from "@/features/admin-flow/use-flow";
import { VisitsChart } from "@/features/overview/clear-blue/visits-chart";
import {
  headlineNumbers,
  NO_FILTERS,
  roomFor,
  visitsIn,
  weeklyVisits,
} from "@/lib/admin-flow/dashboard";
import { oversightCounts } from "@/lib/admin-flow/derive";
import { dayShort, mondayOf } from "@/lib/admin-flow/time";
import { Skeleton } from "./bits";

/*
 * The admin dashboard's key figures, sized for the Admin app's Home. They are counted from the same
 * live workflow as the website's dashboard, so the two always agree.
 */

type Open = (title: string, href: string) => void;

function Bar({ percent, label }: { percent: number; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className="block h-2 overflow-hidden rounded-full bg-sunken"
    >
      <i
        className="block h-full rounded-full bg-accent-fill"
        style={{ width: `${Math.min(percent, 100)}%` }}
      />
    </span>
  );
}

export function AdminKeyFigures({ onOpen, className }: { onOpen: Open; className?: string }) {
  const { state } = useFlow();
  if (!state)
    return (
      <AppSection className={className} title="Key Figures">
        <Skeleton className="h-60" />
      </AppSection>
    );
  const now = headlineNumbers(state, NO_FILTERS);
  const { weeks } = weeklyVisits(state, NO_FILTERS);
  const oversight = oversightCounts(state);
  const room = roomFor(state, NO_FILTERS).total;
  const change = now.visitsChange;
  const share = now.tasksDue ? Math.round((now.tasksOverdue / now.tasksDue) * 100) : 0;
  const used = now.patients + room ? Math.round((now.patients / (now.patients + room)) * 100) : 0;
  const late = oversight.reports + oversight.lateCloseOffs;

  const cards: KpiCard[] = [
    {
      label: "Patients in care",
      value: now.patients,
      icon: "patients",
      tone: "blue",
      footer: `${now.newPatients} new this week`,
      visual: <Bar percent={used} label={`${used}% of places in use`} />,
      onClick: () => onOpen("Patients", "/care"),
    },
    {
      label: "Visits this week",
      value: weeks.at(-1)?.visits ?? 0,
      icon: "visits",
      tone: "teal",
      footer: change
        ? `Today: ${now.visits}, ${change.by === 0 ? "the same as" : `${Math.abs(change.by)} ${change.by > 0 ? "more" : "fewer"} than`} ${change.than}`
        : `${now.visits} today`,
      visual: (
        <Sparkline
          values={weeks.map((w) => w.visits)}
          labels={weeks.map((w) => w.label)}
          colour={colour.series1}
          height={32}
          unit="visits"
        />
      ),
      onClick: () => onOpen("Calendar", "/care/schedule"),
    },
    {
      label: "Free places",
      value: room,
      icon: "clinical",
      tone: "accent",
      footer: "for new patients",
      visual: <Bar percent={used} label={`${used}% of places in use`} />,
      onClick: () => onOpen("Therapists", "/care/therapists"),
    },
    {
      label: "Overdue work",
      value: now.tasksOverdue + late,
      icon: "alert",
      tone: now.tasksOverdue + late ? "red" : "amber",
      footer: `${now.tasksOverdue} tasks, ${late} notes and reports`,
      visual: <Bar percent={share} label={`${share}% of the tasks due are overdue`} />,
      onClick: () => onOpen("Clinical oversight", "/care/oversight"),
    },
  ];

  return (
    <AppSection className={className} title="Key Figures">
      <AppKpiCards label="Key figures" cards={cards} />
    </AppSection>
  );
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export function AdminVisitsChart({ onOpen, className }: { onOpen: Open; className?: string }) {
  const { state } = useFlow();
  if (!state) return null;
  const monday = mondayOf(0);
  const data = WEEKDAYS.map((label, i) => ({
    day: label.slice(0, 3),
    label: `${label} ${dayShort(monday + i).slice(4)}`,
    visits: visitsIn(state, NO_FILTERS, { from: monday + i, to: monday + i }).length,
    today: monday + i === 0,
  }));
  const total = data.reduce((n, d) => n + d.visits, 0);
  return (
    <AppSection
      className={className}
      title="Visits This Week"
      subtitle={`${total} across the team`}
      action={<CountPill onClick={() => onOpen("Calendar", "/care/schedule")}>View all</CountPill>}
    >
      <AppCard>
        <figure aria-label="Visits per day" className="m-0 h-44">
          <VisitsChart data={data} />
        </figure>
      </AppCard>
    </AppSection>
  );
}
