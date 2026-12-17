import { describe, expect, it } from "vitest";
import { businessDaysNotice, cancelNote, isShortNotice, nextBusinessDay } from "./close-off";

const at = (s: string) => new Date(`${s}:00+10:00`);

describe("short notice", () => {
  it("counts a Monday call about a Tuesday visit as one business day", () => {
    expect(businessDaysNotice(at("2026-12-14T10:20"), at("2026-12-15T13:30"))).toBe(1);
    expect(isShortNotice("family", at("2026-12-14T10:20"), at("2026-12-15T13:30"))).toBe(true);
  });

  it("skips the weekend", () => {
    expect(businessDaysNotice(at("2026-12-11T09:00"), at("2026-12-14T09:00"))).toBe(1);
    expect(businessDaysNotice(at("2026-12-10T09:00"), at("2026-12-14T09:00"))).toBe(2);
  });

  it("never applies when we cancel", () => {
    expect(isShortNotice("me", at("2026-12-15T09:00"), at("2026-12-15T13:30"))).toBe(false);
  });
});

describe("drafting", () => {
  it("rolls the rebook task over a weekend", () => {
    expect(nextBusinessDay(at("2026-12-11T12:00"))).toBe("2026-12-14");
  });

  it("writes who cancelled without saying they were told", () => {
    const note = cancelNote({
      by: "me",
      how: "Phone",
      toldOn: "2026-12-14T10:20",
      toldBy: "",
      reason: "Other",
      visit: "initial assessment",
      start: at("2026-12-15T13:30").toISOString(),
      prefers: "",
    });
    expect(note).toMatch(/^I cancelled the initial assessment on /);
  });
});
