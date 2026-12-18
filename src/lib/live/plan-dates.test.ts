import { describe, expect, it } from "vitest";
import { daysToBook, plannedDates, sameOccurrence, weekdayDates } from "./plan-dates";

const weekly = { everyDays: 7, days: [2], near: sameOccurrence(7, [2]) };

describe("the days still to book for a plan", () => {
  it("books every date when nothing is booked", () => {
    expect(
      daysToBook({ ...weekly, start: "2026-12-15", left: 3, from: "2026-12-13", taken: [] }),
    ).toEqual(["2026-12-15", "2026-12-22", "2026-12-29"]);
  });

  it("adds only the extra sessions when an edited plan asks for more", () => {
    expect(
      daysToBook({
        ...weekly,
        start: "2026-12-15",
        left: 2,
        from: "2026-12-18",
        taken: ["2026-12-15", "2026-12-22", "2026-12-29", "2027-01-05"],
      }),
    ).toEqual(["2027-01-12", "2027-01-19"]);
  });

  it("treats a visit moved a day or two as the same week's session", () => {
    expect(
      daysToBook({
        ...weekly,
        start: "2026-12-15",
        left: 1,
        from: "2026-12-13",
        taken: ["2026-12-16", "2026-12-24"],
      }),
    ).toEqual(["2026-12-29"]);
  });

  it("fills a cancelled week that is still to come, never one that has passed", () => {
    expect(
      daysToBook({
        ...weekly,
        start: "2026-12-01",
        left: 2,
        from: "2026-12-13",
        taken: ["2026-12-01", "2026-12-22"],
      }),
    ).toEqual(["2026-12-15", "2026-12-29"]);
  });

  it("keeps two visits in one week apart when the plan has two weekdays", () => {
    const days = [2, 4];
    expect(
      daysToBook({
        start: "2026-12-15",
        everyDays: 7,
        days,
        near: sameOccurrence(7, days),
        left: 2,
        from: "2026-12-13",
        taken: ["2026-12-15"],
      }),
    ).toEqual(["2026-12-17", "2026-12-22"]);
  });
});

describe("the dates a chosen weekday offers", () => {
  it("starts on the first such day on or after today", () => {
    expect(weekdayDates(5, "2026-12-22", 3)).toEqual(["2026-12-25", "2027-01-01", "2027-01-08"]);
    expect(weekdayDates(5, "2026-12-18", 1)).toEqual(["2026-12-18"]);
  });

  it("steps over public holidays and still reaches the count", () => {
    expect(plannedDates("2026-12-18", 3, 7, [5])).toEqual([
      "2026-12-18",
      "2027-01-08",
      "2027-01-15",
    ]);
  });

  it("keeps a chosen Saturday for fortnightly sessions instead of moving it to Monday", () => {
    expect(plannedDates("2026-12-19", 2, 14)).toEqual(["2026-12-19", "2027-01-02"]);
  });
});
