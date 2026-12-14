import { describe, expect, it } from "vitest";
import { visitStages } from "./visit-drawer";

const none = {
  status: "booked",
  confirmed: false,
  onTheWay: false,
  arrived: false,
  finished: false,
  signed: false,
};
const reached = (d: Partial<typeof none>) =>
  visitStages({ ...none, ...d })
    .filter((s) => s.done)
    .map((s) => s.label);

describe("visit stages", () => {
  it("starts at booked, and a held visit is not booked yet", () => {
    expect(reached({})).toEqual(["Booked"]);
    expect(reached({ status: "tentative" })).toEqual([]);
  });

  it("counts arriving as having set off", () => {
    expect(reached({ arrived: true })).toEqual(["Booked", "On the way", "Arrived"]);
  });

  it("never claims a confirmation or a signature nobody gave", () => {
    expect(reached({ status: "completed" })).toEqual(["Booked", "On the way", "Arrived", "Done"]);
    expect(reached({ status: "completed", signed: true })).toContain("Note signed");
  });
});
