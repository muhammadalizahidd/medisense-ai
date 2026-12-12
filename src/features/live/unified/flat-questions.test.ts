import { describe, expect, it } from "vitest";
import {
  activeSections,
  bankFor,
  blankFlow,
  optionsOf,
  sectionQuestions,
  walk,
  type OtFlow,
  type Question,
} from "@/lib/live/ot-flow";
import { templates } from "@/lib/live/assess";
import { firstSpot, followUps, leftIn, rowsOf, spotFor } from "./flat-questions";

const everyArea = (bank: string): OtFlow => ({
  ...blankFlow(bank),
  scenarios: bankFor(bank).sections.map((s) => s.id),
});

/** Every way to answer a question that opens something, one option at a time, all the way down. */
function openings(q: Question, f: OtFlow): OtFlow[] {
  return optionsOf(q, f).flatMap((o) => {
    const next = { ...f, answers: { ...f.answers, [q.id]: q.type === "many" ? [o] : o } };
    const below = (q.f?.[o] ?? []).flatMap((c) => openings(c, next));
    return [next, ...below];
  });
}

describe("questions shown in two levels", () => {
  it("shows exactly the questions the bank asks, in order, for every template", () => {
    for (const t of templates) {
      const f = everyArea(t.id);
      for (const area of activeSections(f))
        for (const q of sectionQuestions(area))
          for (const g of openings(q, f)) {
            if (!rowsOf(area, g).some((r) => r.id === q.id)) continue;
            const bank: string[] = [];
            walk([q], g, (x) => bank.push(x.id));
            const shown = [q, ...followUps(q, g).flatMap((x) => x.questions)].map((x) => x.id);
            expect(shown).toEqual(bank);
          }
    }
  });

  it("starts at the first unanswered question and counts its follow-ups", () => {
    const f = blankFlow();
    const first = firstSpot(f);
    expect(first).toEqual({ area: "core", row: "c1" });
    const g = { ...f, answers: { c1: ["Look after myself"], copm: ["Showering"] } };
    expect(firstSpot(g).row).toBe("copm");
    const copm = sectionQuestions("core").find((q) => q.id === "copm");
    expect(copm && leftIn(copm, g)).toBe(3);
  });

  it("opens the row or area a link names", () => {
    const f = { ...blankFlow(), scenarios: ["falls"] };
    expect(spotFor("sec-falls", f)).toEqual({ area: "falls", row: "f1" });
    expect(spotFor("q-f3", f)).toEqual({ area: "falls", row: "f3" });
    expect(spotFor("fi-observed", f)).toEqual({ area: "observed", row: "" });
    expect(spotFor("fi-interp", f)).toBeNull();
  });
});
