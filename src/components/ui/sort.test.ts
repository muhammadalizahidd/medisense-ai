import { describe, expect, it } from "vitest";
import { fits, toggled } from "@/lib/filters";
import { compareKeys } from "./sort";

describe("filters that take several choices", () => {
  it("shows everything until something is chosen", () => {
    expect(fits([], "OT")).toBe(true);
    expect(fits(["OT", "Speech"], "Speech")).toBe(true);
    expect(fits(["OT", "Speech"], "Physio")).toBe(false);
    expect(fits(["OT"], null)).toBe(false);
  });
  it("adds and removes a choice", () => {
    expect(toggled(["a"], "b")).toEqual(["a", "b"]);
    expect(toggled(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("sorting a column", () => {
  const order = (list: (string | number | null)[], down = false) =>
    [...list].sort((a, b) => compareKeys(a, b, down));
  it("reads numbers inside words, and ignores capitals", () => {
    expect(order(["INV-10", "inv-9", "INV-2"])).toEqual(["INV-2", "inv-9", "INV-10"]);
  });
  it("keeps empty values last both ways", () => {
    expect(order([3, null, 1])).toEqual([1, 3, null]);
    expect(order([3, null, 1], true)).toEqual([3, 1, null]);
  });
});
