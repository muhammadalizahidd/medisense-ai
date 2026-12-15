"use client";

import { useState, type ReactNode } from "react";
import { TrendChart } from "@/components/charts/trend-chart";
import { DateInput } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { isMeasuredGoal, withUnit } from "@/lib/live/goal-results";
import { goalProgress, reviewDecisions, type ReviewedGoal } from "@/lib/live/ot-flow";
import { episodeFacts } from "@/lib/live/review-paper";
import {
  came,
  entryOf,
  reviewShare,
  reviewStanding,
  reviewedGoals,
  type ReviewStanding,
} from "@/lib/live/review-measure";
import type { PlanFullDto } from "@/lib/live/tplan";
import { dayOnly } from "../ops-bits";
import { Chip, UCard, fieldHeight } from "./bits";
import { useUnified } from "./context";
import { planDay } from "./plan-bits";

const standingTone: Record<ReviewStanding, Parameters<typeof Chip>[0]["tone"]> = {
  "Not measured": "neutral",
  Recorded: "neutral",
  Achieved: "healthy",
  "On track": "healthy",
  Slow: "watch",
  "No change": "over",
};

const chosen: Record<string, string> = {
  Achieved: "border-accent-fill bg-accent-fill text-on-accent",
  Continue: "border-accent-fill bg-accent-fill text-on-accent",
  Modify: "border-watch bg-watch text-surface",
  Stop: "border-over bg-over text-surface",
};

const label = "text-label font-bold tracking-[0.06em] text-ink-500 uppercase";

function Tile({
  title,
  look,
  children,
}: {
  title: string;
  look?: "today" | "target";
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-control border-2 px-3.5 py-2.5 focus-within:shadow-focus",
        look === "today"
          ? "border-accent-fill bg-surface"
          : look === "target"
            ? "border-transparent bg-accent-tint"
            : "border-transparent bg-sunken",
      )}
    >
      <p className={label}>{title}</p>
      <div className="mt-0.5 flex min-h-6 flex-wrap items-center gap-x-1.5 text-body font-bold text-ink-900 tabular-nums">
        {children}
      </div>
    </div>
  );
}

/** A value typed straight into a tile; it saves on leaving the box. */
function TileText({
  value,
  name,
  placeholder,
  numeric = false,
  onSave,
}: {
  value: string;
  name: string;
  placeholder: string;
  numeric?: boolean;
  onSave: (next: string) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const props = {
    "aria-label": name,
    placeholder,
    value: typed ?? value,
    onChange: (e: { currentTarget: { value: string } }) => setTyped(e.currentTarget.value),
    onBlur: () => {
      if (typed === null) return;
      const next = typed.trim();
      setTyped(null);
      if (next === value) return;
      if (numeric && next && !Number.isFinite(Number(next)))
        return toast("Enter a number", { tone: "warning" });
      onSave(next);
    },
    onKeyDown: (e: { key: string; currentTarget: HTMLElement; preventDefault: () => void }) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      e.currentTarget.blur();
    },
  };
  const look =
    "bg-transparent font-bold text-ink-900 outline-none placeholder:font-normal placeholder:text-ink-500";
  // A figure sits beside its unit; a result in words wraps, so none of it is cut off.
  return numeric ? (
    <input {...props} inputMode="decimal" className={cn(look, "w-0 min-w-10 flex-1")} />
  ) : (
    <textarea
      {...props}
      rows={1}
      // A one-line answer in a tile: no dictate or write buttons under it.
      data-no-assist=""
      className={cn(look, "field-sizing-content w-full resize-none")}
    />
  );
}

