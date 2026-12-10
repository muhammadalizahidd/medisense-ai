"use client";

import { PageGuideButton } from "./page-guide";
import { WelcomeTour } from "./welcome-tour";
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  ChevronRight,
  HeartPulse,
  History,
  Stethoscope,
  Tablet,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAiEnabled, useAiText } from "@/components/ai/ai-switch";
import { AiIcon } from "@/components/ai/provenance";
import { cn } from "@/lib/cn";
import { api, useLiveEvents, useResource, useSession } from "@/lib/live/client";
import { toast } from "@/components/ui/toast";
import { relativeTime } from "@/lib/live/time";
import type { NotificationDto } from "@/lib/live/types";
import { isStandalone, routeMeta } from "@/lib/navigation";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { useUnreadMessages } from "@/features/live/conversations";
import { useDemoStore } from "@/state/demo-store";
import { QuickAdd } from "./quick-add";
import { ShellDate } from "./shell-date";
import { ThemeMenu } from "./theme-menu";
import { WorkspaceMenu } from "./workspace-menu";

/** Both open only on a click, so their code (the assistant alone is 500+ lines) loads then. */
const AssistantPanel = dynamic(() => import("./assistant-panel").then((m) => m.AssistantPanel), {
  ssr: false,
});
const AuditDrawer = dynamic(() => import("./audit-drawer").then((m) => m.AuditDrawer), {
  ssr: false,
});

function Notifications() {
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
                {unread} new
              </span>
            )}
          </div>
          {unreadMessages > 0 && (
            <Link
              href={user?.role === "admin" ? "/care/messages" : "/messages"}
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
                    href={n.href}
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

/**
 * Back on every page but the home page: to the page before, or one level up when this page was
 * opened directly (a new tab or a link from outside).
 */
function BackButton({ pathname }: { pathname: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(pathname.split("/").slice(0, -1).join("/") || "/");
      }}
      className="flex h-9 flex-none cursor-pointer items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 text-small font-medium text-ink-700 transition-colors duration-(--duration-fast) hover:text-ink-900 active:scale-[0.98]"
    >
      <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
      Back
    </button>
  );
}

/**
 * Pages without the floating Ask: the assistant itself, chats (the send button sits at the bottom
 * right) and telehealth calls. The top bar field still opens Ask there.
 */
const NO_FLOATING_ASK = ["/assistant", "/messages", "/care/messages", "/telehealth"];

