import { describe, expect, it } from "vitest";
import { safeNext } from "./routes";
import {
  ageFrom,
  ageLabel,
  atBrisbane,
  brisbaneDay,
  brisbaneMinutes,
  greetingAt,
  isoWeekday,
  partOfDay,
} from "./time";

describe("Brisbane time", () => {
  it("puts 9 am Brisbane at 11 pm UTC the day before", () => {
    const day = new Date(Date.UTC(2026, 10, 11));
    expect(atBrisbane(day, 9 * 60).toISOString()).toBe("2026-11-10T23:00:00.000Z");
  });

  it("finds the Brisbane day of a late-evening UTC instant", () => {
    expect(brisbaneDay(new Date("2026-11-10T23:30:00Z")).toISOString()).toBe(
      "2026-11-11T00:00:00.000Z",
    );
  });

  it("round-trips minutes after midnight", () => {
    const day = new Date(Date.UTC(2026, 10, 11));
    expect(brisbaneMinutes(atBrisbane(day, 13 * 60 + 30))).toBe(13 * 60 + 30);
  });

  it("numbers weekdays from Monday", () => {
    expect(isoWeekday(new Date(Date.UTC(2026, 10, 9)))).toBe(1);
    expect(isoWeekday(new Date(Date.UTC(2026, 10, 15)))).toBe(7);
  });

  it("works out age before and after a birthday", () => {
    const now = new Date("2026-11-10T00:00:00Z");
    expect(ageFrom("2020-11-10", now)).toBe(6);
    expect(ageFrom("2020-11-11", now)).toBe(5);
    expect(ageFrom(null, now)).toBeNull();
  });
});

describe("return path after sign-in", () => {
  it("accepts same-site paths only", () => {
    expect(safeNext("/care")).toBe("/care");
    expect(safeNext("//evil.example")).toBeNull();
    expect(safeNext("https://evil.example")).toBeNull();
    expect(safeNext(String.raw`/\evil.example`)).toBeNull();
    expect(safeNext(undefined)).toBeNull();
  });
});

describe("age label", () => {
  const now = new Date("2026-11-10T00:00:00Z");
  it("uses months under two and years after", () => {
    expect(ageLabel("2026-11-06", now)).toBe("Newborn");
    expect(ageLabel("2026-03-14", now)).toBe("7 months");
    expect(ageLabel("2025-10-01", now)).toBe("13 months");
    expect(ageLabel("2019-03-14", now)).toBe("7 years");
    expect(ageLabel("2030-01-01", now)).toBeNull();
  });
});

describe("greetingAt", () => {
  // Brisbane is UTC+10 all year, so 9 am there is 23:00 UTC the day before.
  const at = (hourBrisbane: number) => Date.UTC(2026, 11, 1, hourBrisbane - 10);
  it("follows the time of day in Brisbane", () => {
    expect(greetingAt(at(9))).toBe("Good morning");
    expect(greetingAt(at(13))).toBe("Good afternoon");
    expect(greetingAt(at(18))).toBe("Good evening");
    expect(greetingAt(at(22))).toBe("Good evening");
    expect(greetingAt(at(3))).toBe("Hello");
    expect(partOfDay(at(5))).toBe("morning");
    expect(partOfDay(at(12))).toBe("afternoon");
    expect(partOfDay(at(21))).toBe("evening");
    expect(partOfDay(at(1))).toBe("night");
  });
});