function GoalCard({ p, g, n }: { p: PlanFullDto; g: ReviewedGoal; n: number }) {
  const { review: r, editReview, sessions } = useUnified();
  const locked = Boolean(r.signed);
  const e = entryOf(r, g.id);
  const facts = episodeFacts(p, sessions);
  const measured = isMeasuredGoal(g);
  const standing = reviewStanding(g, e.measured, facts.attended, facts.planned);
  const share = reviewShare(g, e.measured);
  const version = `v${(r.snapshot?.version ?? p.version) + 1}`;
  const carrying = !r.outcome || r.outcome === "Continue plan" || r.outcome === "Revise goals";
  const save = (change: Partial<Omit<typeof e, never>>) =>
    editReview({ goal: { goalId: g.id, ...change } });
  const by = g.targetDate ? planDay(g.targetDate) : "";
  const now = e.measured ? withUnit(e.measured, g.unit) : "";
  const hint = !carrying
    ? ""
    : e.decision === "Continue"
      ? `Keep target ${withUnit(g.target, g.unit)}${by ? ` by ${by}` : ""}.${now ? ` New baseline for ${version} = ${now}.` : ""}`
      : e.decision === "Modify" && now
        ? `Baseline for ${version} = ${now}.`
        : e.decision === "Achieved"
          ? `Closed as achieved in ${version}.`
          : e.decision === "Stop"
            ? `Left out of ${version}.`
            : "";

  return (
    <li className="rounded-card border border-border p-4">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span
          aria-hidden="true"
          className="flex size-7 flex-none items-center justify-center rounded-full bg-accent-fill text-caption font-bold text-on-accent"
        >
          G{n}
        </span>
        <h4 className="min-w-0 flex-1 text-body font-bold text-ink-900">{g.title}</h4>
        <Chip tone={standingTone[standing]}>{standing}</Chip>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Tile title="Baseline">{withUnit(g.baseline, g.unit)}</Tile>
        <Tile title="Last session">{g.last || "–"}</Tile>
        <Tile title="Measured today" look="today">
          {locked ? (
            now || "Not measured"
          ) : (
            <>
              <TileText
                name={`${g.title}: measured today${g.unit ? ` in ${g.unit}` : ""}`}
                placeholder="Enter"
                numeric={measured}
                value={e.measured}
                onSave={(v) => save({ measured: v })}
              />
              {measured && g.unit && (
                <span className="flex-none font-normal text-ink-500">{g.unit}</span>
              )}
            </>
          )}
        </Tile>
        <Tile title={by ? `Target · ${by}` : "Target"} look="target">
          {withUnit(g.target, g.unit)}
        </Tile>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-caption font-bold text-ink-700">Decision</span>
        <div role="radiogroup" aria-label={`${g.title}: decision`} className="flex flex-wrap gap-2">
          {reviewDecisions.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={e.decision === d}
              disabled={locked}
              onClick={() => save({ decision: e.decision === d ? "" : d })}
              className={cn(
                "min-h-8 cursor-pointer rounded-full border px-3.5 text-small font-semibold disabled:cursor-not-allowed",
                e.decision === d
                  ? chosen[d]
                  : "border-border-strong bg-surface text-ink-900 hover:bg-sunken disabled:opacity-60",
              )}
            >
              {d}
            </button>
          ))}
        </div>
        {share !== null && (
          <span className="ml-auto text-caption text-ink-500">
            {Math.round(share * 100)}% of the way
          </span>
        )}
      </div>

      {e.decision === "Modify" && (
        <div className="mt-3 grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
          <Tile title="New wording / approach" look="today">
            {locked ? (
              e.wording || "–"
            ) : (
              <TileText
                name={`${g.title}: new wording or approach`}
                placeholder="How the goal reads now"
                value={e.wording}
                onSave={(v) => save({ wording: v })}
              />
            )}
          </Tile>
          <Tile title="New target" look="today">
            {locked ? (
              withUnit(e.target, g.unit)
            ) : (
              <>
                <TileText
                  name={`${g.title}: new target`}
                  placeholder="Same"
                  numeric={measured}
                  value={e.target}
                  onSave={(v) => save({ target: v })}
                />
                {measured && g.unit && (
                  <span className="flex-none font-normal text-ink-500">{g.unit}</span>
                )}
              </>
            )}
          </Tile>
          <Tile title="By" look="today">
            {locked ? (
              planDay(e.by) || "–"
            ) : (
              <DateInput
                aria-label={`${g.title}: new target date`}
                value={e.by}
                onChange={(x) => save({ by: x.target.value })}
              />
            )}
          </Tile>
        </div>
      )}
      {e.decision === "Stop" && (
        <div className="mt-3">
          <Tile title="Reason for stopping" look="today">
            {locked ? (
              e.wording || "–"
            ) : (
              <TileText
                name={`${g.title}: reason for stopping`}
                placeholder="Why this goal stops"
                value={e.wording}
                onSave={(v) => save({ wording: v })}
              />
            )}
          </Tile>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-500">
        {hint && <span>{hint}</span>}
        {locked ? (
          e.conditions && <span>{e.conditions}</span>
        ) : (
          <span className="min-w-60 flex-1">
            <TileText
              name={`${g.title}: conditions or what affected the result`}
              placeholder="Add what affected the result"
              value={e.conditions}
              onSave={(v) => save({ conditions: v })}
            />
          </span>
        )}
      </div>
    </li>
  );
}

const scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** The COPM re-score, kept for those who use it; the review doesn't need it. */
function CopmRescore({ goals }: { goals: ReviewedGoal[] }) {
  const { review: r, editReview } = useUnified();
  const locked = Boolean(r.signed);
  const mean = (k: "p" | "s") => {
    const xs = goals.flatMap((g) => r.rescore[g.id]?.[k] ?? []);
    return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;
  };
  const [performance, satisfaction] = [mean("p"), mean("s")];
  return (
    <details className="mt-4">
      <summary className="cursor-pointer">
        <span className={label}>Optional · COPM re-score</span>
        <span className="mt-0.5 block text-caption text-ink-500">
          {performance === null && satisfaction === null
            ? "Not scored"
            : `Performance ${performance ?? "–"} · Satisfaction ${satisfaction ?? "–"}`}
        </span>
      </summary>
      <ul className="mt-2 flex flex-col gap-2">
        {goals.map((g, i) => (
          <li key={g.id} className="flex flex-wrap items-center gap-2 text-small text-ink-900">
            <span className="min-w-0 flex-1">
              G{i + 1} {g.title}
            </span>
            {(["p", "s"] as const).map((k) => {
              const what = k === "p" ? "Performance" : "Satisfaction";
              const v = r.rescore[g.id]?.[k];
              return (
                <span key={k} className="flex items-center gap-1.5">
                  <span className="text-caption text-ink-500">{what}</span>
                  {locked ? (
                    <b>{v ?? "–"}</b>
                  ) : (
                    <Select
                      aria-label={`${g.title}: ${what.toLowerCase()} now, 1 to 10`}
                      className={cn(fieldHeight, "w-24")}
                      value={v === undefined ? "" : String(v)}
                      onChange={(x) =>
                        editReview({
                          rescore: {
                            goalId: g.id,
                            [k]: x.target.value ? Number(x.target.value) : null,
                          },
                        })
                      }
                    >
                      <option value="">–</option>
                      {scores.map((s) => (
                        <option key={s} value={String(s)}>
                          {s}
                        </option>
                      ))}
                    </Select>
                  )}
                </span>
              );
            })}
          </li>
        ))}
      </ul>
    </details>
  );
}

const gasLabel = (v: number) => (v > 0 ? `+${v}` : String(v));

/** Each goal over the sessions: its figures where it is measured, its ratings otherwise. */
function SessionBySession({ goals }: { goals: ReviewedGoal[] }) {
  const { sessions } = useUnified();
  const done = sessions.filter(came);
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-small font-semibold text-accent">
        Progress session by session
      </summary>
      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        {goals.map((g, i) => {
          const numbers = isMeasuredGoal(g) && done.some((s) => s.results[g.id]);
          const points = done
            .filter((s) => (numbers ? s.results[g.id] : s.gas[g.id] !== undefined))
            .map((s, n) => ({
              day: `${n + 1}. ${dayOnly(s.start)}`,
              value: numbers ? Number(s.results[g.id]) : (s.gas[g.id] ?? 0),
            }));
          const start = numbers ? Number(g.baseline) : -1;
          const values = [start, Number(g.target), ...points.map((x) => x.value)];
          return (
            <div key={g.id} className="min-w-0">
              <p className="mb-2 text-small font-bold text-ink-900">
                G{i + 1}. {g.title}
              </p>
              {points.length ? (
                <TrendChart
                  label={`${g.title} by session`}
                  // Goal attainment starts at -1 by definition: the level as at assessment.
                  data={[{ day: "Assessment", value: start }, ...points]}
                  xKey="day"
                  height={170}
                  domain={numbers ? [Math.min(...values), Math.max(...values)] : [-2, 2]}
                  format={numbers ? (v) => withUnit(String(v), g.unit) : gasLabel}
                  references={[
                    numbers
                      ? { y: Number(g.target), label: "Target" }
                      : { y: 0, label: "Expected" },
                  ]}
                  series={[
                    {
                      key: "value",
                      label: numbers ? "Result" : goalProgress[0],
                      colour: "var(--color-series-1)",
                    },
                  ]}
                />
              ) : (
                <p className="text-small text-ink-500">No session results.</p>
              )}
            </div>
          );
        })}
      </div>
    </details>
  );
}

/** Each goal measured again, with what happens to it next. */
export function ReMeasure({ p }: { p: PlanFullDto }) {
  const { review: r, sessions } = useUnified();
  const goals = reviewedGoals(p, r, sessions);
  const first = p.participant.split(" ")[0] ?? p.participant;
  return (
    <UCard
      id="pr-goals"
      title={
        <>
          Re-measure each goal
          <span className="ml-3 text-caption font-normal text-ink-500">
            same conditions as the baseline · with {first}
          </span>
        </>
      }
    >
      {goals.length ? (
        <ul className="flex flex-col gap-2.5">
          {goals.map((g, i) => (
            <GoalCard key={g.id} p={p} g={g} n={i + 1} />
          ))}
        </ul>
      ) : (
        <p className="text-small text-ink-500">This plan has no goals.</p>
      )}
      <CopmRescore goals={goals} />
      <SessionBySession goals={goals} />
    </UCard>
  );
}
