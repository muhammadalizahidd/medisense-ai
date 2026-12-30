import { describe, expect, it } from "vitest";
import { calendarFile } from "@/features/live/portal-forms";
import { callbackSchema, joinCode } from "./callback";
import { goalProgress, portalActionSchema } from "./portal";

describe("what the portal can send", () => {
  it("has no payments, invoices or referral answers", () => {
    for (const type of ["pay", "dispute", "referral-answer", "referral-withdraw", "upload"])
      expect(portalActionSchema.safeParse({ type, id: "x" }).success).toBe(false);
  });

  it("needs a Queensland postcode for an address", () => {
    const a = { type: "address", street: "1 Test St", suburb: "Chermside" };
    expect(portalActionSchema.safeParse({ ...a, postcode: "4032" }).success).toBe(true);
    expect(portalActionSchema.safeParse({ ...a, postcode: "2000" }).success).toBe(false);
  });
});

describe("the calendar file", () => {
  it("has the visit's time and no health detail", () => {
    const file = calendarFile({
      id: "abc",
      start: "2027-01-05T00:00:00.000Z",
      end: "2027-01-05T01:00:00.000Z",
      clinician: "Test, Person",
    });
    expect(file).toContain("DTSTART:20270105T000000Z\r\n");
    expect(file).toContain("DTEND:20270105T010000Z\r\n");
    expect(file).toContain("SUMMARY:Medisense visit with Test\\, Person");
    expect(file).not.toMatch(/therapy|psycholog/i);
  });
});

describe("the guest page", () => {
  const ask = { name: " Pat  Example ", phone: "0400 000 000", topic: "A visit", time: "Any time" };

  it("takes an Australian number and tidies the name", () => {
    expect(callbackSchema.parse(ask).name).toBe("Pat Example");
    expect(callbackSchema.safeParse({ ...ask, phone: "+61 7 3000 4100" }).success).toBe(true);
    expect(callbackSchema.safeParse({ ...ask, phone: "12345" }).success).toBe(false);
    expect(callbackSchema.safeParse({ ...ask, name: "\n" }).success).toBe(false);
  });

  it("opens only a video visit link", () => {
    expect(joinCode("https://example.test/join/abcDEF_123-456?x=1")).toBe("abcDEF_123-456");
    expect(joinCode(" abcDEF_123-456 ")).toBe("abcDEF_123-456");
    expect(joinCode("hello")).toBeNull();
    expect(joinCode("https://example.test/../admin")).toBeNull();
  });
});

describe("goal progress", () => {
  it("counts only when every value is a number", () => {
    expect(goalProgress({ baseline: "1", current: "2", target: "4" })).toEqual({
      moved: true,
      percent: 33,
    });
    expect(goalProgress({ baseline: "One helper", current: "Alone", target: "Alone" })).toEqual({
      moved: true,
      percent: null,
    });
    expect(goalProgress({ baseline: "2", current: "", target: "4" }).percent).toBeNull();
  });

  it("goes down as well as up, and never below the start", () => {
    expect(goalProgress({ baseline: "10", current: "4", target: "0" }).percent).toBe(60);
    expect(goalProgress({ baseline: "2", current: "1", target: "4" })).toEqual({
      moved: false,
      percent: 0,
    });
  });
});
