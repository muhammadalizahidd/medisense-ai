import { describe, expect, it } from "vitest";
import {
  blankFlow,
  copmRows,
  escalations,
  gasFromScores,
  keyOf,
  outcomeFor,
  printedSections,
  ratedCopm,
  reportBlockers,
  reportSections,
  ruleResults,
  sectionProgress,
  intervalText,
  sessionDates,
  type OtFlow,
  type ReportContext,
} from "./ot-flow";

const ctx: ReportContext = {
  patientFirst: "Ruth",
  reason: "Falls at home",
  referral: "GP referral after a fall in the bathroom",
  therapistSafety: "",
  observations: [],
  tools: [],
  recording: "",
  consent: "Consent to assessment recorded at intake.",
  visit: "Home visit",
};

const flow = (x: Partial<OtFlow> = {}): OtFlow => ({ ...blankFlow(), ...x });

describe("the unified OT flow", () => {
  it("starts with nothing chosen", () => {
    const f = blankFlow();
    expect(f.present).toEqual([]);
    expect(f.visitType).toBe("");
    expect(f.scenarios).toEqual([]);
    expect(f.answers).toEqual({});
    expect(f.review.signed).toBeNull();
  });

  it("raises flags and suggestions from answers, as rules", () => {
    const f = flow({ scenarios: ["falls"], answers: { f1: "Two or more", f3: "Yes" } });
    const { flags, recs } = ruleResults(f);
    expect(flags.map((x) => x.text)).toContain("Repeat falls");
    expect(flags.map((x) => x.text)).toContain("Dizziness on standing");
    expect(recs.map((x) => x.text)).toContain(
      "Ask the GP to check lying and standing blood pressure",
    );
  });

  it("ignores answers to questions of scenarios that aren't picked", () => {
    const f = flow({ scenarios: ["stroke"], answers: { f3: "Yes" } });
    expect(ruleResults(f).flags.map((x) => x.text)).not.toContain("Dizziness on standing");
  });

  it("counts progress over visible questions only", () => {
    const before = sectionProgress("falls", flow({ scenarios: ["falls"] }));
    const after = sectionProgress("falls", flow({ scenarios: ["falls"], answers: { f3: "No" } }));
    expect(before.done).toBe(0);
    expect(after.done).toBe(1);
    expect(after.total).toBeGreaterThanOrEqual(before.total);
  });

  it("orders COPM rows by importance and keeps only rated ones for tables", () => {
    const answers = {
      copm: ["Showering", "Cooking"],
      [`cI${keyOf("Showering")}`]: 6,
      [`cI${keyOf("Cooking")}`]: 9,
      [`cP${keyOf("Cooking")}`]: 4,
    };
    const rows = copmRows({ answers });
    expect(rows[0]?.activity).toBe("Cooking");
    expect(ratedCopm({ answers }).map((r) => r.activity)).toEqual(["Cooking"]);
  });

  it("blocks signing only on what makes the record valid", () => {
    const empty = reportBlockers(flow()).map((x) => x.label);
    expect(empty).not.toContain("Confirm identity");
    expect(empty).toContain("Write your interpretation");
    expect(empty).toContain("Tick the confirmation");
    const ready = flow({
      identity: true,
      consentAssess: true,
      interpretation: "Safe with supervision for showering.",
      confirm: true,
    });
    expect(reportBlockers(ready)).toEqual([]);
    expect(reportBlockers(ready, { recording: true }).map((x) => x.label)).toEqual([
      "Stop the recording",
    ]);
  });

  it("needs the Clinical Lead told about an escalation flag", () => {
    const f = flow({
      identity: true,
      consentAssess: true,
      interpretation: "x",
      confirm: true,
      answers: { c5: "Yes", c5a: ["Unsafe to be alone"] },
    });
    expect(escalations(f).map((x) => x.text)).toEqual(["Escalate: unsafe to be alone"]);
    expect(reportBlockers(f).map((x) => x.label)).toEqual([
      "Tell the Clinical Lead about the escalation flag",
    ]);
    expect(reportBlockers({ ...f, leadTold: true })).toEqual([]);
  });

  it("applies the therapist's edits, omissions and extra sections to the report", () => {
    const f = flow({
      interpretation: "Needs supervision.",
      report: {
        sections: { reason: { body: "My own words." }, limits: { included: false } },
        extra: [{ id: "x1", heading: "Equipment trial", body: "Shower chair trialled." }],
      },
    });
    const list = reportSections(f, ctx);
    expect(list.find((s) => s.key === "reason")?.body).toBe("My own words.");
    expect(list.find((s) => s.key === "reason")?.edited).toBe(true);
    expect(list.find((s) => s.key === "limits")?.included).toBe(false);
    expect(list.at(-1)?.heading).toBe("Equipment trial");
    const printed = printedSections(f, ctx, { copm: false, answers: false }).map((s) => s.key);
    expect(printed).not.toContain("limits");
    expect(printed).toContain("interpretation");
    expect(printed).toContain("x1");
  });

  it("maps the agreed next step to an assessment outcome", () => {
    expect(outcomeFor("Start treatment plan")).toBe("Treatment recommendation");
    expect(outcomeFor("Onward referral")).toBe("Referral onward");
    expect(outcomeFor("No follow-up planned")).toBe("No further service");
    expect(outcomeFor("")).toBe("Report only");
  });
});

describe("plan helpers", () => {
  it("drafts goal attainment levels around the target", () => {
    const g = gasFromScores(3, 6);
    expect(g["-1"]).toContain("3/10");
    expect(g["0"]).toContain("6/10");
    expect(g["2"]).toContain("8/10");
    expect(gasFromScores(null, 6)["0"]).toBe("");
  });

  it("spaces the typed number of sessions by the interval", () => {
    expect(sessionDates("2026-12-14", 3, 7)).toEqual(["2026-12-14", "2026-12-21", "2026-12-28"]);
    expect(sessionDates("2026-12-14", 2, 14)).toEqual(["2026-12-14", "2026-12-28"]);
    expect(sessionDates("not a date", 3, 7)).toEqual([]);
    expect(sessionDates("2026-12-14", 0, 7)).toEqual([]);
  });

  it("puts weekly sessions on the chosen weekdays", () => {
    // 14 Dec 2026 is a Monday; Monday (1) and Thursday (4).
    expect(sessionDates("2026-12-14", 4, 7, [1, 4])).toEqual([
      "2026-12-14",
      "2026-12-17",
      "2026-12-21",
      "2026-12-24",
    ]);
    // A first date between chosen days starts at the next one.
    expect(sessionDates("2026-12-15", 2, 7, [1, 4])).toEqual(["2026-12-17", "2026-12-21"]);
    expect(intervalText("Weekly", [4, 1])).toBe("Weekly (Mon, Thu)");
    expect(intervalText("Fortnightly", [1])).toBe("Fortnightly");
  });
});
