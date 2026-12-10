import { describe, expect, it } from "vitest";
import { asksForCustom, parseCustomQuery } from "./parse-query";

const now = new Date("2026-12-04T02:00:00Z");

describe("custom report requests", () => {
  it("reads settings, the date and the grouping from the words", () => {
    const q =
      "Show Home visits and Telehealth by appointment status for 4 December 2026 in Brisbane";
    expect(asksForCustom(q)).toBe(true);
    const { query } = parseCustomQuery(q, null, now);
    expect(query.from).toBe("2026-12-04");
    expect(query.to).toBe("2026-12-04");
    expect(query.settings).toEqual(["Home", "Telehealth"]);
    expect(query.groupBy).toEqual(["setting", "status"]);
    // "by status" groups; it never filters to one status.
    expect(query.statuses).toEqual([]);
  });

  it("keeps the last query's filters for a follow-up", () => {
    const first = parseCustomQuery(
      "Home and Telehealth by status for 4 December 2026",
      null,
      now,
    ).query;
    const next = parseCustomQuery("only completed ones", { ...first, therapistId: "" }, now).query;
    expect(next.from).toBe("2026-12-04");
    expect(next.settings).toEqual(["Home", "Telehealth"]);
    expect(next.statuses).toEqual(["completed"]);
  });

  it("filters by discipline short names", () => {
    const { query } = parseCustomQuery(
      "break down OT visits by therapist for last week",
      null,
      now,
    );
    expect(query.disciplines).toEqual(["Occupational Therapy"]);
    expect(query.groupBy).toEqual(["therapist"]);
  });

  it("leaves named built-in reports to the report catalogue", () => {
    expect(asksForCustom("open the visit register report")).toBe(false);
  });
});
