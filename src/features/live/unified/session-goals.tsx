"use client";

import { ArrowRight, Triangle } from "lucide-react";
import { useContext, useState, type ReactNode } from "react";
import { AiOnly, useAiText } from "@/components/ai/ai-switch";
import { AiDraft } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/live/client";
import {
  GOAL_MEASURE,
  isMeasure,
  isMeasuredGoal,
  notMeasuredReasons,
  resultTrend,
  withUnit,
} from "@/lib/live/goal-results";
import { gasLevels, goalProgress, type GasLevel } from "@/lib/live/ot-flow";
import type { SessionFull } from "@/lib/live/sessions";
import { GAS_UNIT, type GoalDto } from "@/lib/live/tplan";
import { Lab, Pills, note } from "./bits";
import {
  Panel,
  SessionPlan,
  isSigned,
  liveGoals,
  type PostFn,
  type StepId,
} from "./session-shared";

export function levelOf(s: SessionFull, goalId: string) {
  const rec = s.interventions.find((x) => x.unit === GAS_UNIT && x.goalIds.includes(goalId));
  return rec && /^-?[0-2]$/.test(rec.result) ? (Number(rec.result) as GasLevel) : null;
}

const measureOf = (s: SessionFull, goalId: string) =>
  s.interventions.find((x) => isMeasure(x) && x.goalIds.includes(goalId));

/** A goal has its answer when it was measured, rated or given a reason. */
export const answered = (s: SessionFull, goalId: string) =>
  Boolean(measureOf(s, goalId)) || levelOf(s, goalId) !== null || Boolean(s.notMeasured[goalId]);

const recordFor = (g: GoalDto) => ({
  goalIds: [g.id],
  minutes: null,
  dose: { sets: "", reps: "", duration: "", resistance: "" },
  support: "",
  source: "Observed",
  adverse: "No",
  adverseDetail: "",
});

/** Saves how one goal moved this session, replacing an earlier rating of the same goal. */
const rateGoal = (s: SessionFull, post: PostFn, g: GoalDto, n: GasLevel) => {
  const rec = s.interventions.find((x) => x.unit === GAS_UNIT && x.goalIds.includes(g.id));
  return post(
    {
      type: "intervention",
      intervention: {
        ...recordFor(g),
        // A rating made offline has a placeholder id until the server gives it a real one.
        id: rec?.id.startsWith("local-") ? undefined : rec?.id,
        activity: `Goal attainment: ${g.title}`.slice(0, 160),
        resultType: "Ordinal",
        result: String(n),
        unit: GAS_UNIT,
        method: "Goal attainment scaling",
        response: n >= 0 ? "Improved" : n === -1 ? "No Change" : "Limited",
        narrative: g.gas[String(n) as keyof typeof g.gas] || goalProgress[n],
      },
    },
    "Goal rated",
  );
};

/** Saves today's figure for a measured goal, in the goal's own unit. */
const measureGoal = (s: SessionFull, post: PostFn, g: GoalDto, value: string, before: string) => {
  const rec = measureOf(s, g.id);
  const trend = resultTrend(g.baseline, g.target, before, value);
  return post(
    {
      type: "intervention",
      intervention: {
        ...recordFor(g),
        id: rec?.id.startsWith("local-") ? undefined : rec?.id,
        activity: `Goal result: ${g.title}`.slice(0, 160),
        resultType: "Numeric",
        result: value,
        unit: g.unit,
        method: GOAL_MEASURE,
        response: trend > 0 ? "Improved" : trend < 0 ? "Declined" : "No Change",
        narrative: "",
      },
    },
    "Result saved",
  );
};

const clearGoal = (post: PostFn, goalId: string, reason: string) =>
  post({ type: "not-measured", goalId, reason }, "");

function Tile({
  label,
  children,
  look,
}: {
  label: string;
  children: ReactNode;
  look?: "today" | "target";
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
      <p className="text-label font-bold tracking-[0.06em] text-ink-500 uppercase">{label}</p>
      <div className="mt-0.5 flex min-h-6 flex-wrap items-center gap-x-1.5 text-body font-bold text-ink-900 tabular-nums">
        {children}
      </div>
    </div>
  );
}

