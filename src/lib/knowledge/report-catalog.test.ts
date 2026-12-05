import { describe, expect, it } from "vitest";
import { asksForReport, matchReport, reportPageUrl, resolvePeriod } from "./report-catalog";

// Friday 4 December 2026, 9 am in Brisbane.
const NOW = new Date("2026-12-03T23:00:00Z");

describe("built-in report routing", () => {
  it("sends the Visit Report to the admin visit register, not a therapist page", () => {
    expect(matchReport("Open the Visit Report for last week")).toBe("visits");
    const url = reportPageUrl("visits", {
      from: "2026-11-23",
      to: "2026-11-29",
      region: "",
      discipline: "",
      therapist: "",
      status: "",
    });
    expect(url).toBe("/care/reports/system/visits?report=visits&from=2026-11-23&to=2026-11-29");
  });

  it("reads two settings by status as the appointment type summary", () => {
    expect(
      matchReport("Show Home visits and Telehealth by appointment status for 4 December 2026"),
    ).toBe("by-type");
    expect(matchReport("Group last week's OT visits by setting and status")).toBe("by-type");
  });

  it("finds the other built-in reports by their words", () => {
    expect(matchReport("cancellations and did not attend report")).toBe("missed");
    expect(matchReport("therapist caseload report")).toBe("caseload");
    expect(matchReport("telehealth report")).toBe("type-telehealth");
    expect(matchReport("the OT report")).toBe("therapy-ot");
    expect(matchReport("therapy service summary report")).toBe("by-therapy");
  });

  it("knows a report request from a question about the records", () => {
    expect(asksForReport("Open the Visit Report for last week")).toBe(true);
    expect(asksForReport("How many referrals are waiting on documents?")).toBe(false);
    expect(asksForReport("Show Home visits and Telehealth by appointment status")).toBe(true);
  });
});

describe("dates in Brisbane", () => {
  it("turns relative words into concrete days", () => {
    expect(resolvePeriod("last week", NOW)).toEqual({ from: "2026-11-23", to: "2026-11-29" });
    expect(resolvePeriod("this week", NOW)).toEqual({ from: "2026-11-30", to: "2026-12-06" });
    expect(resolvePeriod("yesterday", NOW)).toEqual({ from: "2026-12-03", to: "2026-12-03" });
    expect(resolvePeriod("last month", NOW)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });

  it("reads written dates and ranges", () => {
    expect(resolvePeriod("for 4 December 2026", NOW)).toEqual({
      from: "2026-12-04",
      to: "2026-12-04",
    });
    expect(resolvePeriod("from 1 Nov to 15 Nov", NOW)).toEqual({
      from: "2026-11-01",
      to: "2026-11-15",
    });
    expect(resolvePeriod("only show Sarah", NOW)).toBeNull();
    expect(resolvePeriod("by appointment status for 4 December 2026", NOW)).toEqual({
      from: "2026-12-04",
      to: "2026-12-04",
    });
  });
});
