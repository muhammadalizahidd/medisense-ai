import { isoOfDay } from "./time";
import type { Place, Visit } from "./types";

export type LiveState = "open" | "started" | "done" | "dna" | "off" | "moved-on";

type Keyed = {
  day: string;
  start: number;
  length: number;
  therapistId: string;
  place: Place;
  state: LiveState;
};
/** A started visit reads as open: starting is recorded on the day, not agreed between the two. */
export const liveKey = (v: Keyed) =>
  [
    v.day,
    v.start,
    v.length,
    v.therapistId,
    v.place === "Telehealth" ? "tele" : "in",
    v.state === "started" ? "open" : v.state,
  ].join("|");

export const stateOf = (v: Visit): LiveState =>
  v.status === "done"
    ? "done"
    : v.status === "dna"
      ? "dna"
      : v.status === "cancelled"
        ? "off"
        : "open";

/** The same version line for the workflow's own visit. */
export const visitKey = (v: Visit) =>
  liveKey({
    day: isoOfDay(v.d),
    start: v.start,
    length: v.length,
    therapistId: v.therapistId,
    place: v.place,
    state: stateOf(v),
  });
