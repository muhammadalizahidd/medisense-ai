/*
 * The re-measure at a review, as plain arithmetic and record keeping. Nothing here judges a goal:
 * the therapist picks the decision, and these rules only say what is still missing before signing.
 */
import { isMeasuredGoal, withUnit } from "./goal-results";
import { goalShare, goalStanding } from "./goal-standing";
import {
  blankReviewGoal,
  goalProgress,
  type GasLevel,
  type OtFlow,
  type ReviewedGoal,
} from "./ot-flow";
import type { PlanFullDto, PlanSessionRow } from "./tplan";

type Review = OtFlow["review"];

export const came = (s: PlanSessionRow) =>
  ["Completed", "Partially Completed"].includes(s.attendance);

const isLevel = (v: number): v is GasLevel => v in goalProgress;

/** The latest session's result for a goal: its figure, or the rating in words. */
export function lastResult(
  g: { id: string; unit: string },
  sessions: Pick<PlanSessionRow, "results" | "gas" | "attendance">[],
) {
  for (let i = sessions.length - 1; i >= 0; i -= 1) {
    const s = sessions[i];
    if (!s) continue;
    const measured = s.results[g.id];
    if (measured) return withUnit(measured, g.unit);
    const gas = s.gas[g.id];
    if (gas !== undefined && isLevel(gas)) return goalProgress[gas];
  }
  return "";
}

/** The goals the review is about: as signed, or the plan's live goals while it is open. */
export function reviewedGoals(
  p: PlanFullDto,
  r: Review,
  sessions: PlanSessionRow[],
): ReviewedGoal[] {
  if (r.snapshot) return r.snapshot.goals;
  return p.goals
    .filter((g) => !["Discontinued", "Revised"].includes(g.state))
    .map((g) => ({
      id: g.id,
      title: g.title,
      unit: g.unit,
      type: g.type,
      baseline: g.baseline,
      target: g.target,
      targetDate: g.targetDate,
      last: lastResult(g, sessions),
    }));
}

export const entryOf = (r: Review, goalId: string) => r.goals?.[goalId] ?? blankReviewGoal;

const num = (x: string) => (x.trim() !== "" && Number.isFinite(Number(x)) ? Number(x) : null);

/** Share of the way from baseline to target, for a goal measured in numbers. */
export function reviewShare(g: ReviewedGoal, measured: string) {
  const [a, b, v] = [num(g.baseline), num(g.target), num(measured)];
  if (!isMeasuredGoal(g) || a === null || b === null || v === null) return null;
  return goalShare(a, b, v);
}

export type ReviewStanding =
  "Not measured" | "Recorded" | "Achieved" | "On track" | "Slow" | "No change";

export function reviewStanding(
  g: ReviewedGoal,
  measured: string,
  attended: number,
  planned: number,
): ReviewStanding {
  if (!measured.trim()) return "Not measured";
  const share = reviewShare(g, measured);
  if (share === null) return "Recorded";
  if (share === 0) return "No change";
  const standing = goalStanding({
    baseline: Number(g.baseline),
    target: Number(g.target),
    latest: Number(measured),
    attended,
    planned,
  });
  return standing === "Not measured yet" ? "Not measured" : standing;
}

/** What the report's Status column says: the therapist's decision first, then the arithmetic. */
export function statusText(g: ReviewedGoal, r: Review, attended: number, planned: number) {
  const e = entryOf(r, g.id);
  if (e.decision === "Achieved") return "Achieved";
  if (e.decision === "Stop") return "Stopped";
  const standing = reviewStanding(g, e.measured, attended, planned);
  const share = reviewShare(g, e.measured);
  return standing === "On track" && share !== null
    ? `On track (${Math.round(share * 100)}%)`
    : standing;
}

export type Gap = { name: string; ok: boolean; anchor: string };

/**
 * What a review needs before it can be signed. The screen lists these and the server refuses a
 * signature on the same ones.
 */
export function signingChecks(
  r: Review,
  goals: ReviewedGoal[],
  o: { unsigned: number; leaving: string; person: string },
): Gap[] {
  const entries = goals.map((g) => entryOf(r, g.id));
  const unmeasured = entries.filter(
    (e) => !e.measured.trim() && !(e.decision === "Stop" && e.wording.trim()),
  ).length;
  const undecided = entries.filter(
    (e) => !e.decision || (e.decision === "Modify" && !e.wording.trim() && !e.target.trim()),
  ).length;
  const leaving = r.outcome === "Discharge";
  const count = `${goals.length} goal${goals.length === 1 ? "" : "s"}`;
  return [
    ...(o.unsigned
      ? [
          {
            name: `${o.unsigned} session note${o.unsigned === 1 ? "" : "s"} to sign`,
            ok: false,
            anchor: "pr-home",
          },
        ]
      : []),
    { name: `All ${count} re-measured`, ok: !unmeasured, anchor: "pr-goals" },
    { name: "A decision for each goal", ok: goals.length > 0 && !undecided, anchor: "pr-goals" },
    {
      name: leaving ? "Outcome and reason" : "Outcome chosen",
      ok: Boolean(r.outcome) && (!leaving || Boolean(o.leaving)),
      anchor: "pr-review",
    },
    { name: `Reviewed with ${o.person}`, ok: r.confirm, anchor: "pr-sign" },
  ];
}

/** Whether carrying on needs a new plan version, or the same plan with a new review date. */
export const needsNewVersion = (r: Review, goals: ReviewedGoal[]) =>
  r.outcome === "Revise goals" ||
  goals.some((g) => ["Achieved", "Modify", "Stop"].includes(entryOf(r, g.id).decision));

/** The report has its own signature; reviews signed before that count the review's. */
export const reportSignature = (r: Review) =>
  r.reportSigned === undefined ? r.signed : r.reportSigned;

export function outcomeTitle(outcome: string, version: number) {
  if (outcome === "Continue plan") return `Continue therapy (plan v${version + 1})`;
  if (outcome === "Revise goals") return "Revise the goals";
  if (outcome === "Reassess first") return "Reassess before going on";
  if (outcome === "Refer on") return "Refer to another service";
  if (outcome === "Discharge") return "Discharge";
  return "";
}

/** Hours of sessions actually attended. */
export const hoursDelivered = (sessions: PlanSessionRow[]) =>
  sessions
    .filter(came)
    .reduce((n, s) => n + (Date.parse(s.end) - Date.parse(s.start)) / 3_600_000, 0);

/** Recorded goal results against how many the attended sessions could have held. */
export function resultsRecorded(goals: { id: string }[], sessions: PlanSessionRow[]) {
  const done = sessions.filter(came);
  const recorded = done.reduce(
    (n, s) => n + goals.filter((g) => s.results[g.id] || s.gas[g.id] !== undefined).length,
    0,
  );
  return { recorded, possible: done.length * goals.length, sessions: done.length };
}

/** The home program answer recorded most often, the latest winning a tie. */
export function homeProgramTally(sessions: PlanSessionRow[]) {
  const answers = sessions.filter(came).flatMap((s) => (s.home ? [s.home] : []));
  const score = (x: string) => answers.filter((y) => y === x).length;
  const best = answers.toReversed().sort((a, b) => score(b) - score(a))[0] ?? "";
  return { answer: best, sessions: answers.length };
}
