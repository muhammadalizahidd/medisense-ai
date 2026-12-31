import { describe, expect, it } from "vitest";
import type { PortalAppointment, PortalDocument, PortalPlan } from "./portal";
import { buildHistory, historyLine, therapySpan } from "./portal-history";

const need = (id: string, discipline: string, over: boolean, openedAt: string | null = null) => ({
  id,
  service: discipline,
  discipline,
  about: "",
  openedAt,
  over,
});
const visit = (start: string, needId: string | null, service = "Physio", clinician = "Sam") =>
  ({ id: start, start, needId, service, clinician, status: "Completed" }) as PortalAppointment;
const plan = (needId: string, version: number, current: boolean, goals: [string, string][] = []) =>
  ({
    id: `${needId}-${version}`,
    needId,
    version,
    current,
    service: "Physio",
    clinician: "Sam",
    start: "2025-02-01T00:00:00Z",
    ended: null,
    goals: goals.map(([id, result]) => ({ id, result })),
  }) as unknown as PortalPlan;
const discharge = (at: string, advice = "") => ({ at, reason: "Goals met", advice });
const build = (x: Partial<Parameters<typeof buildHistory>[0]>) =>
  buildHistory({
    needs: [],
    plans: [],
    visits: [],
    documents: [],
    discharges: [],
    sent: [],
    ...x,
  });

describe("buildHistory", () => {
  it("keeps the same service taken twice as two courses, each with its own discharge", () => {
    const h = build({
      needs: [need("a", "Physio", true), need("b", "Physio", true)],
      visits: [visit("2025-03-01T00:00:00Z", "a"), visit("2026-02-01T00:00:00Z", "b")],
      discharges: [
        discharge("2026-04-01T00:00:00Z", "Second"),
        discharge("2025-06-01T00:00:00Z", "First"),
      ],
    });
    expect(h.therapies.map((t) => [t.id, t.discharge?.advice])).toEqual([
      ["b", "Second"],
      ["a", "First"],
    ]);
  });

  it("never gives a current therapy a discharge, and lists it first", () => {
    const h = build({
      needs: [need("a", "Physio", true), need("b", "Physio", false)],
      visits: [visit("2025-03-01T00:00:00Z", "a"), visit("2026-02-01T00:00:00Z", "b")],
      discharges: [discharge("2025-06-01T00:00:00Z")],
    });
    expect(h.therapies.map((t) => [t.id, t.current, t.discharge === null])).toEqual([
      ["b", true, true],
      ["a", false, false],
    ]);
  });

  it("puts an old visit in the only therapy whose dates fit, and otherwise under other visits", () => {
    const needs = [
      need("a", "Physio", true, "2025-01-10T00:00:00Z"),
      need("b", "Physio", false, "2026-01-10T00:00:00Z"),
    ];
    const h = build({
      needs,
      visits: [
        visit("2025-02-01T00:00:00Z", null),
        visit("2026-02-01T00:00:00Z", null),
        visit("2025-10-01T00:00:00Z", null),
      ],
      discharges: [discharge("2025-06-01T00:00:00Z")],
    });
    const of = (id: string) => h.therapies.find((t) => t.id === id)?.visits.map((v) => v.start);
    expect(of("a")).toEqual(["2025-02-01T00:00:00Z"]);
    expect(of("b")).toEqual(["2026-02-01T00:00:00Z"]);
    expect(h.other.visits.map((v) => v.start)).toEqual(["2025-10-01T00:00:00Z"]);
  });

  it("shows each goal once from the newest plan, and leaves out goals that were rewritten", () => {
    const h = build({
      needs: [need("a", "Physio", true)],
      plans: [
        plan("a", 1, false, [
          ["walk", "Changed"],
          ["reach", "Achieved"],
        ]),
        plan("a", 2, false, [
          ["walk", "Achieved"],
          ["old", "Changed"],
        ]),
      ],
    });
    expect(h.therapies[0]?.goals.map((g) => [g.id, g.result])).toEqual([
      ["walk", "Achieved"],
      ["reach", "Achieved"],
    ]);
    expect(h.therapies[0]?.plans.map((p) => p.version)).toEqual([2, 1]);
  });

  it("never dates a plan's end after the discharge that finished it", () => {
    const late = { ...plan("a", 1, false), ended: "2026-01-01T00:00:00Z" };
    const h = build({
      needs: [need("a", "Physio", true)],
      plans: [late],
      discharges: [discharge("2025-06-01T00:00:00Z")],
    });
    expect(h.therapies[0]?.plans[0]?.ended).toBe("2025-06-01T00:00:00Z");
  });

  it("names every therapist who saw them, and leaves out a service with nothing yet", () => {
    const h = build({
      needs: [need("a", "Physio", false), need("w", "Speech", false)],
      visits: [
        visit("2025-03-01T00:00:00Z", "a", "Physio", "Kim"),
        visit("2025-04-01T00:00:00Z", "a"),
      ],
    });
    expect(h.therapies.map((t) => t.therapists)).toEqual([["Sam", "Kim"]]);
  });

  it("lists a document with no therapy on its own", () => {
    const doc = { id: "d", needId: null, date: "2025-03-01T00:00:00Z" } as PortalDocument;
    expect(build({ documents: [doc] }).other.documents).toHaveLength(1);
  });

  it("says what there is, in plain words", () => {
    const [t] = build({
      needs: [need("a", "Physio", true)],
      plans: [
        plan("a", 1, false, [
          ["walk", "Achieved"],
          ["reach", ""],
        ]),
      ],
      visits: [visit("2025-02-03T00:00:00Z", "a")],
      discharges: [discharge("2025-06-01T00:00:00Z")],
    }).therapies;
    if (!t) throw new Error("no therapy");
    expect(historyLine(t)).toBe("1 of 2 goals achieved · 1 visit · 1 plan");
    expect(therapySpan(t)).toBe("Feb 2025 to June 2025");
    const going = {
      ...t,
      current: true,
      goals: t.goals.map((g) => ({ ...g, result: "" as const })),
    };
    expect(historyLine(going)).toBe("2 goals · 1 visit · 1 plan");
  });
});
