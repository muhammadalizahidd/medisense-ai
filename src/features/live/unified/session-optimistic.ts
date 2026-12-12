import type { AttendeeRec, InterventionRec, SessionFull } from "@/lib/live/sessions";
import { GAS_UNIT } from "@/lib/live/tplan";

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const str = (x: unknown) => (typeof x === "string" ? x : "");

/**
 * What a session action will change, applied to the screen before the server answers (or while
 * the change waits offline). Only the session window's own actions are covered; anything else
 * leaves the session as the server last sent it.
 */
export function applySessionAction(s: SessionFull, body: unknown): SessionFull {
  if (!isObj(body)) return s;
  switch (body.type) {
    case "attendee": {
      if (!isObj(body.attendee)) return s;
      const a = body.attendee as AttendeeRec;
      return {
        ...s,
        attendees: [...s.attendees.filter((x) => x.role !== a.role || x.name !== a.name), a],
      };
    }
    case "check-in":
      return {
        ...s,
        identity: { identity: true, location: true, by: s.therapist, at: new Date().toISOString() },
        attendance: ["Scheduled", "Confirmed", "Arrived"].includes(s.attendance)
          ? "In Progress"
          : s.attendance,
        safety: {
          ...s.safety,
          status: (str(body.safety) || s.safety.status) as SessionFull["safety"]["status"],
          detail: str(body.safetyDetail),
        },
      };
    case "safety":
      return {
        ...s,
        safety: {
          ...s.safety,
          status: (str(body.status) || s.safety.status) as SessionFull["safety"]["status"],
          detail: str(body.detail),
        },
      };
    case "end":
      return {
        ...s,
        attendance: body.partial ? "Partially Completed" : "Completed",
        actualEnd: s.actualEnd ?? new Date().toISOString(),
      };
    case "note":
      if (body.sign) return s;
      return { ...s, note: { ...s.note, subjective: str(body.subjective) } };
    case "intervention": {
      if (!isObj(body.intervention)) return s;
      const x = body.intervention;
      if (x.unit !== GAS_UNIT || !Array.isArray(x.goalIds)) return s;
      const goalId = str(x.goalIds[0]);
      const old = s.interventions.find((r) => r.unit === GAS_UNIT && r.goalIds.includes(goalId));
      const rec: InterventionRec = {
        ...(old ?? (x as unknown as InterventionRec)),
        id: old?.id ?? `local-${goalId}`,
        goalIds: [goalId],
        unit: GAS_UNIT,
        result: str(x.result),
        narrative: str(x.narrative),
        response: str(x.response),
      };
      return {
        ...s,
        interventions: [...s.interventions.filter((r) => r !== old), rec],
      };
    }
    default:
      return s;
  }
}
