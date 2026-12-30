"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { api, useLiveEvents, useResource, useSession } from "@/lib/live/client";
import { toast } from "@/components/ui/toast";
import { relativeTime } from "@/lib/live/time";
import type { NotificationDto } from "@/lib/live/types";
import { useUnreadMessages } from "@/features/live/conversations";
import { useDemoStore } from "@/state/demo-store";

export function Notifications() {
  const role = useDemoStore((s) => s.role);
  const all = useDemoStore((s) => s.story.notices);
  const markRead = useDemoStore((s) => s.markNoticesRead);
  const notices = all.filter((n) => n.to === role);
  const { user } = useSession();
  const live = useResource<{ notifications: NotificationDto[] }>(
    user ? "/api/notifications" : null,
    (event) => event.type === "notification",
  );
  const liveNotes = user ? (live.data?.notifications ?? []) : [];
  const liveUnread = liveNotes.filter((n) => !n.read).length;
  const unreadMessages = useUnreadMessages(user?.role === "therapist" || user?.role === "admin");
  const unread = notices.filter((n) => !n.read).length + liveUnread + unreadMessages;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // A new notification pops up at once, so nobody has to notice a dot to know something arrived.
  useLiveEvents((event) => {
    if (event.type === "notification")
      toast(event.payload.title, { tone: "info", detail: "Open the bell to see it." });
  }, Boolean(user));

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-label={unread ? `${unread} new notifications` : "Notifications"}
        onClick={() => {
          if (!open) {
            markRead(role);
            if (liveUnread)
              void api("/api/notifications", { method: "POST" }).then(live.reload, () => undefined);
          }
          setOpen(!open);
        }}
        className={cn(
          "relative flex size-10 cursor-pointer items-center justify-center rounded-full transition-colors duration-(--duration-fast)",
          unread > 0
            ? "bg-over-bg text-over hover:bg-over-bg"
            : "text-ink-700 hover:bg-sunken hover:text-ink-900",
        )}
      >
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-ping rounded-full bg-over-bg motion-reduce:hidden"
            style={{ animationIterationCount: 3 }}
          />
        )}
        <Bell className="relative size-5" strokeWidth={2} aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-over px-1 text-caption font-bold text-on-accent ring-2 ring-topbar"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          ref={panel}
          className="absolute top-12 right-0 z-30 w-96 overflow-hidden rounded-card border border-border bg-raised shadow-overlay"
        >
          <div className="flex items-center justify-between gap-3 bg-sunken px-4 py-3">
            <h2 className="flex items-center gap-2 text-section font-semibold">
              <Bell className="size-4.5 text-accent" aria-hidden="true" /> Notifications
            </h2>
            {unread > 0 && (
              <span className="rounded-full bg-over px-2 py-0.5 text-caption font-bold text-on-accent">
                Needs you: {unread}
              </span>
            )}
          </div>
          {unreadMessages > 0 && (
            <Link
              href={
                user?.role === "admin"
                  ? "/care/messages"
                  : user?.role === "client"
                    ? "/patient/messages"
                    : "/messages"
              }
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 border-t border-border bg-accent-tint px-4 py-2.5 text-small font-semibold text-ink-900 hover:no-underline"
            >
              <span className="size-2 rounded-full bg-over-dot" aria-hidden="true" />
              {unreadMessages} unread {unreadMessages === 1 ? "message" : "messages"}
            </Link>
          )}
          {liveNotes.length > 0 && (
            <ul className="max-h-[26rem] overflow-y-auto">
              {liveNotes.map((n) => (
                <li key={n.id} className="border-t border-border">
                  <Link
                    href={
                      // On the website a patient's news opens the website, not the phone app.
                      user?.role === "client" && n.href.startsWith("/mobile/patient")
                        ? "/patient/home"
                        : n.href
                    }
                    onClick={() => setOpen(false)}
                    className={cn(
                      "relative flex gap-3 px-4 py-3 text-ink-900 hover:bg-canvas hover:no-underline",
                      !n.read && "bg-accent-tint",
                    )}
                  >
                    {!n.read && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-accent-fill"
                      />
                    )}
                    <span className="grid size-9 flex-none place-items-center rounded-full bg-surface text-accent shadow-lift">
                      <Bell className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-small font-semibold">{n.title}</span>
                      <span className="block text-caption text-ink-700">{n.body}</span>
                      <span className="mt-0.5 block text-caption text-ink-500">
                        {relativeTime(n.createdAt)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {(liveNotes.length > 0 || unreadMessages > 0) &&
          notices.length === 0 ? null : notices.length === 0 ? (
            <p className="border-t border-border px-4 py-4 text-small text-ink-700">
              Nothing new. Reminders and escalations will appear here.
            </p>
          ) : (
            <ul>
              {notices.map((n) => (
                <li key={n.id} className="border-t border-border">
                  <Link
                    href={n.href}
                    onClick={() => setOpen(false)}
                    className="block px-4 py-2.5 text-small text-ink-900 hover:bg-canvas hover:no-underline"
                  >
                    {n.text}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
