"use client";

import { ListChecks, Receipt, Target, Triangle } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useResource } from "@/lib/live/client";
import { isMeasuredGoal, measuredResults, resultTrend, withUnit } from "@/lib/live/goal-results";
import { gasLevels, goalProgress } from "@/lib/live/ot-flow";
import type { SessionFull } from "@/lib/live/sessions";
import { GAS_UNIT, type GoalDto, type PlanFullDto, type PlanSessionRow } from "@/lib/live/tplan";

/* The visit behind a note: what was measured and done there, read from the session record. */

export type Visit = {
  session: SessionFull;
  plan: PlanFullDto | null;
  rows: PlanSessionRow[];
  href: string;
};

export function useVisit(appointmentId: string | null, base: "/therapist" | "/care"): Visit | null {
  const care = (e: { type: string }) => e.type === "care";
  const session = useResource<{ session: SessionFull }>(
    appointmentId ? `/api/care/sessions/${appointmentId}` : null,
    care,
  );
  const planId = session.data?.session.planId;
  const url = planId ? `/api/care/plans/${planId}` : null;
  const plan = useResource<{ plan: PlanFullDto }>(url, care);
  const rows = useResource<{ sessions: PlanSessionRow[] }>(url ? `${url}/sessions` : null, care);
  if (!session.data) return null;
  return {
    session: session.data.session,
    plan: plan.data?.plan ?? null,
    rows: rows.data?.sessions ?? [],
    href: `${base}/sessions/${appointmentId}`,
  };
}

function Card({
  icon: Icon,
  title,
  sub,
  action,
  children,
}: {
  icon: typeof Target;
  title: string;
  sub?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-4">
      <header className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Icon className="size-4 flex-none text-accent" aria-hidden="true" />
        <h2 className="text-section font-bold text-ink-900">{title}</h2>
        {sub && <p className="min-w-0 flex-1 text-small text-ink-500">{sub}</p>}
        {action && <span className="ml-auto">{action}</span>}
      </header>
      {children}
    </section>
  );
}

const planned = (p: PlanFullDto) =>
  p.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));

function ratingIn(s: SessionFull, goalId: string) {
  const r = s.interventions.find((x) => x.unit === GAS_UNIT && x.goalIds.includes(goalId));
  return gasLevels.find((l) => String(l) === r?.result);
}

function cells(v: Visit, g: GoalDto) {
  const earlier = v.rows
    .filter((x) => x.id !== v.session.id && x.start < v.session.start)
    .sort((a, b) => a.start.localeCompare(b.start));
  const today = measuredResults(v.session.interventions)[g.id];
  const rating = ratingIn(v.session, g.id);
  const before = earlier.map((x) => x.results[g.id]).filter((x) => x !== undefined);
  const rated = earlier.map((x) => x.gas[g.id]).filter((x) => x !== undefined);
  const lastRating = gasLevels.find((l) => l === rated.at(-1));
  const measured = isMeasuredGoal(g);
  const last = before.at(-1);
  return {
    last: measured
      ? withUnit(last ?? "", g.unit)
      : lastRating === undefined
        ? "–"
        : goalProgress[lastRating],
    today:
      today !== undefined
        ? withUnit(today, g.unit)
        : rating !== undefined
          ? goalProgress[rating]
          : null,
    trend: today !== undefined ? resultTrend(g.baseline, g.target, last ?? g.baseline, today) : 0,
    why: v.session.notMeasured[g.id] ?? "",
  };
}

