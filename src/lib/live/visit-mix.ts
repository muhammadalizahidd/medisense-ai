/**
 * What a set of visits was made of: settings (home, telehealth, school…), therapies and visit
 * types, most common first. Shown with every visit report so the mix is visible at a glance.
 */
export type VisitMix = { label: string; items: { label: string; count: number }[] }[];

export type MixRow = { setting: string; discipline: string; purpose: string };

function tally(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function visitMix(rows: MixRow[]): VisitMix {
  if (rows.length === 0) return [];
  const purposes = rows.map((r) => r.purpose).filter((p) => p && p !== "Not recorded");
  return [
    { label: "Setting", items: tally(rows.map((r) => r.setting)) },
    { label: "Therapy", items: tally(rows.map((r) => r.discipline || "Not recorded")) },
    // Older visits have no purpose; the group shows only when some are recorded.
    ...(purposes.length
      ? [
          {
            label: "Visit type",
            items: tally(
              rows.map((r) =>
                r.purpose && r.purpose !== "Not recorded" ? r.purpose : "Not recorded",
              ),
            ),
          },
        ]
      : []),
  ];
}

/** "Home 39, Telehealth 23" for a sentence. */
export const mixSentence = (mix: VisitMix) =>
  mix
    .filter((g) => g.label !== "Visit type")
    .map(
      (g) =>
        `${g.label === "Setting" ? "Where" : g.label}: ${g.items.map((i) => `${i.label} ${i.count}`).join(", ")}.`,
    )
    .join(" ");
