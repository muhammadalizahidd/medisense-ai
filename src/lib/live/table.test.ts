import { describe, expect, it } from "vitest";
import { changeBetween, columnTotal, pageButtons, pageWindow } from "./table";

describe("pageWindow", () => {
  it("shows the slice and the entries line", () => {
    expect(pageWindow(42, 1, 10)).toMatchObject({ start: 0, end: 10, from: 1, to: 10, pages: 5 });
    expect(pageWindow(42, 5, 10)).toMatchObject({ start: 40, end: 42, from: 41, to: 42 });
    expect(pageWindow(6, 1, 10)).toMatchObject({ from: 1, to: 6, pages: 1 });
  });

  it("clamps a page that no longer exists and handles no rows", () => {
    expect(pageWindow(12, 9, 10).page).toBe(2);
    expect(pageWindow(0, 3, 10)).toMatchObject({ page: 1, pages: 1, from: 0, to: 0, total: 0 });
  });
});

describe("pageButtons", () => {
  it("lists every page when there are few", () => {
    expect(pageButtons(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps the ends and the neighbours, with gaps", () => {
    expect(pageButtons(10, 20)).toEqual([1, null, 9, 10, 11, null, 20]);
    expect(pageButtons(1, 20)).toEqual([1, 2, 3, 4, null, 20]);
    expect(pageButtons(20, 20)).toEqual([1, null, 17, 18, 19, 20]);
  });
});

describe("changeBetween", () => {
  it("reads per cent of the previous value, coloured by direction", () => {
    expect(changeBetween(312, 277, { higherIsBetter: true })).toEqual({
      direction: "up",
      text: "+12.6%",
      good: true,
    });
    expect(changeBetween(29, 31, { higherIsBetter: false })).toEqual({
      direction: "down",
      text: "-6.5%",
      good: true,
    });
    expect(changeBetween(84, 72, { higherIsBetter: false })?.good).toBe(false);
  });

  it("uses points for percentages and stays neutral without a direction", () => {
    expect(changeBetween(86.4, 81.8, { percentFigure: true })).toEqual({
      direction: "up",
      text: "+4.6 pts",
      good: null,
    });
  });

  it("has no comparison without a previous value", () => {
    expect(changeBetween(5, null)).toBeNull();
    expect(changeBetween(5, 0)).toBeNull();
    expect(changeBetween(0, 0)).toEqual({ direction: "flat", text: "0%", good: null });
  });
});

describe("columnTotal", () => {
  it("adds numbers only, to the cent", () => {
    expect(columnTotal([1.1, 2.2, "x", null])).toBe(3.3);
    expect(columnTotal(["a", null])).toBeNull();
  });
});
