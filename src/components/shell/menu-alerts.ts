"use client";

import { useUnreadMessages } from "@/features/live/conversations";
import { useResource, useSession } from "@/lib/live/client";
import type { TaskRow } from "@/lib/live/coord";
import type { WorkspaceDto } from "@/lib/live/workspace";
import { myFollowUps, notesToFinish } from "@/lib/live/workspace-counts";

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
  const workspace = useResource<WorkspaceDto>(
    therapist ? "/api/care/workspace" : null,
    (e) => e.type === "care" || e.type === "notification",
  ).data;
  const followUps = useResource<{ rows: TaskRow[] }>(
    therapist ? "/api/care/coordination" : null,
    (e) => e.type === "care",
  ).data;
  return {
    "/messages": unreadMessages,
    "/care/messages": unreadMessages,
    "/therapist/documentation": workspace ? notesToFinish(workspace).length : 0,
    "/therapist/coordination": followUps
      ? myFollowUps(followUps.rows).filter((r) => r.overdue).length
      : 0,
  };
}
