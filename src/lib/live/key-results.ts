/*
 * The few results a patient profile shows for an assessment: the starred ones, which are where
 * goals start, or what was recorded when nothing is starred.
 */
import type { AssessDto } from "./assess";
import { sectionItems } from "./ot-flow";

export type KeyResult = { area: string; measure: string; result: string };

export function keyResults(a: Pick<AssessDto, "ot" | "scores" | "measurements">): KeyResult[] {
  const f = a.ot;
  const rows = f
    ? f.scenarios.flatMap((id) =>
        sectionItems(id).flatMap((item) => {
          const r = f.items[item.id];
          if (!r || (!r.value && !r.help)) return [];
          const value = `${r.value} ${r.unit}`.trim();
          return [
            {
              area: item.name,
              measure: r.conditions || r.how,
              result: [value, r.help && (value ? r.help.toLowerCase() : r.help)]
                .filter(Boolean)
                .join(" · "),
              star: r.baseline,
            },
          ];
        }),
      )
    : [];
  const starred = rows.filter((r) => r.star);
  const picked = (starred.length ? starred : rows.slice(0, 6)).map(({ area, measure, result }) => ({
    area,
    measure,
    result,
  }));
  if (picked.length) return picked;
  // Older assessments kept scores and measurements rather than rated activities.
  return [
    ...a.scores.map((s) => ({
      area: s.domain || s.instrument,
      measure: s.instrument,
      result: s.score,
    })),
    ...a.measurements.map((m) => ({
      area: m.parameter,
      measure: m.method,
      result: `${m.value} ${m.unit}`.trim(),
    })),
  ].slice(0, 6);
}
