"use client";

import { ArrowRight, ChevronDown, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useAiEnabled } from "@/components/ai/ai-switch";
import { AiIcon } from "@/components/ai/provenance";
import { useMenu } from "@/components/ai/use-menu";
import { MedisenseMark } from "@/components/ui/brand";
import { cn } from "@/lib/cn";
import { useResource, useSession } from "@/lib/live/client";
import { homeFor } from "@/lib/live/routes";
import { timeOfDay } from "@/lib/live/time";
import type { WorkspaceDto } from "@/lib/live/workspace";
import { alertsFor, isActive, navigationFor, type NavItem } from "@/lib/navigation";
import { pageAccessFor } from "@/lib/permissions/pages";
import { useDemoStore } from "@/state/demo-store";
import { dayKey } from "@/features/live/today/dates";
import { useMenuAlerts } from "./menu-alerts";
import { Notifications } from "./notifications";
import { PageGuideButton } from "./page-guide";
import { QuickAdd } from "./quick-add";
import { ThemeMenu } from "./theme-menu";
import { WorkspaceMenu } from "./workspace-menu";

type Slot = { item: NavItem; heading: string | null };

/** The count pills the sidebar shows: red for what is waiting, accent for a sample badge. */
function Pills({ item, alerts }: { item: NavItem; alerts: Record<string, number> }) {
  const alert = alertsFor(alerts, item.href);
  const count = item.badge ?? 0;
  return (
    <>
      {alert > 0 && (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-over-bg px-1.5 text-label font-semibold text-over">
          {alert}
          {item.href === "/therapist/coordination" ? (
            <span className="ml-1">overdue</span>
          ) : (
            <span className="sr-only">
              {item.href.endsWith("messages") ? " unread" : " waiting"}
            </span>
          )}
        </span>
      )}
      {count > 0 && (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-tint px-1.5 text-label font-semibold text-accent">
          {count}
        </span>
      )}
    </>
  );
}

const itemBase =
  "relative flex h-full flex-none items-center gap-1.5 px-2 text-small whitespace-nowrap transition-colors duration-(--duration-fast) hover:no-underline 2xl:gap-2 2xl:px-3";

