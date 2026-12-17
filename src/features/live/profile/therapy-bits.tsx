"use client";

import { cn } from "@/lib/cn";
import { isMeasuredGoal, withUnit } from "@/lib/live/goal-results";
import { goalShare, goalStanding } from "@/lib/live/goal-standing";
import type { KeyResult } from "@/lib/live/key-results";
import { came, lastResult } from "@/lib/live/review-measure";
import type { GoalDto, PlanSessionRow } from "@/lib/live/tplan";
import { Chip } from "../unified/bits";

export const caps = "text-label font-bold tracking-[0.06em] text-ink-500 uppercase";

/** en-AU writes "June", "July" and "Sept" in its short form; the screens use three letters. */
const threeLetters = (s: string) => s.replace(/\b(Sept|June|July)\b/, (m) => m.slice(0, 3));

export const shortDay = (iso: string | null | undefined, year = false) =>
  iso
    ? threeLetters(
        new Intl.DateTimeFormat("en-AU", {
          day: "numeric",
          month: "short",
          ...(year ? { year: "numeric" } : {}),
          timeZone: "Australia/Brisbane",
        }).format(new Date(iso.length === 10 ? `${iso}T00:00:00+10:00` : iso)),
      )
    : "";

/** "Thu 17 Sep", for the line under a record's title. */
export const weekDay = (iso: string | null | undefined) =>
  iso
    ? threeLetters(
        new Intl.DateTimeFormat("en-AU", {
          weekday: "short",
          day: "numeric",
          month: "short",
          timeZone: "Australia/Brisbane",
        }).format(new Date(iso.length === 10 ? `${iso}T00:00:00+10:00` : iso)),
      ).replace(",", "")
    : "";

/** "Initial" reads as "Initial assessment"; a purpose that already says it stays as it is. */
export const assessmentName = (purpose: string) =>
  !purpose ? "Assessment" : /assessment/i.test(purpose) ? purpose : `${purpose} assessment`;

export function Tiles({ items }: { items: { label: string; value: string; over?: boolean }[] }) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {items.map((x) => (
        <div key={x.label} className="min-w-0 rounded-control bg-sunken px-3.5 py-3">
          <dt className={caps}>{x.label}</dt>
          <dd className={cn("mt-1.5 text-small font-bold", x.over ? "text-over" : "text-ink-900")}>
            {x.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function KeyResults({ rows }: { rows: KeyResult[] }) {
  if (!rows.length) return null;
  const cell = "border-t border-border py-2 pr-3 text-left align-top";
  return (
    <div>
      <h4 className={cn(caps, "mb-1")}>Key results → goal baselines</h4>
      <table className="w-full text-small">
        <thead>
          <tr>
            {["Area", "Measure", "Result"].map((x) => (
              <th key={x} scope="col" className={cn(caps, "py-1 pr-3 text-left")}>
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.area}-${i}`}>
              <td className={cn(cell, "text-ink-900")}>{r.area}</td>
              <td className={cn(cell, "text-ink-700")}>{r.measure || "–"}</td>
              <td className={cn(cell, "font-bold text-ink-900")}>{r.result}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A goal as read, not edited: where it started, where it is and where it is heading. */
/** Goals met and falling behind on a plan, by the same rule each goal row shows. */
export function goalCounts(goals: GoalDto[], sessions: PlanSessionRow[], planned: number) {
  const live = goals.filter((g) => g.state !== "Revised");
  const met = live.filter((g) => g.state === "Achieved").length;
  const slow = live.filter((g) => {
    if (g.state === "Achieved" || g.state === "Discontinued" || !isMeasuredGoal(g)) return false;
    const figure =
      (g.points.length > 0 ? g.current : "") ||
      [...sessions]
        .reverse()
        .map((s) => s.results[g.id])
        .find(Boolean) ||
      g.current;
    if (figure === "" || !Number.isFinite(Number(figure))) return false;
    return (
      goalStanding({
        baseline: Number(g.baseline),
        target: Number(g.target),
        latest: Number(figure),
        attended: sessions.filter(came).length,
        planned,
      }) === "Slow"
    );
  }).length;
  return { total: live.length, met, slow };
}

export function GoalRow({
  g,
  n,
  sessions,
  planned,
  latestLabel = "Latest",
  closed = false,
  figures = true,
}: {
  g: GoalDto;
  n: number;
  sessions: PlanSessionRow[];
  planned: number;
  latestLabel?: string;
  /** A version that has ended: the result is met or not met, never "on track". */
  closed?: boolean;
  /** Off for roles that only see that a goal exists. */
  figures?: boolean;
}) {
  // What the record holds, as the plan screen reads it: a review re-measures after the last visit,
  // so a session's figure only stands in when nothing has been recorded on the goal itself.
  const recorded = g.points.length > 0 ? g.current : "";
  const latest = (recorded ? "" : lastResult(g, sessions)) || withUnit(g.current, g.unit);
  const figure =
    recorded ||
    [...sessions]
      .reverse()
      .map((s) => s.results[g.id])
      .find(Boolean);
  const now = Number(figure ?? g.current);
  const has = isMeasuredGoal(g) && (figure ?? g.current) !== "" && Number.isFinite(now);
  const share = has ? goalShare(Number(g.baseline), Number(g.target), now) : (g.share ?? 0);
  const met = g.state === "Achieved" || (has && share >= 1);
  const standing = met
    ? "Met"
    : closed
      ? "Not met"
      : g.state === "Discontinued"
        ? "Stopped"
        : has
          ? goalStanding({
              baseline: Number(g.baseline),
              target: Number(g.target),
              latest: now,
              attended: sessions.filter(came).length,
              planned,
            })
          : g.state;
  const tone =
    standing === "Met" || standing === "Achieved" || standing === "On track"
      ? "healthy"
      : standing === "Slow"
        ? "watch"
        : "neutral";
  const by = g.targetDate && !closed ? ` · by ${shortDay(g.targetDate)}` : "";
  return (
    <li className="rounded-card border border-border px-3.5 py-3">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-6 flex-none items-center justify-center rounded-full bg-accent-fill text-label font-bold text-on-accent"
        >
          G{n}
        </span>
        <p className="min-w-0 flex-1 text-small font-bold text-ink-900">{g.title}</p>
        <Chip tone={tone}>{standing}</Chip>
      </div>
      {figures && (
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-[1fr_1fr_1fr_1.4fr] sm:items-end">
          {[
            ["Baseline", withUnit(g.baseline, g.unit)],
            [latestLabel, latest],
            [`Target${by}`, withUnit(g.target, g.unit)],
          ].map(([label, value]) => (
            <p key={label} className="min-w-0">
              <span className={cn(caps, "block")}>{label}</span>
              <span className="block text-small font-bold text-ink-900">{value}</span>
            </p>
          ))}
          <span
            role="img"
            aria-label={`${Math.round(share * 100)}% of the way`}
            className="col-span-3 mb-1.5 h-1.5 overflow-hidden rounded-full bg-sunken sm:col-span-1"
          >
            <span
              className="block h-full rounded-full bg-accent-fill"
              style={{ width: `${Math.round(share * 100)}%` }}
            />
          </span>
        </div>
      )}
    </li>
  );
}
