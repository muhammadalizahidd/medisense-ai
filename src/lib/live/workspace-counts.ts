import type { TaskRow } from "./coord";
import type { DocRow } from "./docs";
import { followUps } from "./follow-ups";
import type { WorkspaceDto } from "./workspace";

/* One definition for the sidebar badges, Today and the pages they open, so the figures agree. */

export const notesToFinish = (ws: WorkspaceDto) => ws.notes.filter((n) => n.status !== "Signed");

/** What the Notes page lists under To finish; the menu badge and Today count the same rows. */
export const docsToFinish = (rows: DocRow[]) =>
  rows.filter((r) => !["Signed", "Addendum", "Awaiting Co-sign"].includes(r.status));

/** Days since a visit, for "oldest 3 days". */
export const daysSince = (iso: string, now: number) =>
  Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000));

export const isOpenTask = (r: TaskRow) => r.status !== "Completed" && r.status !== "Cancelled";

/** The therapist's own open tasks, as the Tasks page lists them: AI suggestions aren't tasks. */
export const myFollowUps = (rows: TaskRow[]) =>
  followUps(
    rows.filter((r) => r.mine && isOpenTask(r)),
    Date.now(),
  ).map((f) => f.task);

/** Overdue is past its due day in Brisbane, the same test the Tasks page uses. */
export const myOverdueTasks = (rows: TaskRow[]) =>
  followUps(myFollowUps(rows), Date.now()).filter((f) => f.daysLate > 0);
