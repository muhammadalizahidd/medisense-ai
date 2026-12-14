import type { TaskRow } from "./coord";
import type { WorkspaceDto } from "./workspace";

/* One definition for the sidebar badges, Today and the pages they open, so the figures agree. */

export const notesToFinish = (ws: WorkspaceDto) => ws.notes.filter((n) => n.status !== "Signed");

export const isOpenTask = (r: TaskRow) => r.status !== "Completed" && r.status !== "Cancelled";

/** The therapist's own follow-ups, as the Follow-ups page lists them: AI suggestions aren't tasks. */
export const myFollowUps = (rows: TaskRow[]) =>
  rows.filter((r) => r.mine && r.suggestion !== "pending" && isOpenTask(r));