/** The next visit still to come today, with the way to start it: a therapist's shortcut. */
function NextVisit() {
  const { user } = useSession();
  const therapist = user?.role === "therapist";
  const data = useResource<WorkspaceDto>(
    therapist ? "/api/care/workspace" : null,
    (e) => e.type === "care" || e.type === "notification",
  ).data;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!data) return null;
  const next = data.visits
    .filter(
      (v) =>
        v.status === "booked" && dayKey(v.start) === data.today && new Date(v.end).getTime() > now,
    )
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  if (!next) return null;
  const first = next.clientName.split(" ")[0];
  const href =
    next.mode === "Telehealth" ? `/telehealth/room/${next.id}` : `/therapist/sessions/${next.id}`;
  return (
    // Kept small, and left out of narrower windows, so it never pushes a menu item into More.
    <div className="hidden h-10 flex-none items-center gap-2 rounded-full bg-accent-tint pr-1 pl-3.5 text-small xl:flex">
      <span className="hidden font-semibold text-ink-900 tabular-nums 2xl:inline">
        {timeOfDay(next.start)}
      </span>
      <span className="hidden max-w-28 truncate text-ink-700 2xl:inline">{first}</span>
      <Link
        href={href}
        aria-label={`Start the visit with ${next.clientName}`}
        className="inline-flex h-8 items-center gap-1 rounded-full bg-accent-fill px-3 text-small font-semibold text-on-accent hover:bg-accent-fill-hover hover:no-underline active:scale-[0.98]"
      >
        Start
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

/**
 * Everything not in the bar, under the sidebar's own headings, with the sidebar's search. Arrow
 * keys move between the entries and Escape closes it with focus back on the button.
 */
function MoreMenu({
  slots,
  alerts,
  pathname,
}: {
  slots: Slot[];
  alerts: Record<string, number>;
  pathname: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const activeInside = slots.some((s) => isActive(pathname, s.item.href));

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

  const q = query.trim().toLowerCase();
  const shown = q
    ? slots.filter((s) => `${s.heading ?? ""} ${s.item.label}`.toLowerCase().includes(q))
    : slots;

  function arrows(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const entries = Array.from(
      panel.current?.querySelectorAll<HTMLElement>("input, a[role='menuitem']") ?? [],
    );
    const at = entries.indexOf(document.activeElement as HTMLElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    const next = entries[(at + step + entries.length) % entries.length];
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  return (
    <div className="relative h-full flex-none">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setQuery("");
        }}
        className={cn(
          itemBase,
          "cursor-pointer",
          activeInside
            ? "font-semibold text-accent shadow-[inset_0_-3px_0_var(--color-accent-fill)]"
            : "font-medium text-ink-700 hover:bg-sunken hover:text-ink-900",
        )}
      >
        More
        <ChevronDown
          className={cn(
            "size-4 transition-transform duration-(--duration-fast)",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          ref={panel}
          role="menu"
          aria-label="More pages"
          onKeyDown={arrows}
          className="absolute top-[calc(100%-0.5rem)] right-0 z-30 max-h-[70vh] w-72 overflow-y-auto rounded-card border border-border bg-raised p-1.5 text-ink-900 shadow-overlay"
        >
          <label className="mb-1 flex h-9 items-center gap-2 rounded-control border border-border bg-surface px-2.5 focus-within:border-accent focus-within:shadow-focus">
            <Search className="size-4 flex-none text-ink-500" aria-hidden="true" />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the menu"
              aria-label="Search the menu"
              className="min-w-0 flex-1 border-0 bg-transparent text-small outline-none focus-visible:shadow-none"
            />
          </label>
          {shown.length === 0 && (
            <p className="px-2.5 py-2 text-small text-ink-500">No page matches.</p>
          )}
          {shown.map(({ item, heading }, at) => {
            const showHeading = heading !== (shown[at - 1]?.heading ?? null) && heading;
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <div key={`${heading}-${item.href}`}>
                {showHeading && <p className="px-2.5 pt-2 pb-1 label-caps">{heading}</p>}
                <Link
                  href={item.href}
                  role="menuitem"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex h-9 items-center gap-2.5 rounded-control px-2.5 text-small hover:no-underline",
                    active
                      ? "bg-accent-tint font-semibold text-accent"
                      : "font-medium text-ink-900 hover:bg-canvas",
                  )}
                >
                  <Icon
                    className="size-4.5 flex-none text-ink-500"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  <Pills item={item} alerts={alerts} />
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * The menu along the top, the default for every staff page; the sidebar is the other choice.
 * Its pages come from the same list as the sidebar (`navigationFor`), so the two never drift.
 * The role's first section sits in the bar and the rest under More. When the window is too
 * narrow, items move into More from the right, one at a time, so the bar never wraps or scrolls.
 */
export function TopNav({ onAsk }: { onAsk: () => void }) {
  const pathname = usePathname();
  const role = useDemoStore((s) => s.role);
  const { user: account } = useSession();
  const ai = useAiEnabled();
  const alerts = useMenuAlerts();
  const groups = useMenu(
    navigationFor(role, account?.role === "admin" ? pageAccessFor(account) : null, {
      liveOnly: Boolean(account),
    }),
  );
  // The admin menu is short enough that every working section belongs in the bar.
  const inBarGroups = useMemo(
    () => (account?.role === "admin" ? groups.filter((g) => g.live) : groups.slice(0, 1)),
    [groups, account?.role],
  );
  const barItems = useMemo(() => inBarGroups.flatMap((g) => g.items), [inBarGroups]);
  const rest = useMemo<Slot[]>(
    () =>
      groups
        .filter((g) => !inBarGroups.includes(g))
        .flatMap((g) =>
          g.items.map((item) => ({
            item,
            heading: g.live || g.more ? g.group : `${g.group} · Sample`,
          })),
        ),
    [groups, inBarGroups],
  );

  const measure = useRef<HTMLDivElement>(null);
  const lane = useRef<HTMLElement>(null);
  const [fit, setFit] = useState<number | null>(null);
  useLayoutEffect(() => {
    const fitItems = () => {
      const lanePx = lane.current?.clientWidth ?? 0;
      const widths = Array.from(measure.current?.children ?? []).map(
        (c) => (c as HTMLElement).offsetWidth,
      );
      const moreWidth = widths.pop() ?? 0;
      const total = widths.reduce((a, b) => a + b, 0);
      if (total + (rest.length ? moreWidth : 0) <= lanePx) {
        setFit(widths.length);
        return;
      }
      let used = moreWidth;
      let n = 0;
      for (const w of widths) {
        if (used + w > lanePx) break;
        used += w;
        n += 1;
      }
      setFit(n);
    };
    fitItems();
    const observer = new ResizeObserver(fitItems);
    if (lane.current) observer.observe(lane.current);
    if (measure.current) observer.observe(measure.current);
    return () => observer.disconnect();
  }, [barItems, rest.length, alerts]);

  const count = fit ?? barItems.length;
  const inBar = barItems.slice(0, count);
  const moved: Slot[] = barItems
    .slice(count)
    .map((item) => ({ item, heading: groups[0] && rest.length ? "Everyday" : null }));
  const more = [...moved, ...rest];
  const home = account ? homeFor(account.role) : "/";

  return (
    <header
      data-top-only
      className="sticky top-0 z-20 hidden h-(--topnav-h) items-center gap-3 border-b border-border bg-surface px-4 md:flex xl:px-8 print:hidden"
    >
      <Link
        href={home}
        aria-label="Medisense home"
        className="flex flex-none items-center gap-2 text-ink-900 hover:text-ink-900 hover:no-underline"
      >
        <MedisenseMark className="h-8" />
        <span className="hidden text-section font-bold lg:inline">Medisense</span>
      </Link>

      <nav
        aria-label="Primary"
        data-tour="menu"
        ref={lane}
        className="relative flex h-full min-w-0 flex-1 items-stretch"
      >
        <div className="flex h-full min-w-0 items-stretch overflow-hidden">
          {inBar.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  itemBase,
                  active
                    ? "bg-accent-tint font-semibold text-accent shadow-[inset_0_-3px_0_var(--color-accent-fill)]"
                    : "font-medium text-ink-700 hover:bg-sunken hover:text-ink-900",
                )}
              >
                <Icon className="size-4.5 flex-none" strokeWidth={1.75} aria-hidden="true" />
                {item.label}
                <Pills item={item} alerts={alerts} />
              </Link>
            );
          })}
        </div>
        {more.length > 0 && <MoreMenu slots={more} alerts={alerts} pathname={pathname} />}
        {/* Off-screen copy of every entry, only to measure how many fit. */}
        <div
          ref={measure}
          aria-hidden="true"
          className="pointer-events-none invisible absolute top-0 left-0 flex h-0 overflow-hidden"
        >
          {barItems.map((item) => (
            <span key={item.href} className={cn(itemBase, "font-semibold")}>
              <item.icon className="size-4.5 flex-none" aria-hidden="true" />
              {item.label}
              <Pills item={item} alerts={alerts} />
            </span>
          ))}
          <span className={cn(itemBase, "font-semibold")}>
            More <ChevronDown className="size-4" aria-hidden="true" />
          </span>
        </div>
      </nav>

      <div className="flex flex-none items-center gap-1">
        <NextVisit />
        {ai && (
          <button
            type="button"
            data-ai-only
            data-tour="ask"
            onClick={onAsk}
            aria-label="Ask Medisense"
            aria-keyshortcuts="Control+K Meta+K"
            title="Ask Medisense (Ctrl+K)"
            className="ml-1 flex size-10 cursor-pointer items-center justify-center rounded-full text-ink-700 transition-colors duration-(--duration-fast) hover:bg-sunken hover:text-ink-900"
          >
            <AiIcon className="size-5" />
          </button>
        )}
        <QuickAdd />
        <PageGuideButton />
        <ThemeMenu />
        <Notifications />
        <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-border sm:block" />
        <WorkspaceMenu compact />
      </div>
    </header>
  );
}