export function GoalResults({ v }: { v: Visit }) {
  const goals = v.plan ? planned(v.plan) : [];
  if (!goals.length) return null;
  const rows = goals.map((g, i) => ({ g, n: i + 1, ...cells(v, g) }));
  const reasons = rows.filter((r) => r.today === null && r.why);
  return (
    <Card
      icon={Target}
      title="Goal results"
      sub="from the visit"
      action={
        <ButtonLink size="sm" variant="soft" href={v.href}>
          Open the visit
        </ButtonLink>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-130 text-small">
          <thead>
            <tr className="text-left text-label font-bold tracking-[0.06em] text-ink-500 uppercase">
              {["Goal", "Baseline", "Last", "Today", "Target"].map((x) => (
                <th key={x} className="py-1.5 pr-3 font-bold">
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.g.id} className="border-t border-border">
                <td className="py-2 pr-3 font-bold text-ink-900">
                  <span
                    aria-hidden="true"
                    className="mr-2 inline-flex size-6 items-center justify-center rounded-full bg-accent-fill text-label font-bold text-on-accent"
                  >
                    G{r.n}
                  </span>
                  {r.g.title}
                </td>
                <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
                  {withUnit(r.g.baseline, r.g.unit)}
                </td>
                <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{r.last}</td>
                <td
                  className={cn(
                    "py-2 pr-3 font-bold whitespace-nowrap tabular-nums",
                    r.today === null ? "text-watch" : "text-accent",
                  )}
                >
                  {r.today ?? "Not measured"}
                  {r.trend !== 0 && (
                    <Triangle
                      role="img"
                      aria-label={r.trend > 0 ? "Better than last time" : "Worse than last time"}
                      className={cn(
                        "ml-1 inline size-2.5 fill-current",
                        r.trend < 0 && "rotate-180",
                      )}
                    />
                  )}
                </td>
                <td className="py-2 whitespace-nowrap tabular-nums">
                  {withUnit(r.g.target, r.g.unit)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {reasons.map((r) => (
        <p key={r.g.id} className="mt-2 text-caption text-ink-500">
          G{r.n} not measured: {r.why.toLowerCase()}.
        </p>
      ))}
    </Card>
  );
}

const Chosen = ({ children, on = true }: { children: React.ReactNode; on?: boolean }) => (
  <li
    className={cn(
      "rounded-full border px-3 py-1 text-small font-semibold",
      on ? "border-select bg-select text-on-select" : "border-border-strong text-ink-700",
    )}
  >
    {children}
    {!on && <span className="sr-only"> (not done)</span>}
  </li>
);

export function WhatWasDone({ v }: { v: Visit }) {
  const { done, response, homeProgram, safetyToday } = v.session.wrap;
  const options = [...new Set([...(v.plan?.interventions.map((x) => x.name) ?? []), ...done])];
  if (!options.length && !response && !homeProgram && !safetyToday) return null;
  const how = [
    response && { label: "Response", value: response },
    homeProgram && { label: "Home program", value: homeProgram },
    safetyToday && {
      label: "Safety",
      value: safetyToday === "None" ? "No safety issues" : safetyToday,
    },
  ].filter((x): x is { label: string; value: string } => Boolean(x));
  return (
    <Card icon={ListChecks} title="What was done" sub="ticked at the visit">
      {options.length > 0 && (
        <ul aria-label="Interventions" className="flex flex-wrap gap-1.5">
          {options.map((o) => (
            <Chosen key={o} on={done.includes(o)}>
              {o}
            </Chosen>
          ))}
        </ul>
      )}
      {how.length > 0 && (
        <dl className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          {how.map((x) => (
            <div key={x.label} className="flex items-center gap-2">
              <dt className="text-label font-bold tracking-[0.06em] text-ink-500 uppercase">
                {x.label}
              </dt>
              <dd>
                <ul>
                  <Chosen>{x.value}</Chosen>
                </ul>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}

export function VisitFollowUps({ v }: { v: Visit }) {
  const list = v.session.followUps.filter((x) => x.type !== "None");
  return (
    <Card
      icon={ListChecks}
      title="Follow-ups"
      sub="raised from this visit"
      action={
        <ButtonLink size="sm" variant="soft" href={v.href}>
          Add at the visit
        </ButtonLink>
      }
    >
      {list.length ? (
        <ul className="divide-y divide-dashed divide-border-strong text-small text-ink-900">
          {list.map((x, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
              <span>{x.note || x.type}</span>
              {x.note && <span className="text-ink-500">{x.type}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-small text-ink-500">No follow-up planned.</p>
      )}
    </Card>
  );
}

export function TimeAndBilling({ v }: { v: Visit }) {
  const { actualStart, actualEnd } = v.session;
  const minutes =
    actualStart && actualEnd
      ? Math.round((Date.parse(actualEnd) - Date.parse(actualStart)) / 60_000)
      : null;
  const rows = [
    ["Face to face", minutes !== null ? `${minutes} min` : "–"],
    ["Setting", v.session.mode === "Home" ? "Home visit" : v.session.mode],
    ["Program", v.plan?.patient.program ?? ""],
  ].filter(([, value]) => value);
  return (
    <Card icon={Receipt} title="Time & billing" sub="from the visit">
      <dl className="divide-y divide-dashed divide-border-strong text-small">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-2 last:pb-0">
            <dt className="text-ink-700">{label}</dt>
            <dd className="text-right font-bold text-ink-900 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