function Trend({ by }: { by: number }) {
  if (!by) return null;
  return (
    <Triangle
      role="img"
      aria-label={by > 0 ? "Better than last time" : "Worse than last time"}
      className={cn("size-3 flex-none fill-current", by < 0 && "rotate-180")}
    />
  );
}

function GoalCard({ s, g, n, post }: { s: SessionFull; g: GoalDto; n: number; post: PostFn }) {
  const plan = useContext(SessionPlan);
  const locked = isSigned(s) || !s.canEdit;
  const measured = isMeasuredGoal(g);
  const [typed, setTyped] = useState<string | null>(null);
  const earlier = plan.sessions
    .filter((x) => x.id !== s.id && x.start < s.start)
    .sort((x, y) => x.start.localeCompare(y.start));
  const lastResult = earlier
    .map((x) => x.results[g.id])
    .filter((x) => x !== undefined)
    .at(-1);
  const lastRating = gasLevels.find(
    (l) =>
      l ===
      earlier
        .map((x) => x.gas[g.id])
        .filter((x) => x !== undefined)
        .at(-1),
  );
  const rating = levelOf(s, g.id);
  const value = measureOf(s, g.id)?.result ?? "";
  const reason = s.notMeasured[g.id] ?? "";
  const before = lastResult ?? g.baseline;
  // A goal rated before it was measured in numbers keeps showing that rating.
  const has = measured ? value !== "" || rating !== null : rating !== null;

  const commit = () => {
    if (typed === null) return;
    const next = typed.trim();
    setTyped(null);
    if (next === value) return;
    if (next === "") void clearGoal(post, g.id, "");
    else if (Number.isFinite(Number(next))) void measureGoal(s, post, g, next, before);
    else toast("Enter a number", { tone: "warning" });
  };

  return (
    <li className="rounded-card border border-border p-5 max-sm:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span
          aria-hidden="true"
          className="flex size-8 flex-none items-center justify-center rounded-full bg-accent-fill text-caption font-bold text-on-accent"
        >
          G{n}
        </span>
        <h4 className="min-w-40 flex-1 text-section font-bold text-ink-900">{g.title}</h4>
        {g.context && <span className="text-caption text-ink-500">{g.context}</span>}
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Tile label="Baseline">{withUnit(g.baseline, g.unit)}</Tile>
        <Tile label="Last session">
          {measured
            ? withUnit(lastResult ?? "", g.unit)
            : lastRating === undefined
              ? "–"
              : goalProgress[lastRating]}
        </Tile>
        <Tile look="today" label="Today">
          {measured && !locked ? (
            <>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                aria-label={`${g.title}: today's result${g.unit ? ` in ${g.unit}` : ""}`}
                placeholder={reason ? "Not measured" : "Enter"}
                style={{ width: `${(typed ?? value).length ? (typed ?? value).length + 2 : 13}ch` }}
                className="max-w-full min-w-6 flex-none bg-transparent font-bold text-ink-900 outline-none placeholder:font-normal placeholder:text-ink-500"
                value={typed ?? value}
                onChange={(e) => setTyped(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
              {value !== "" && g.unit && (
                <span className="flex-none font-normal text-ink-500">{g.unit}</span>
              )}
              <Trend by={resultTrend(g.baseline, g.target, before, value)} />
            </>
          ) : measured && value !== "" ? (
            <>
              {withUnit(value, g.unit)}
              <Trend by={resultTrend(g.baseline, g.target, before, value)} />
            </>
          ) : rating !== null ? (
            <>
              {goalProgress[rating]}
              <Trend by={lastRating === undefined ? 0 : Math.sign(rating - lastRating)} />
            </>
          ) : (
            "Not measured"
          )}
        </Tile>
        <Tile look="target" label="Target">
          {withUnit(g.target, g.unit)}
        </Tile>
      </div>
      {!measured && (
        <>
          <Lab>Today&apos;s rating</Lab>
          <Pills
            label={`${g.title} progress`}
            options={gasLevels.map((l) => goalProgress[l])}
            value={rating === null ? "" : goalProgress[rating]}
            disabled={locked}
            onChange={(t) => {
              const level = gasLevels.find((l) => goalProgress[l] === t);
              if (level !== undefined) void rateGoal(s, post, g, level);
              else void clearGoal(post, g.id, "");
            }}
          />
        </>
      )}
      {!has && (
        <>
          <Lab>Not measured today because</Lab>
          <Pills
            accent
            label={`${g.title}: not measured because`}
            options={notMeasuredReasons}
            value={reason}
            disabled={locked}
            onChange={(v) => void clearGoal(post, g.id, v as string)}
          />
        </>
      )}
    </li>
  );
}

/**
 * Today's result for each plan goal, beside where it started, where it was last and where it is
 * heading. The therapist records every one; signing writes them into the plan's progress.
 */
export function GoalsStep({
  s,
  text,
  post,
  go,
}: {
  s: SessionFull;
  text: string;
  post: PostFn;
  go: (n: StepId | null) => void;
}) {
  const plan = useContext(SessionPlan);
  const goals = liveGoals(plan.goals);
  return (
    <Panel
      title="How did each goal go?"
      sub="Measure the same way as the baseline. Enter today's result, or a reason if not measured."
      hint={
        isSigned(s)
          ? "Signed. The results are in the plan’s progress."
          : goals.length
            ? "Results feed the plan’s progress when you sign."
            : undefined
      }
      actions={
        <Button variant="primary" onClick={() => go("note")}>
          Next: Note <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      }
    >
      <GoalSuggestions s={s} text={text} post={post} />
      {goals.length ? (
        <ol className="flex flex-col gap-3">
          {goals.map((g, i) => (
            <GoalCard key={g.id} s={s} g={g} n={i + 1} post={post} />
          ))}
        </ol>
      ) : (
        <p className={note}>
          No treatment plan goals to measure for this visit. Write and sign the note next.
        </p>
      )}
    </Panel>
  );
}

type Suggestion = { goalId: string; level: GasLevel | null; reason: string };

/** AI can read the note and suggest a rating per rated goal. It sets nothing until "Use". */
export function GoalSuggestions({ s, text, post }: { s: SessionFull; text: string; post: PostFn }) {
  const plan = useContext(SessionPlan);
  const aiText = useAiText();
  const [ai, setAi] = useState<Suggestion[] | null>(null);
  const [thinking, setThinking] = useState(false);
  // Measured goals take a figure the therapist saw; only rated ones can be suggested.
  const goals = liveGoals(plan.goals);
  const rated = goals.filter((g) => !isMeasuredGoal(g));
  const locked = isSigned(s) || !s.canEdit;
  const suggest = async () => {
    setThinking(true);
    try {
      const res = await api<{ suggestions: Suggestion[] }>(
        `/api/care/sessions/${s.id}/goal-progress`,
        { method: "POST", body: { text } },
      );
      setAi(res.suggestions);
    } catch (e) {
      toast("No suggestion", { tone: "error", detail: e instanceof Error ? e.message : "" });
    }
    setThinking(false);
  };
  if (locked || !rated.length || (text.trim().length < 10 && !ai)) return null;
  return (
    <div className="mb-5 flex flex-col gap-3">
      <AiOnly>
        <div>
          <Button size="sm" variant="soft" disabled={thinking} onClick={suggest}>
            {aiText("Suggest goal ratings from the note")}
          </Button>
        </div>
      </AiOnly>
      {(thinking || ai) && (
        <AiDraft
          label="AI goal progress"
          suggestionsOnly
          generating={thinking}
          meta="From your note. Pick each rating yourself."
        >
          {ai && (
            <ul className="flex flex-col gap-2 text-small text-ink-900">
              {goals.map((g, i) => {
                const x = ai.find((y) => y.goalId === g.id);
                if (!x || isMeasuredGoal(g)) return null;
                return (
                  <li key={g.id} className="flex flex-wrap items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <strong className="font-semibold">
                        G{i + 1}. {x.level === null ? "Not in the note" : goalProgress[x.level]}
                      </strong>{" "}
                      <span className="text-ink-700">{x.reason}</span>
                    </span>
                    {x.level !== null && levelOf(s, g.id) !== x.level && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => x.level !== null && void rateGoal(s, post, g, x.level)}
                      >
                        Use
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </AiDraft>
      )}
    </div>
  );
}
