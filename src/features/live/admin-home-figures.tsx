"use client";

import { colour } from "@/components/charts/chart-kit";
import { DonutChart } from "@/components/charts/donut-chart";
import { Sparkline } from "@/components/charts/sparkline";
import { weeks } from "@/data/weeks";
import { AppCard, AppKpiCards, AppSection, CountPill, type KpiCard } from "@/features/mobile/ui";
import { useFigures, useVisitsByDay } from "@/features/overview/clear-blue/overview-top";
import { VisitsChart } from "@/features/overview/clear-blue/visits-chart";
import { cn } from "@/lib/cn";

/*
 * The organisation dashboard's key figures and charts, sized for the Admin app's Home. They read
 * the same `useFigures()` as the dashboard, so a figure on the phone always matches the one in
 * Work → Dashboard.
 */

type Open = (title: string, href: string) => void;

/** Week-on-week change, coloured by whether the move is good news rather than its direction. */
function Change({ now, before, upIsGood }: { now: number; before: number; upIsGood: boolean }) {
  const change = before ? Math.round(((now - before) / before) * 100) : 0;
  const good = change === 0 || change > 0 === upIsGood;
  return (
    <span>
      <span className={cn("font-semibold", good ? "text-healthy" : "text-over")}>
        {change > 0 ? "+" : change < 0 ? "−" : "±"}
        {Math.abs(change)}%
      </span>{" "}
      vs last week
    </span>
  );
}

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
  const { live } = useFigures();
  const prev = (s: number[]) => s[s.length - 2] ?? 0;
  const kpi = (label: string) => Number(live.kpis.find((k) => k.label === label)?.value ?? 0);
  const active = kpi("Active patients");
  const notes = kpi("Notes due");
  const utilisation = live.capacity ? Math.round((live.active / live.capacity) * 100) : 0;
  const high = live.attention.filter((a) => a.priority === "High").length;
  const spark = (values: number[], unit: string) => (
    <Sparkline values={values} labels={weeks} colour={colour.series1} height={32} unit={unit} />
  );

  const cards: KpiCard[] = [
    {
      label: "Active patients",
      value: active,
      icon: "patients",
      tone: "blue",
      footer: <Change now={active} before={prev(live.series.active)} upIsGood />,
      visual: spark(live.series.active, "active patients"),
      onClick: () => onOpen("Patients", "/patients"),
    },
    {
      label: "Notes due",
      value: notes,
      icon: "note",
      tone: "teal",
      footer: <Change now={notes} before={prev(live.series.notesDue)} upIsGood={false} />,
      visual: spark([...live.series.notesDue.slice(0, -1), notes], "notes due"),
      onClick: () => onOpen("Notes due", "/case-notes/mia-robinson"),
    },
    {
      label: "Team capacity",
      value: `${utilisation}%`,
      icon: "clinical",
      tone: "accent",
      footer: `${live.active} of ${live.capacity} places`,
      visual: <Bar percent={utilisation} label={`${utilisation}% of places in use`} />,
      onClick: () => onOpen("Team capacity", "/team-capacity"),
    },
    {
      label: "To review",
      value: live.attention.length,
      icon: "alert",
      tone: high ? "red" : "amber",
      footer: high ? (
        <span className="font-semibold text-over">{high} high priority</span>
      ) : (
        "None high priority"
      ),
      visual: (
        <Bar
          percent={live.attention.length ? (high / live.attention.length) * 100 : 0}
          label={`${high} of ${live.attention.length} patients are high priority`}
        />
      ),
      onClick: () => onOpen("Patients to review", "/patients-requiring-attention"),
    },
  ];

  return (
    <AppSection className={className} title="Key Figures">
      <AppKpiCards label="Key figures" cards={cards} />
    </AppSection>
  );
}

export function AdminTeamStatus({ onOpen, className }: { onOpen: Open; className?: string }) {
  const { live } = useFigures();
  const count = (status: string) => live.list.filter((c) => c.status === status).length;
  const utilisation = live.capacity ? Math.round((live.active / live.capacity) * 100) : 0;
  const peak = Math.max(0, ...live.list.map((c) => c.utilisation));
  return (
    <AppSection
      className={className}
      title="Team Status"
      action={
        <CountPill onClick={() => onOpen("Team capacity", "/team-capacity")}>View all</CountPill>
      }
    >
      <AppCard>
        <DonutChart
          label="Clinicians by caseload status"
          size={112}
          centre={live.list.length}
          centreCaption="Therapists"
          slices={[
            { id: "healthy", label: "Healthy", value: count("healthy"), colour: colour.healthy },
            { id: "monitor", label: "Watch", value: count("monitor"), colour: colour.monitor },
            { id: "at-risk", label: "At Risk", value: count("at-risk"), colour: colour.over },
          ]}
        />
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3">
          <div>
            <dt className="text-caption text-ink-500">Team utilisation</dt>
            <dd className="text-app-row font-bold text-ink-900">{utilisation}%</dd>
          </div>
          <div>
            <dt className="text-caption text-ink-500">Peak caseload</dt>
            <dd className="text-app-row font-bold text-ink-900">{peak}%</dd>
          </div>
        </dl>
      </AppCard>
    </AppSection>
  );
}

export function AdminVisitsChart({ onOpen, className }: { onOpen: Open; className?: string }) {
  const data = useVisitsByDay();
  const total = data.reduce((n, d) => n + d.visits, 0);
  return (
    <AppSection
      className={className}
      title="Visits This Week"
      subtitle={`${total} booked across the team`}
      action={<CountPill onClick={() => onOpen("Schedule", "/schedule")}>View all</CountPill>}
    >
      <AppCard>
        <figure aria-label="Visits booked per day" className="m-0 h-44">
          <VisitsChart data={data} />
        </figure>
      </AppCard>
    </AppSection>
  );
}
