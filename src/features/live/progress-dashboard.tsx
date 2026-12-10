"use client";

import { CalendarCheck, FileText, Mic, Target, TrendingUp } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { colour } from "@/components/charts/chart-kit";
import { TrendChart } from "@/components/charts/trend-chart";
import { Tag } from "@/components/ui/tag";
import type { EpisodeFull } from "@/lib/live/progress";
import { FCard } from "./funding-bits";
import { dayOnly, when } from "./ops-bits";
import { SessionAudio } from "./session-recorder";

const statusColour = (s: string) =>
  s === "Improving" || s === "Achieved"
    ? colour.healthy
    : s === "Declining"
      ? colour.over
      : colour.series1;

/**
 * One page for how this course of care is going: goals against target, the measurements over time,
 * every delivered session with its recording, and where the reports stand. Everything shown here is
 * worked out from records a person entered or signed; nothing on it is a clinical decision.
 */
export function ProgressDashboard({
  p,
  go,
}: {
  p: EpisodeFull;
  go: (tab: "outcomes" | "reports") => void;
}) {
  const measured = p.goals.filter((g) => g.percent !== null);
  const average = measured.length
    ? Math.round(measured.reduce((s, g) => s + (g.percent ?? 0), 0) / measured.length)
    : null;
  const onTrack = p.goals.filter((g) => ["Improving", "Achieved"].includes(g.status)).length;
  const recorded = p.sessions.filter((s) => s.recording && !s.recording.deleted).length;
  const minutes = p.sessions.reduce((sum, s) => sum + (s.minutes ?? 0), 0);
  const trend = p.goals.filter((g) => g.points.length > 1).slice(0, 4);
  const nextReview = p.reviews.find((r) => !["Finalised", "Abandoned"].includes(r.state));
  const tiles: [string, string, string][] = [
    ["Sessions", String(p.sessions.length), `${Math.round(minutes / 60)} h of direct time`],
    ["Recorded", String(recorded), "voice recordings you can play"],
    [
      "Goals on track",
      p.goals.length ? `${onTrack} of ${p.goals.length}` : "—",
      "improving or achieved",
    ],
    [
      "Toward targets",
      average === null ? "—" : `${average}%`,
      measured.length ? `across ${measured.length} measured goals` : "no comparable measurements",
    ],
    [
      "Next review",
      nextReview ? dayOnly(nextReview.dueAt) : "None open",
      `${p.reports.length} report${p.reports.length === 1 ? "" : "s"}`,
    ],
  ];

  return (
    <div className="mt-2 flex flex-col gap-6">
      <section
        aria-label="Progress at a glance"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border xl:grid-cols-5"
      >
        {tiles.map(([label, value, hint]) => (
          <div key={label} className="bg-surface p-5">
            <p className="text-label font-semibold tracking-[0.08em] text-ink-500 uppercase">
              {label}
            </p>
            <p className="mt-1 type-display text-h2 text-ink-900">{value}</p>
            <p className="text-caption text-ink-500">{hint}</p>
          </div>
        ))}
      </section>

      <div className="grid items-stretch gap-6 xl:grid-cols-12">
        <FCard
          icon={Target}
          title="Goals against target"
          sub="How far each goal has moved from its baseline"
          className="xl:col-span-6"
          action={
            <button
              type="button"
              className="cursor-pointer text-small font-semibold text-accent"
              onClick={() => go("outcomes")}
            >
              Open goals
            </button>
          }
        >
          {p.goals.length ? (
            <BarList
              label="Goal progress toward target"
              data={p.goals.map((g) => ({
                id: g.id,
                label: g.title,
                value: g.percent ?? 0,
                colour: statusColour(g.status),
                detail: g.percent === null ? "Not calculable yet" : `${g.status}, ${g.percent}%`,
              }))}
              domain={[0, 100]}
              format={(v) => `${v}%`}
              labelWidth={170}
            />
          ) : (
            <p className="py-8 text-center text-small text-ink-500">
              No goals yet. Goals come from the treatment plan.
            </p>
          )}
        </FCard>
        <FCard
          icon={TrendingUp}
          title="Measurements over time"
          sub="Goals with more than one measurement"
          className="xl:col-span-6"
        >
          {trend.length ? (
            <div className="flex flex-col gap-4">
              {trend.map((g) => (
                <div key={g.id}>
                  <p className="mb-1 text-small font-semibold text-ink-900">{g.title}</p>
                  <TrendChart
                    label={`${g.title} measurements`}
                    data={g.points.map((pt) => ({ day: dayOnly(pt.date), value: pt.value }))}
                    xKey="day"
                    height={110}
                    references={
                      g.target && !Number.isNaN(Number(g.target))
                        ? [{ y: Number(g.target), label: `Target ${g.target}` }]
                        : []
                    }
                    series={[
                      {
                        key: "value",
                        label: g.unit || "value",
                        colour: colour.series1,
                        kind: "area",
                      },
                    ]}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-small text-ink-500">
              Trends appear once a goal has two or more measurements.
            </p>
          )}
        </FCard>
      </div>

      <FCard
        icon={CalendarCheck}
        title="Sessions and recordings"
        sub="Each delivered session, newest first. Play the voice recording to hear how it went."
        flush
        action={
          <Tag tone="outline">
            <Mic className="size-3" aria-hidden="true" /> {recorded} recorded
          </Tag>
        }
      >
        {p.sessions.length ? (
          <ol className="max-h-[560px] divide-y divide-border overflow-y-auto">
            {p.sessions.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 px-5 py-3">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="text-small font-semibold text-ink-900">{when(s.at)}</span>
                  <span className="font-mono text-caption text-ink-500">{s.ref}</span>
                  <span className="text-caption text-ink-700">
                    {s.therapist}
                    {s.minutes ? ` · ${s.minutes} min` : ""}
                  </span>
                  <span className="ml-auto">
                    <Tag tone="outline">Note {s.noteStatus.toLowerCase()}</Tag>
                  </span>
                </div>
                {s.recording ? (
                  <SessionAudio
                    id={s.id}
                    recording={s.recording}
                    purpose="Review in Progress"
                    compact
                  />
                ) : (
                  <p className="text-caption text-ink-500">No voice recording for this session.</p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="px-5 py-8 text-center text-small text-ink-500">
            No delivered sessions yet. They appear here as each session is ended.
          </p>
        )}
      </FCard>

      <FCard
        icon={FileText}
        title="Progress reports"
        sub="Reports are written from the signed notes and measurements above"
        action={
          <button
            type="button"
            className="cursor-pointer text-small font-semibold text-accent"
            onClick={() => go("reports")}
          >
            Open reports
          </button>
        }
      >
        {p.reports.length ? (
          <ul className="divide-y divide-border">
            {p.reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-2 text-small">
                <span className="font-mono text-caption text-ink-500">{r.ref}</span>
                <span className="text-ink-900">{r.type}</span>
                <span className="ml-auto">
                  <Tag tone={r.overdue ? "over" : "outline"}>{r.status}</Tag>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-small text-ink-500">No reports yet.</p>
        )}
      </FCard>
    </div>
  );
}
