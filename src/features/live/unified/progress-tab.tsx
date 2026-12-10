"use client";

import { useState } from "react";
import { RuleMark, Signature } from "@/components/ai/provenance";
import { TrendChart } from "@/components/charts/trend-chart";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-picker";
import { Tag } from "@/components/ui/tag";
import { reviewOutcomes } from "@/lib/live/ot-flow";
import { dayOnly, when } from "../ops-bits";
import { Lab, Pills, SaveText, Scale, Tick, UCard, goodNote, note } from "./bits";
import { useUnified } from "./context";

const gasLabel = (v: number) => (v > 0 ? `+${v}` : String(v));
const done = (s: { attendance: string }) =>
  ["Completed", "Partially Completed"].includes(s.attendance);

export function ProgressTab() {
  const { a, f, plan, sessions, act, go } = useUnified();
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  if (!plan || !["Active", "Under Review", "Completed"].includes(plan.state))
    return (
      <p className={note}>
        Progress shows once the treatment plan is signed and sessions start.{" "}
        <button
          type="button"
          className="cursor-pointer font-semibold text-accent hover:underline"
          onClick={() => go("plan")}
        >
          Go to the plan
        </button>
      </p>
    );
  const goals = plan.goals.filter((g) => !["Discontinued", "Revised"].includes(g.state));
  const attended = sessions.filter(done);
  const missed = sessions.filter((s) => s.attendance === "No Show").length;
  const r = f.review;
  const signed = r.signed;
  const latest = (gid: string) => {
    const rated = attended.filter((s) => s.gas[gid] !== undefined);
    return rated.length ? (rated.at(-1)?.gas[gid] ?? null) : null;
  };
  const onTrack = goals.filter((g) => (latest(g.id) ?? -2) >= 0).length;
  const needRescore =
    r.outcome === "Discharge" ? goals.filter((g) => r.rescore[g.id]?.p === undefined) : [];
  const blockers = [
    !r.outcome && "Choose the outcome",
    needRescore.length > 0 && "Re-score COPM for every goal before discharge",
    !r.confirm && "Tick the confirmation",
  ].filter((x): x is string => Boolean(x));
  return (
    <div className="flex flex-col gap-4">
      <UCard
        title={
          <span className="flex items-center gap-2">
            Summary <RuleMark>Automation</RuleMark>
          </span>
        }
        sub="Counted from the session records. Not a clinical judgement."
      >
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ["Sessions done", `${attended.length} of ${plan.ot.sessions ?? sessions.length}`],
            ["Did not attend", String(missed)],
            ["Goals at or above expected", `${onTrack} of ${goals.length}`],
            [
              "Recorded sessions",
              String(sessions.filter((s) => s.recording === "Available").length),
            ],
          ].map(([k, v]) => (
            <div key={k} className="rounded-control border border-border p-3">
              <p className="text-caption text-ink-500">{k}</p>
              <p className="type-display text-h2 text-ink-900 tabular-nums">{v}</p>
            </div>
          ))}
        </div>
      </UCard>

      {goals.map((g, i) => {
        const points = attended
          .filter((s) => s.gas[g.id] !== undefined)
          .map((s, n) => ({ day: `${n + 1}. ${dayOnly(s.start)}`, value: s.gas[g.id] ?? 0 }));
        // Goal attainment starts at -1 by definition: the level as at assessment.
        const data = [{ day: "Assessment", value: -1 }, ...points];
        const last = latest(g.id);
        return (
          <UCard
            key={g.id}
            title={`${i + 1}. ${g.title}`}
            sub={`Baseline ${g.baseline || "–"}${g.unit} · target ${g.target || "–"}${g.unit}${g.timeframe ? ` within ${g.timeframe}` : ""}`}
            action={
              last !== null && (
                <Tag tone={last >= 0 ? "healthy" : "watch"}>Latest {gasLabel(last)}</Tag>
              )
            }
          >
            {points.length ? (
              <TrendChart
                label={`${g.title} goal attainment by session`}
                data={data}
                xKey="day"
                height={180}
                domain={[-2, 2]}
                format={gasLabel}
                references={[{ y: 0, label: "Expected" }]}
                series={[
                  { key: "value", label: "Goal attainment", colour: "var(--color-series-1)" },
                ]}
              />
            ) : (
              <p className="text-small text-ink-500">No ratings yet. Rate goals in each session.</p>
            )}
            {last !== null && g.gas[String(last) as keyof typeof g.gas] && (
              <p className="mt-2 text-small text-ink-700">
                Now: {g.gas[String(last) as keyof typeof g.gas]}
              </p>
            )}
          </UCard>
        );
      })}

      <UCard
        id="pr-review"
        title="Review"
        sub="Re-score with the patient, then choose what happens next."
      >
        {signed ? (
          <div className="flex flex-col gap-3">
            <Signature
              name={signed.by}
              role={a.discipline}
              when={when(signed.at)}
              label="Review signed"
            />
            <p className={goodNote}>
              Outcome: {r.outcome}. The plan was updated with the new scores.
            </p>
          </div>
        ) : (
          <>
            <Lab>COPM re-score</Lab>
            <div className="flex flex-col gap-3">
              {goals.map((g) => (
                <div key={g.id} className="rounded-control border border-border p-3">
                  <p className="mb-2 text-small font-semibold text-ink-900">
                    {g.title}{" "}
                    <span className="font-normal text-ink-500">· baseline {g.baseline || "–"}</span>
                  </p>
                  {(["p", "s"] as const).map((k) => (
                    <div
                      key={k}
                      className="mb-2 grid items-center gap-2 last:mb-0 md:grid-cols-[110px_1fr]"
                    >
                      <span className="text-caption text-ink-700">
                        {k === "p" ? "Performance" : "Satisfaction"}
                      </span>
                      <Scale
                        label={`${g.title} ${k === "p" ? "performance" : "satisfaction"} now`}
                        values={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
                        value={r.rescore[g.id]?.[k] ?? null}
                        onChange={(v) =>
                          act({ type: "ot-review", rescore: { goalId: g.id, [k]: v } }, "Saved")
                        }
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <Lab>Comments</Lab>
            <SaveText
              label="Review comments"
              rows={3}
              value={r.comments}
              onSave={(t) => act({ type: "ot-review", comments: t }, "Saved")}
            />
            <Lab>Outcome</Lab>
            <Pills
              label="Outcome"
              options={reviewOutcomes}
              value={r.outcome}
              onChange={(v) => act({ type: "ot-review", outcome: v as string }, "Saved")}
            />
            {r.outcome === "Continue plan" && (
              <div className="mt-3 max-w-xs">
                <Lab aside="optional, 8 weeks if left empty">Next review</Lab>
                <DateInput
                  aria-label="Next review"
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                />
              </div>
            )}
            <div className="mt-3">
              <Tick
                on={r.confirm}
                onChange={(v) => act({ type: "ot-review", confirm: v }, "Saved")}
              >
                I reviewed the scores and session records with the patient.
              </Tick>
            </div>
            {blockers.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1 text-small text-ink-900">
                {blockers.map((b) => (
                  <li key={b} className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-watch-dot" /> {b}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex justify-end">
              <Button
                disabled={blockers.length > 0 || busy}
                onClick={async () => {
                  setBusy(true);
                  await act({ type: "ot-review-sign", nextReviewDate: next }, "Review signed");
                  setBusy(false);
                }}
              >
                Sign review
              </Button>
            </div>
          </>
        )}
      </UCard>
    </div>
  );
}
