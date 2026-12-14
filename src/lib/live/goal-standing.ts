export type GoalStanding = "Not measured yet" | "Achieved" | "On track" | "Slow";

type Input = {
  baseline: number;
  target: number;
  /** The last result recorded after the baseline; null when there is none. */
  latest: number | null;
  attended: number;
  planned: number;
};

/** Share of the way from baseline to target, 0 to 1, whichever way the goal runs. */
export function goalShare(baseline: number, target: number, latest: number) {
  if (target === baseline) return latest === target ? 1 : 0;
  return Math.min(1, Math.max(0, (latest - baseline) / (target - baseline)));
}

/** A rule, not AI: progress toward the target against the share of sessions already held. */
export function goalStanding(o: Input): GoalStanding {
  if (o.latest === null) return "Not measured yet";
  const share = goalShare(o.baseline, o.target, o.latest);
  if (share >= 1) return "Achieved";
  const held = o.planned > 0 ? Math.min(1, o.attended / o.planned) : 0;
  return share >= held ? "On track" : "Slow";
}
