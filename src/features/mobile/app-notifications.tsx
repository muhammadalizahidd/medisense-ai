"use client";

import { useEffect } from "react";
import { api, useResource } from "@/lib/live/client";
import { relativeTime } from "@/lib/live/time";
import type { NotificationDto } from "@/lib/live/types";
import { AppEmpty, AppList, AppRow, AppSheet } from "./ui";
import type { AppTab } from "./ui/tab-bar";
import type { IconRef } from "./ui/icon";

/** The signed-in person's notifications, kept live; the bell shows how many are unread. */
export function useAppNotifications(enabled: boolean) {
  return useResource<{ notifications: NotificationDto[] }>(
    enabled ? "/api/notifications" : null,
    (event) => event.type === "notification",
  );
}

/** An icon for a notification, from what it is about. */
function iconFor(n: NotificationDto): IconRef {
  const t = `${n.title} ${n.href}`.toLowerCase();
  if (/message|chat/.test(t)) return "messages";
  if (/visit|appointment|schedule|booking|book/.test(t)) return "visits";
  if (/invoice|payment|billing/.test(t)) return "invoice";
  if (/document|report|upload|file/.test(t)) return "document";
  if (/task|follow/.test(t)) return "task";
  if (/risk|alert|concern|overdue/.test(t)) return "alert";
  return "bell";
}

/**
 * The bell's panel: the latest notifications, newest first. Opening it marks them read. A row
 * whose link matches one of the app's tabs opens that tab.
 */
export function AppNotificationsSheet({
  tabs,
  onTab,
  onClose,
}: {
  tabs: AppTab[];
  onTab: (id: string) => void;
  onClose: () => void;
}) {
  const r = useAppNotifications(true);
  const list = r.data?.notifications ?? [];
  const reload = r.reload;
  const anyUnread = list.some((n) => !n.read);
  useEffect(() => {
    if (anyUnread) void api("/api/notifications", { method: "POST" }).then(reload, () => undefined);
  }, [anyUnread, reload]);
  const tabFor = (n: NotificationDto) => {
    const parts = n.href.split(/[/?#]/);
    // The website's appointments page is the app's Visits tab.
    if (parts.includes("appointments")) parts.push("visits");
    return tabs.find((t) => parts.includes(t.id))?.id ?? null;
  };

  return (
    <AppSheet title="Notifications" size="large" onClose={onClose}>
      {!r.data ? (
        <p role="status" className="py-6 text-center text-body text-ink-500">
          Loading…
        </p>
      ) : list.length === 0 ? (
        <AppEmpty icon="bell" title="No notifications">
          Updates about your visits, messages and care appear here.
        </AppEmpty>
      ) : (
        <AppList>
          {list.map((n) => {
            const tab = tabFor(n);
            return (
              <AppRow
                key={n.id}
                icon={iconFor(n)}
                tone={n.read ? "ink" : "accent"}
                title={n.title}
                titleLines={2}
                subtitle={n.body}
                subtitleLines={2}
                meta={relativeTime(n.createdAt)}
                onClick={
                  tab
                    ? () => {
                        onClose();
                        onTab(tab);
                      }
                    : undefined
                }
              />
            );
          })}
        </AppList>
      )}
    </AppSheet>
  );
}
