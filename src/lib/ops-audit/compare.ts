import { placeLabel, type Place } from "./daily";
import type { OperationalReport, OpsModule, OpsStaffChange, OpsTotals } from "./operational";

/*
 * The comparison between the two periods, worked out once so the page, the Compare window and the
 * PDF all count the same figures the same way.
 */

/** Where a figure comes from, so each screen can give it its own icon. */
export type FigureLook =
  | { kind: "total"; key: keyof OpsTotals }
  | { kind: "place"; place: Place }
  | { kind: "purpose"; missing: boolean }
  | { kind: "therapy" }
  | { kind: "module"; id: OpsModule["id"] };

export type Figure = {
  key: string;
  label: string;
  before: number;
  after: number;
  upIsBad?: boolean;
  money?: boolean;
  look: FigureLook;
};

export type FigureGroup = { title?: string; module?: OpsModule["id"]; items: Figure[] };

export type Verdict = "good" | "bad" | "same";

export const TOTAL_LABEL: Record<keyof OpsTotals, string> = {
  visits: "Visits planned",
  done: "Sessions done",
  cancelled: "Cancelled",
  didNotAttend: "Did not attend",
  booked: "Still booked",
  home: "Home visits",
  school: "School visits",
  telehealth: "Telehealth",
  otherPlaces: "Other places",
  newPatients: "New patients",
  patientsSeen: "Patients seen",
  therapistsWorking: "Therapists working",
  notesSigned: "Notes signed",
};

const UP_IS_BAD = new Set<keyof OpsTotals>(["cancelled", "didNotAttend"]);

export const verdictOf = (before: number, after: number, upIsBad?: boolean): Verdict => {
  const d = after - before;
  return d === 0 ? "same" : d > 0 !== Boolean(upIsBad) ? "good" : "bad";
};

/** "+3", "−2" or "Same". */
export const changeText = (before: number, after: number) => {
  const d = after - before;
  return d === 0 ? "Same" : `${d > 0 ? "+" : "−"}${Math.abs(d)}`;
};

export type Comparison = {
  visits: FigureGroup[];
  patients: FigureGroup[];
  sessions: FigureGroup[];
  assessments: FigureGroup[];
  rest: FigureGroup[];
  all: Figure[];
};

export function comparison(r: OperationalReport): Comparison {
  const total = (key: keyof OpsTotals): Figure => ({
    key,
    label: TOTAL_LABEL[key],
    before: r.then[key],
    after: r.now[key],
    upIsBad: UP_IS_BAD.has(key),
    look: { kind: "total", key },
  });
  const fromModule = (id: OpsModule["id"], rename: Record<string, string> = {}): Figure[] =>
    (r.system.find((m) => m.id === id)?.metrics ?? []).map((x) => ({
      key: `${id}:${x.label}`,
      label: rename[x.label] ?? x.label,
      before: x.then,
      after: x.now,
      upIsBad: x.upIsBad,
      money: x.money,
      look: { kind: "module", id },
    }));

  const visits: FigureGroup[] = [
    { items: [total("visits"), total("cancelled"), total("didNotAttend")] },
    {
      title: "Where",
      items: r.places.map((p) => ({
        key: p.place,
        label: placeLabel[p.place],
        before: p.before,
        after: p.visits,
        look: { kind: "place", place: p.place },
      })),
    },
    {
      title: "What for",
      items: r.purposes.map((p) => ({
        key: `purpose:${p.purpose}`,
        label: p.purpose === "Not given" ? "Not given on the booking" : p.purpose,
        before: p.before,
        after: p.visits,
        look: { kind: "purpose", missing: p.purpose === "Not given" },
      })),
    },
  ];
  const patients: FigureGroup[] = [
    {
      items: [
        total("newPatients"),
        total("patientsSeen"),
        ...fromModule("patients").filter((x) => x.label !== "New patients"),
        ...fromModule("referrals", { Accepted: "Referrals accepted" }),
      ],
    },
  ];
  const sessions: FigureGroup[] = [
    { items: [total("done"), total("notesSigned"), total("therapistsWorking")] },
    {
      title: "Visits by therapy type",
      items: r.therapies.map((t) => ({
        key: `therapy:${t.therapy}`,
        label: t.therapy,
        before: t.before,
        after: t.visits,
        look: { kind: "therapy" },
      })),
    },
  ];
  const assessments: FigureGroup[] = [
    {
      items: [
        ...fromModule("assessments", {
          Started: "Assessments started",
          Signed: "Assessments signed",
        }),
        ...fromModule("plans", { "New plans": "Treatment plans made", Approved: "Plans approved" }),
      ],
    },
  ];
  const rest: FigureGroup[] = r.system
    .filter((m) => ["progress", "funding", "billing", "staff", "tasks", "comms"].includes(m.id))
    .map((m) => ({ title: m.name, module: m.id, items: fromModule(m.id) }));

  const all = [visits, patients, sessions, assessments, rest].flatMap((gs) =>
    gs.flatMap((g) => g.items),
  );
  return { visits, patients, sessions, assessments, rest, all };
}

/** The figures split into better, worse and the same. */
export function verdicts(all: Figure[]) {
  const by: Record<Verdict, Figure[]> = { good: [], bad: [], same: [] };
  for (const f of all) by[verdictOf(f.before, f.after, f.upIsBad)].push(f);
  return by;
}

/** Who did the most, and whose work dropped the most (or moved the least), between the periods. */
export function spotlight(rows: OpsStaffChange[]) {
  const top = [...rows].sort(
    (a, b) => b.done - a.done || b.done - b.beforeDone - (a.done - a.beforeDone),
  )[0];
  const rest = rows.filter((r) => r.id !== top?.id);
  const drop = [...rest].sort(
    (a, b) => a.done - a.beforeDone - (b.done - b.beforeDone) || a.done - b.done,
  )[0];
  return { top, drop };
}
