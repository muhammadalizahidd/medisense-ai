import { measuredResults, withUnit } from "./goal-results";
import { goalProgress, gasLevels } from "./ot-flow";
import type { SessionFull } from "./sessions";
import { GAS_UNIT, type GoalDto } from "./tplan";

/**
 * What was ticked and measured in a session, as plain sentences. It is what an AI draft is written
 * from, and the note itself when AI is off.
 */
export function tickSummary(s: SessionFull, goals: GoalDto[]) {
  const first = s.participant.split(" ")[0] ?? s.participant;
  const measured = measuredResults(s.interventions);
  const results = goals.map((g) => {
    const value = measured[g.id];
    if (value !== undefined)
      return `${g.title}: ${withUnit(value, g.unit)} (baseline ${withUnit(g.baseline, g.unit)}, target ${withUnit(g.target, g.unit)}).`;
    const rated = s.interventions.find((x) => x.unit === GAS_UNIT && x.goalIds.includes(g.id));
    const level = gasLevels.find((l) => String(l) === rated?.result);
    if (level !== undefined) return `${g.title}: ${goalProgress[level].toLowerCase()}.`;
    const why = s.notMeasured[g.id];
    return why ? `${g.title}: not measured (${why.toLowerCase()}).` : "";
  });
  const { done, response, homeProgram, safetyToday } = s.wrap;
  return [
    done.length ? `Worked on ${done.join(", ").toLowerCase()}.` : "",
    response ? `${first} ${response.toLowerCase()}.` : "",
    ...results,
    homeProgram ? `Home program: ${homeProgram.toLowerCase()}.` : "",
    safetyToday
      ? safetyToday === "None"
        ? "No safety issues."
        : `${safetyToday} during the session.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}
