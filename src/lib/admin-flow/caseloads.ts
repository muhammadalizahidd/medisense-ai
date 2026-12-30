import type { FlowState, Program } from "./types";

export type LivePerson = { program: Program; therapistIds: string[] };

/** How full a therapist's list is, on the Healthy, Watch (60) and At Risk (80) scale. */
export const loadScore = (patients: number, places: number) =>
  Math.min(100, Math.round((patients / Math.max(1, places)) * 80));

/**
 * Each therapist's caseload, their mix of programs and the room they have left, counted from the
 * real patient records. Someone only in this workflow, with no patient record, is counted too.
 */
export function withPeople(state: FlowState, live: LivePerson[]): FlowState {
  const people = [
    ...live.map(({ program, therapistIds }) => ({ program, therapistIds })),
    ...state.patients
      .filter((p) => p.therapistId && p.status === "active" && !p.liveClientId)
      .map((p) => ({ program: p.program, therapistIds: p.therapistId ? [p.therapistId] : [] })),
  ];
  return {
    ...state,
    people,
    therapists: state.therapists.map((t) => {
      const theirs = people.filter((p) => p.therapistIds.includes(t.id));
      const mix: { program: Program; n: number }[] = [];
      for (const { program } of theirs) {
        const row = mix.find((m) => m.program === program);
        if (row) row.n += 1;
        else mix.push({ program, n: 1 });
      }
      return {
        ...t,
        caseload: theirs.length,
        mix: mix.sort((a, b) => b.n - a.n),
        room: Math.max(0, t.limit - theirs.length),
      };
    }),
  };
}
