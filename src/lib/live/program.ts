import type { FundingStream } from "./catalogue";
import { todayInput } from "./time";

/**
 * The program a patient is seen under, as the therapist's screens group visits. It is worked out
 * from the funding stream on the patient record; an NDIS child under nine is Early Childhood.
 */
export const programs = [
  "Early Childhood",
  "NDIS",
  "Workers Comp",
  "Aged Care",
  "Private",
  "DVA",
  "Other",
] as const;
export type Program = (typeof programs)[number];

/** The chips every program filter offers; Other joins them only when there are some. */
export const mainPrograms: readonly Program[] = [
  "Early Childhood",
  "NDIS",
  "Workers Comp",
  "Aged Care",
  "Private",
  "DVA",
];

const EARLY_CHILDHOOD_UNDER = 9;

/** Whole years between two YYYY-MM-DD dates. */
function yearsBetween(from: string, to: string) {
  const [fy, fm, fd] = from.split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = to.split("-").map(Number) as [number, number, number];
  return ty - fy - (tm < fm || (tm === fm && td < fd) ? 1 : 0);
}

export function programOf(
  funding: FundingStream | string | null | undefined,
  dateOfBirth?: string | null,
  on: string = todayInput(),
): Program {
  switch (funding) {
    case "NDIS":
      return /^\d{4}-\d{2}-\d{2}/.test(dateOfBirth ?? "") &&
        yearsBetween(dateOfBirth!.slice(0, 10), on) < EARLY_CHILDHOOD_UNDER
        ? "Early Childhood"
        : "NDIS";
    case "Aged Care":
      return "Aged Care";
    case "Workers Compensation":
      return "Workers Comp";
    case "Private":
      return "Private";
    case "DVA":
      return "DVA";
    default:
      return "Other";
  }
}

/** The program chips to show for these visits or patients. */
export function programChoices(present: Iterable<Program>): Program[] {
  const found = new Set(present);
  return programs.filter((p) => mainPrograms.includes(p) || found.has(p));
}
