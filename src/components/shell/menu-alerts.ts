"use client";

import { useUnreadMessages } from "@/features/live/conversations";
import { useResource, useSession } from "@/lib/live/client";
import type { TaskRow } from "@/lib/live/coord";
import type { DocRow } from "@/lib/live/docs";
import { myOverdueTasks, docsToFinish } from "@/lib/live/workspace-counts";

/**
 * What is waiting behind each menu page, by href. The sidebar and the top navigation both read
 * it, so the two menus always show the same numbers: unread messages, notes to finish, and a
 * therapist's overdue follow-ups (the figures Today counts).
 */
export function useMenuAlerts(): Record<string, number> {
  const { user: account } = useSession();
  const therapist = account?.role === "therapist";
  const unreadMessages = useUnreadMessages(
    account?.role === "therapist" || account?.role === "admin",
  );
  const docs = useResource<{ rows: DocRow[] }>(
    therapist ? "/api/care/documentation" : null,
    (e) => e.type === "care",
  ).data;
  const followUps = useResource<{ rows: TaskRow[] }>(
    therapist ? "/api/care/coordination" : null,
    (e) => e.type === "care",
  ).data;
  // Only the three badge numbers: the full workflow loads on the screens that use it.
  const flow = useResource<{ counts: Record<string, number> }>(
    account?.role === "admin" ? "/api/care/flow?counts=1" : null,
    (e) => e.type === "care",
  ).data;
  return {
    ...(flow?.counts ?? {}),
    "/messages": unreadMessages,
    "/care/messages": unreadMessages,
    "/therapist/documentation": docs ? docsToFinish(docs.rows).length : 0,
    "/therapist/coordination": followUps ? myOverdueTasks(followUps.rows).length : 0,
  };
}