export function TopBar() {
  const pathname = usePathname();
  const { section, page } = routeMeta(pathname);
  const ai = useAiEnabled();
  const text = useAiText();
  const askField = useRef<HTMLInputElement>(null);

  // Cmd/Ctrl+K jumps to Ask Medisense from anywhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        askField.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const auditOpen = useDemoStore((s) => s.auditOpen);
  const setAuditOpen = useDemoStore((s) => s.setAuditOpen);
  const [assistant, setAssistant] = useState<{ open: boolean; question: string; key: number }>({
    open: false,
    question: "",
    key: 0,
  });
  const [draftQuestion, setDraftQuestion] = useState("");
  const closeAssistant = useCallback(() => setAssistant((a) => ({ ...a, open: false })), []);
  // Switched off while open: the panel closes, and stays closed if it comes back on.
  if (!ai && assistant.open) setAssistant((a) => ({ ...a, open: false }));

  if (isStandalone(pathname)) return null;

  function openAssistant(question: string) {
    setAssistant((a) => ({ open: true, question, key: a.key + 1 }));
    setDraftQuestion("");
  }

  return (
    <>
      <header className="sticky top-0 z-20 flex min-h-(--topbar-h) items-center justify-between gap-4 border-b border-border bg-topbar px-4 py-2 md:px-6 xl:pr-6 xl:pl-8 print:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          {pathname !== "/" && <BackButton pathname={pathname} />}
          <nav
            aria-label="Breadcrumb"
            className="hidden min-w-0 items-center gap-1.5 text-small sm:flex"
          >
            <span className="hidden text-ink-500 2xl:inline">{text(section)}</span>
            <ChevronRight
              className="hidden size-3.5 flex-none text-ink-500 2xl:block"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span className="max-w-48 truncate font-medium text-ink-900" aria-current="page">
              {text(page)}
            </span>
          </nav>

          <form
            data-ai-only
            data-tour="ask"
            onSubmit={(e) => {
              e.preventDefault();
              openAssistant(draftQuestion);
            }}
            className="hidden h-9 max-w-115 min-w-56 flex-1 items-center gap-2 rounded-control border border-border bg-surface pr-1.5 pl-3 text-ink-500 focus-within:border-accent focus-within:shadow-focus lg:flex"
          >
            <AiIcon className="size-4" />
            <input
              ref={askField}
              type="text"
              value={draftQuestion}
              onChange={(e) => setDraftQuestion(e.target.value)}
              aria-label="Ask Medisense"
              aria-keyshortcuts="Control+K Meta+K"
              placeholder="Ask Medisense about patients, referrals, visits…"
              className="min-w-0 flex-1 border-0 bg-transparent text-small text-ink-900 outline-none placeholder:text-ink-500 focus-visible:shadow-none"
            />
            <kbd className="hidden rounded-tag border border-border px-1.5 font-mono text-label text-ink-500 2xl:block">
              ⌘K
            </kbd>
            <button
              type="submit"
              className="group inline-flex h-7 flex-none cursor-pointer items-center gap-1 rounded-tag bg-accent-fill px-2.5 text-caption font-semibold text-on-accent shadow-lift transition-all duration-(--duration-fast) hover:-translate-y-px hover:bg-accent-fill-hover active:scale-95"
            >
              Ask
              <ArrowUpRight
                className="size-3.5 transition-transform duration-(--duration-fast) group-hover:translate-x-px group-hover:-translate-y-px"
                aria-hidden="true"
              />
            </button>
          </form>
        </div>

        <div className="flex flex-none items-center justify-end gap-1">
          <AppLinks />
          <PageGuideButton />
          <QuickAdd />

          <Notifications />

          <button
            type="button"
            aria-label="Open audit trail"
            onClick={() => setAuditOpen(true)}
            className="flex size-9 cursor-pointer items-center justify-center rounded-control text-ink-700 transition-colors duration-(--duration-fast) hover:bg-sunken hover:text-ink-900"
          >
            <History className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </button>

          <ThemeMenu />

          <ShellDate className="hidden text-small whitespace-nowrap text-ink-700" />

          <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-border sm:block" />
          <WorkspaceMenu />
        </div>
      </header>

      <WelcomeTour />
      {auditOpen && <AuditDrawer open onClose={() => setAuditOpen(false)} />}
      {/* A floating Ask on every web page, at the bottom right; not on phone widths for now, and not
          where a composer or call controls sit at the bottom right. Not on the
          assistant's own page, and hidden while the panel is open. */}
      {ai && !assistant.open && !NO_FLOATING_ASK.some((r) => pathname.startsWith(r)) && (
        <button
          type="button"
          data-ai-only
          onClick={() => openAssistant("")}
          aria-label="Ask Medisense"
          title="Ask Medisense AI"
          className="group fixed right-6 bottom-6 z-30 hidden h-12 cursor-pointer items-center gap-2 rounded-full bg-accent-fill pr-4 pl-3.5 text-small font-semibold text-on-accent shadow-overlay ring-4 ring-surface transition-[transform,background-color] duration-(--duration-fast) ease-(--ease-out) hover:-translate-y-0.5 hover:bg-accent-fill-hover active:scale-[0.97] motion-reduce:transition-none md:inline-flex print:hidden"
        >
          <AiIcon className="size-5" />
          Ask
          <ArrowUpRight
            className="size-4 transition-transform duration-(--duration-fast) group-hover:translate-x-px group-hover:-translate-y-px"
            aria-hidden="true"
          />
        </button>
      )}
      {ai && assistant.open && (
        <AssistantPanel
          key={assistant.key}
          initialQuestion={assistant.question}
          onClose={closeAssistant}
        />
      )}
    </>
  );
}

const APPS = [
  { href: "/mobile/staff", label: "Admin app", short: "Admin", icon: Tablet },
  { href: "/mobile/therapist", label: "Therapist app", short: "Therapist", icon: Stethoscope },
  { href: "/mobile/patient", label: "Patient app", short: "Patient", icon: HeartPulse },
] as const;

/** The mobile apps, up in the header where they are easy to find; only those this person opens. */
function AppLinks() {
  const { user } = useSession();
  if (user?.role !== "admin") return null;
  const access = pageAccessFor(user);
  const shown = APPS.filter((a) => canOpenPage(a.href, access));
  if (!shown.length) return null;
  return (
    <nav
      aria-label="Apps"
      className="mr-1 hidden items-center gap-1 rounded-full border border-accent/30 bg-accent-tint p-1 lg:flex 2xl:pl-3"
    >
      <span className="mr-1 hidden label-caps text-accent 2xl:inline">Apps</span>
      {shown.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          title={`Open the ${a.label}`}
          className="group flex h-8 items-center gap-1.5 rounded-full bg-surface pr-3 pl-1 text-caption font-semibold text-ink-900 shadow-lift ring-1 ring-border transition-all duration-(--duration-fast) hover:-translate-y-px hover:text-accent hover:no-underline hover:ring-accent/50 active:scale-[0.98]"
        >
          <span className="grid size-6 place-items-center rounded-full bg-accent-fill text-on-accent transition-transform group-hover:scale-105">
            <a.icon className="size-3.5" aria-hidden="true" />
          </span>
          <span className="hidden xl:inline">{a.short}</span>
          <span className="sr-only xl:hidden">{a.label}</span>
        </Link>
      ))}
    </nav>
  );
}
