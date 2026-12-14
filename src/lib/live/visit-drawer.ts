import type { Program } from "./program";
import type { AppointmentDto } from "./types";

/** What the visit drawer shows beyond the pre-visit briefing; therapist and office only. */
export type VisitDrawerDto = {
  visit: AppointmentDto;
  purpose: string;
  /** Home, School, Daycare… as booked. */
  setting: string;
  program: Program;
  series: { index: number; total: number } | null;
  /** The street address for this visit, or the suburb when none was recorded. */
  address: string;
  suburb: string;
  accessNotes: string;
  travelMinutes: number | null;
  onTheWayAt: string | null;
  changeRequest: string | null;
  /** Telehealth answers; null when the visit has no video record yet. */
  recordingConsent: boolean | null;
  aiNotesConsent: boolean | null;
  contact: { name: string; relationship: string; phone: string } | null;
  planRef: string | null;
};

export type VisitStage = { label: string; done: boolean };

/** Booked through to note signed, read from what has really been recorded. */
export function visitStages(d: {
  status: string;
  confirmed: boolean;
  onTheWay: boolean;
  arrived: boolean;
  finished: boolean;
  signed: boolean;
}): VisitStage[] {
  const finished = d.finished || d.status === "completed";
  const arrived = d.arrived || finished;
  return [
    { label: "Booked", done: d.status !== "tentative" },
    { label: "Confirmed", done: d.confirmed },
    { label: "On the way", done: d.onTheWay || arrived },
    { label: "Arrived", done: arrived },
    { label: "Done", done: finished },
    { label: "Note signed", done: d.signed },
  ];
}
