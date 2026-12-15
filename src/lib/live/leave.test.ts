import { describe, expect, it } from "vitest";
import { leaveRequestSchema } from "./leave";

describe("part of a day", () => {
  const base = { from: "2026-12-21", to: "2026-12-21", type: "Annual leave" as const, note: "" };
  it("accepts a morning on one day and whole days with no times", () => {
    expect(leaveRequestSchema.safeParse({ ...base, startMin: 540, endMin: 720 }).success).toBe(
      true,
    );
    expect(leaveRequestSchema.safeParse({ ...base, to: "2026-12-23" }).success).toBe(true);
  });
  it("refuses part of a day across several days, or a window that ends before it starts", () => {
    expect(
      leaveRequestSchema.safeParse({ ...base, to: "2026-12-22", startMin: 540, endMin: 720 })
        .success,
    ).toBe(false);
    expect(leaveRequestSchema.safeParse({ ...base, startMin: 720, endMin: 540 }).success).toBe(
      false,
    );
    expect(leaveRequestSchema.safeParse({ ...base, startMin: 540 }).success).toBe(false);
  });
});
