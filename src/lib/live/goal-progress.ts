import { withUnit } from "./goal-results";
import { goalProgress, type GasLevel } from "./ot-flow";

/** The report's "Goal Progress" table: one row per rated session, one column per plan goal. */
export type GoalProgressTable = {
  goals: string[];
  rows: { session: string; date: string; cells: string[] }[];
};

const isLevel = (v: number): v is GasLevel => Number.isInteger(v) && v >= -2 && v <= 2;

/** How a session's rating reads in the report: the plain term, then its goal attainment score. */
export function progressCell(v: number | undefined) {
  if (v === undefined || !isLevel(v)) return "–";
  return `${goalProgress[v]} (${v > 0 ? `+${v}` : v})`;
}

/**
 * Session by session, how each goal moved. Only sessions with at least one rating appear, in the
 * order they happened, numbered as they are in the plan.
 */
export function goalProgressTable(
  goals: { id: string; title: string; unit?: string }[],
  sessions: {
    start: string;
    gas: Record<string, number>;
    results?: Record<string, string>;
  }[],
  dateOf: (iso: string) => string,
): GoalProgressTable | null {
  if (!goals.length) return null;
  const ordered = [...sessions].sort((a, b) => a.start.localeCompare(b.start));
  const rows = ordered
    .map((s, i) => ({ s, n: i + 1 }))
    .filter(({ s }) => goals.some((g) => s.gas[g.id] !== undefined || s.results?.[g.id]))
    .map(({ s, n }) => ({
      session: `Session ${n}`,
      date: dateOf(s.start),
      cells: goals.map((g) => {
        const measured = s.results?.[g.id];
        return measured ? withUnit(measured, g.unit ?? "") : progressCell(s.gas[g.id]);
      }),
    }));
  return rows.length ? { goals: goals.map((g) => g.title), rows } : null;
}
