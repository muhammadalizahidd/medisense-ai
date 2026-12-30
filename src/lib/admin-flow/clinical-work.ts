import {
  IN_PROGRESS,
  workInProgress,
  type clinicalRows,
  type ClinicalRow,
} from "@/lib/live/clinical-records";
import { fits } from "@/lib/filters";
import { therapistsIn, type Filters } from "./dashboard";
import type { FlowState } from "./types";

/*
 * The Dashboard's plans and assessments. The rows and their statuses are the Records page's own, so
 * a figure here and the list it opens agree. A record knows its therapist by name, and through them
 * a region and a therapy; it has no setting.
 */

const byTeam = (f: Filters) => f.region.length + f.therapy.length + f.therapist.length > 0;
const teamNames = (s: FlowState, f: Filters) => therapistsIn(s, f).map((t) => t.name);

export function clinicalWork(
  s: FlowState,
  f: Filters,
  lists: Pick<ReturnType<typeof clinicalRows>, "plans" | "assessments">,
) {
  const names = byTeam(f) ? new Set(teamNames(s, f)) : null;
  const keep = (r: ClinicalRow) => (!names || names.has(r.therapist)) && fits(f.program, r.program);
  return workInProgress({
    plans: lists.plans.filter(keep),
    assessments: lists.assessments.filter(keep),
  });
}

/** The Records list behind a figure, with the same therapists and programs chosen. */
export function recordsHref(
  s: FlowState,
  f: Filters,
  tab: "plans" | "assessments",
  group: readonly string[] = IN_PROGRESS[tab],
) {
  const q = new URLSearchParams({ tab, group: group.join(",") });
  // Nobody in the team fits: name no one real, so the list is empty like the figure.
  if (byTeam(f)) q.set("therapist", teamNames(s, f).join(",") || "none");
  if (f.program.length) q.set("program", f.program.join(","));
  return `/care/records?${q}`;
}
