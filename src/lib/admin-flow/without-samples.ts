import { closeOffId } from "./roll";
import { seedFlow } from "./seed";
import { isoOfDay } from "./time";
import type { FlowState } from "./types";

const LISTS = [
  "patients",
  "visits",
  "referrals",
  "pastReferrals",
  "changes",
  "bookingRequests",
  "missed",
  "closeOff",
  "incidents",
  "appRequests",
  "texts",
  "leave",
  "hoursRequests",
  "closures",
  "audit",
  "notices",
  "tasks",
] as const satisfies readonly (keyof FlowState)[];

type Row = { id: string; liveId?: unknown; liveClientId?: unknown };
type Reminder = FlowState["reminders"][number];

const reminderKey = (r: Reminder) => [r.therapistId, r.text, r.sub, r.by].join("|");

/**
 * The state without its made-up starting records. A record goes only when it came with the starting
 * data and nothing has tied it to a real one since; the staff, their hours and every setting stay.
 */
export function withoutSamples(state: FlowState, sample: FlowState = seedFlow()): FlowState {
  const next: FlowState = { ...state };
  for (const key of LISTS) {
    const rows = state[key] as Row[] | undefined;
    if (!rows) continue;
    const made = new Set(((sample[key] ?? []) as Row[]).map((r) => r.id));
    const left = rows.filter((r) => !made.has(r.id) || r.liveId || r.liveClientId);
    Object.assign(next, { [key]: left });
  }
  // Example visits made on a later day than this sample carry other numbers, but keep their mark.
  next.visits = next.visits.filter((v) => !v.example || v.liveId);
  const visits = new Set(next.visits.map((v) => closeOffId(v.id)));
  next.closeOff = next.closeOff.filter((c) => visits.has(c.id));
  const reminders = new Set(sample.reminders.map(reminderKey));
  next.reminders = state.reminders.filter((r) => !reminders.has(reminderKey(r)));
  // The oversight figures are counted from the real clinical records when the state is read.
  next.clinical = [];
  const sameMonth = !state.startedOn || state.startedOn.slice(0, 7) === isoOfDay(0).slice(0, 7);
  const less = (key: keyof FlowState["month"]) =>
    sameMonth ? Math.max(0, state.month[key] - sample.month[key]) : state.month[key];
  next.month = {
    dna: less("dna"),
    cancelled: less("cancelled"),
    shortNotice: less("shortNotice"),
    rebookedWeek: less("rebookedWeek"),
  };
  next.doneToday = Math.max(0, state.doneToday - sample.doneToday);
  return next;
}
