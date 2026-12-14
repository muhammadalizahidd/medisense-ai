/*
 * A session's result for one plan goal, kept as an ordinary recorded activity: a number in the
 * goal's own unit for a measured goal, or a goal attainment rating for the rest.
 */

/** The method that marks an activity as a goal's measured result. */
export const GOAL_MEASURE = "Goal measure";

/** The same record without one goal's entry. */
export const without = <T>(record: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export const notMeasuredReasons = [
  "Not today's focus",
  "Patient tired or unwell",
  "Ran out of time",
  "Equipment missing",
  "Other",
] as const;
export type NotMeasuredReason = (typeof notMeasuredReasons)[number];

const numericTypes = ["Numeric", "Time", "Frequency"];
const isNumber = (x: string) => x.trim() !== "" && Number.isFinite(Number(x));

/** A goal measured in numbers takes today's figure; any other goal is rated. */
export const isMeasuredGoal = (g: { type: string; baseline: string; target: string }) =>
  numericTypes.includes(g.type) && isNumber(g.baseline) && isNumber(g.target);

type Recorded = { method: string; unit: string; result: string; goalIds: string[] };

export const isMeasure = (r: Recorded) => r.method === GOAL_MEASURE && isNumber(r.result);

/** Goal id to the figure recorded in this session. */
export function measuredResults(records: Recorded[]) {
  const out: Record<string, string> = {};
  for (const r of records) if (isMeasure(r)) for (const g of r.goalIds) out[g] = r.result;
  return out;
}

/** Whether `now` moved toward the target from `before`: 1 better, -1 worse, 0 neither. */
export function resultTrend(baseline: string, target: string, before: string, now: string) {
  if (![baseline, target, before, now].every(isNumber)) return 0;
  const toward = Math.sign(Number(target) - Number(baseline));
  return Math.sign(Number(now) - Number(before)) * toward;
}

/** "3" and "/10" read as 3/10; "8" and "min" as 8 min. */
export const withUnit = (value: string, unit: string) =>
  !value ? "–" : /^[/%]/.test(unit) ? `${value}${unit}` : `${value} ${unit}`.trim();
