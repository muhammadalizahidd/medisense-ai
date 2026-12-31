import type {
  HistoryDto,
  HistoryTherapy,
  PortalAppointment,
  PortalDischarge,
  PortalDocument,
  PortalDto,
  PortalPlan,
} from "./portal";

/** Groups a patient's record into courses of care, one per service request. */

type Need = {
  id: string;
  service: string;
  discipline: string;
  about: string;
  openedAt: string | null;
  over: boolean;
};

type Course = Need & {
  plans: PortalPlan[];
  visits: PortalAppointment[];
  documents: PortalDocument[];
};

const DAY = 86_400_000;
const earliest = (dates: (string | null)[]) =>
  dates.filter((d): d is string => Boolean(d)).sort()[0] ?? null;
const latest = (dates: (string | null)[]) =>
  dates
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(-1) ?? null;

const startOf = (c: Course) =>
  earliest([
    ...c.visits.map((v) => v.start),
    ...c.plans.map((p) => p.start),
    ...c.documents.map((d) => d.date),
  ]) ?? c.openedAt;

const lastOf = (c: Course) =>
  latest([
    ...c.visits.map((v) => v.start),
    ...c.plans.map((p) => p.ended),
    ...c.documents.map((d) => d.date),
  ]);

/** A course ends at the first discharge after it began; a later one belongs to later care. */
function dischargeOf(c: Course, discharges: PortalDischarge[]) {
  if (!c.over) return null;
  const from = startOf(c);
  const after = discharges
    .filter((d) => !from || d.at >= from)
    .sort((a, b) => a.at.localeCompare(b.at));
  return (from ? after[0] : after.at(-1)) ?? null;
}

/** Every shared goal once, from the newest plan that has it. Rewritten goals give way to theirs. */
function goalsOf(plans: PortalPlan[]) {
  const seen = new Map<string, PortalPlan["goals"][number]>();
  for (const p of plans) for (const g of p.goals) if (!seen.has(g.id)) seen.set(g.id, g);
  return [...seen.values()].filter((g) => g.result !== "Changed");
}

export function buildHistory(input: {
  needs: Need[];
  plans: PortalPlan[];
  visits: PortalAppointment[];
  documents: PortalDocument[];
  discharges: PortalDischarge[];
  sent: PortalDto["uploads"];
}): HistoryDto {
  const courses = new Map<string, Course>(
    input.needs.map((n) => [n.id, { ...n, plans: [], visits: [], documents: [] }]),
  );
  /** A request since taken off the record still has its plans, visits and documents. */
  const course = (id: string, service: string, current: boolean) => {
    const found = courses.get(id);
    if (found) return found;
    const made: Course = {
      id,
      service,
      discipline: service,
      about: "",
      openedAt: null,
      over: !current,
      plans: [],
      visits: [],
      documents: [],
    };
    courses.set(id, made);
    return made;
  };
  for (const p of input.plans)
    course(
      p.needId,
      p.service,
      input.plans.some((o) => o.needId === p.needId && o.current),
    ).plans.push(p);
  for (const v of input.visits) if (v.needId) course(v.needId, v.service, false).visits.push(v);
  const other: HistoryDto["other"] = { visits: [], documents: [] };
  for (const d of input.documents) {
    const home = d.needId ? courses.get(d.needId) : null;
    (home ?? other).documents.push(d);
  }

  // Older visits name only a discipline. One goes to a therapy when just one can be right.
  const spans = [...courses.values()].map((c) => {
    const end = c.over ? (dischargeOf(c, input.discharges)?.at ?? lastOf(c)) : null;
    return { c, from: earliest([startOf(c), c.openedAt]), end };
  });
  for (const v of input.visits.filter((x) => !x.needId)) {
    const same = spans.filter((s) => s.c.discipline === v.service);
    const at = Date.parse(v.start);
    const fits =
      same.length === 1
        ? same
        : same.filter(
            (s) =>
              s.from !== null &&
              at >= Date.parse(s.from) - DAY &&
              (!s.end || at <= Date.parse(s.end) + DAY),
          );
    const only = fits.length === 1 ? fits[0] : undefined;
    (only?.c ?? other).visits.push(v);
  }

  const newest = (a: { start: string }, b: { start: string }) => b.start.localeCompare(a.start);
  const therapies: HistoryTherapy[] = [...courses.values()]
    // A service still waiting for its therapist has no history yet.
    .filter((c) => c.over || c.plans.length + c.visits.length + c.documents.length > 0)
    .map((c) => {
      const discharge = dischargeOf(c, input.discharges);
      // A finished record can be touched later, but no plan outlasts the care it was for.
      const plans = c.plans
        .map((p) =>
          discharge && p.ended && p.ended > discharge.at ? { ...p, ended: discharge.at } : p,
        )
        .sort((a, b) => b.version - a.version);
      const visits = [...c.visits].sort(newest);
      return {
        id: c.id,
        service: c.service,
        about: c.about,
        from: startOf(c),
        to: c.over ? (discharge?.at ?? lastOf(c)) : null,
        current: !c.over,
        // From the visits and plans themselves, so an earlier therapist is still named.
        therapists: [
          ...new Set([
            ...visits.filter((v) => v.status === "Completed").map((v) => v.clinician),
            ...plans.map((p) => p.clinician),
          ]),
        ].filter((n) => n && n !== "To be assigned"),
        discharge,
        goals: goalsOf(plans),
        plans,
        visits,
        documents: c.documents,
      };
    })
    .sort(
      (a, b) =>
        Number(b.current) - Number(a.current) ||
        (b.to ?? b.from ?? "").localeCompare(a.to ?? a.from ?? ""),
    );
  other.visits.sort(newest);
  return { therapies, other, sent: input.sent };
}

/* ------------------------------------------------------------------ words, for both apps */

const inBrisbane = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", ...o }).format(new Date(iso));

/** "14 Mar 2025": history needs the year. */
export const longDate = (iso: string) =>
  inBrisbane(iso, { day: "numeric", month: "short", year: "numeric" });
const month = (iso: string) => inBrisbane(iso, { month: "short", year: "numeric" });

export function therapySpan(t: Pick<HistoryTherapy, "from" | "to" | "current">) {
  if (!t.from) return t.to ? `Finished ${month(t.to)}` : "";
  if (t.current) return `Since ${month(t.from)}`;
  const [from, to] = [month(t.from), month(t.to ?? t.from)];
  return from === to ? from : `${from} to ${to}`;
}

export function planSpan(p: Pick<PortalPlan, "start" | "ended" | "state">) {
  if (!p.ended) return `Since ${longDate(p.start)}`;
  return `From ${longDate(p.start)} · ${p.state === "Superseded" ? "Replaced on" : "Ended"} ${longDate(p.ended)}`;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "3 of 4 goals achieved · 12 visits · 2 plans", or just "4 goals" while none is achieved yet. */
export function historyLine(t: HistoryTherapy) {
  const visits = t.visits.filter((v) => v.status === "Completed").length;
  const met = t.goals.filter((g) => g.result === "Achieved").length;
  return [
    t.goals.length > 0 &&
      (t.current && met === 0
        ? count(t.goals.length, "goal")
        : `${met} of ${count(t.goals.length, "goal")} achieved`),
    visits > 0 && count(visits, "visit"),
    t.plans.length > 0 && count(t.plans.length, "plan"),
    t.documents.length > 0 && count(t.documents.length, "document"),
  ]
    .filter(Boolean)
    .join(" · ");
}
