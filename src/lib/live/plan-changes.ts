import type { GoalDto, InterventionDto, PlanOtDto } from "./tplan";

export type PlanVersionContent = {
  goals: Pick<GoalDto, "id" | "title" | "target" | "unit" | "targetDate" | "state">[];
  interventions: Pick<InterventionDto, "name">[];
  ot: Pick<PlanOtDto, "sessions" | "minutes" | "interval">;
};

export type PlanChange = {
  kind: "added" | "stopped" | "reworded" | "target" | "date" | "sessions" | "interventions";
  /** The goal the change belongs to; null for a change to the plan as a whole. */
  goalId: string | null;
  before: string;
  after: string;
};

const ended = (state: GoalDto["state"]) => state === "Discontinued" || state === "Not Achieved";

const withUnit = (value: string, unit: string) => [value, unit].filter(Boolean).join(" ");

const sessionLine = ({ sessions, minutes, interval }: PlanVersionContent["ot"]) =>
  [sessions && `${sessions} sessions`, minutes && `${minutes} min`, interval]
    .filter(Boolean)
    .join(" · ");

const interventionLine = (list: PlanVersionContent["interventions"]) =>
  list
    .map((i) => i.name)
    .sort()
    .join(", ");

/** What is different in the next version of a plan, goal by goal. */
export function planChanges(previous: PlanVersionContent, next: PlanVersionContent) {
  const changes: PlanChange[] = [];
  const after = new Map(next.goals.map((g) => [g.id, g]));
  for (const goal of previous.goals) {
    const now = after.get(goal.id);
    if (!now || (ended(now.state) && !ended(goal.state))) {
      changes.push({ kind: "stopped", goalId: goal.id, before: goal.title, after: "" });
      continue;
    }
    if (now.title !== goal.title) {
      changes.push({ kind: "reworded", goalId: goal.id, before: goal.title, after: now.title });
    }
    const target = withUnit(goal.target, goal.unit);
    const newTarget = withUnit(now.target, now.unit);
    if (target !== newTarget) {
      changes.push({ kind: "target", goalId: goal.id, before: target, after: newTarget });
    }
    if (now.targetDate !== goal.targetDate) {
      changes.push({
        kind: "date",
        goalId: goal.id,
        before: goal.targetDate,
        after: now.targetDate,
      });
    }
  }
  const known = new Set(previous.goals.map((g) => g.id));
  for (const goal of next.goals.filter((g) => !known.has(g.id))) {
    changes.push({ kind: "added", goalId: goal.id, before: "", after: goal.title });
  }
  if (sessionLine(previous.ot) !== sessionLine(next.ot)) {
    changes.push({
      kind: "sessions",
      goalId: null,
      before: sessionLine(previous.ot),
      after: sessionLine(next.ot),
    });
  }
  if (interventionLine(previous.interventions) !== interventionLine(next.interventions)) {
    changes.push({
      kind: "interventions",
      goalId: null,
      before: interventionLine(previous.interventions),
      after: interventionLine(next.interventions),
    });
  }
  return changes;
}
