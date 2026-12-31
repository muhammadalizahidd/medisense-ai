"use client";

import { ChevronDown, LogOut, Search, X } from "lucide-react";
import { confirmSignOut } from "@/components/shell/sign-out-confirm";
import { MedisenseMark } from "@/components/ui/brand";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useMenu } from "@/components/ai/use-menu";
import { caseNotes } from "@/data/case-note";
import { cn } from "@/lib/cn";
import {
  alertsFor,
  hubOf,
  isActive,
  isStandalone,
  navigationFor,
  roleUsers,
  subLinkOf,
  subLinks,
  type SubLink,
} from "@/lib/navigation";
import { pageAccessFor } from "@/lib/permissions/pages";
import { preload, useSession } from "@/lib/live/client";
import { defaultSystemFilters, systemOverviewUrl } from "@/lib/live/system-reports";
import { useDemoStore } from "@/state/demo-store";
import { photoFor } from "@/lib/avatars";
import { useMenuAlerts } from "./menu-alerts";

export const darkFocus = { "--shadow-focus": "var(--shadow-focus-dark)" } as CSSProperties;

// v3: every admin group starts open again, so an older saved list would mean the opposite.
const COLLAPSED_KEY = "ms-nav-collapsed-v3";

const roleName = (role: string) => `${role.charAt(0).toUpperCase()}${role.slice(1)}`;

const collapsedListeners = new Set<() => void>();

/** The saved value as a string, so the snapshot stays stable between renders. */
function readCollapsed(): string {
  try {
    return localStorage.getItem(COLLAPSED_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function subscribeCollapsed(listener: () => void) {
  collapsedListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    collapsedListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * Groups a person has folded away, remembered on this device. The server (and the first client
 * render) shows every group open, so hydration matches; the saved state applies right after.
 */
/** What the therapist's seven everyday pages read first. */
const THERAPIST_PAGES = [
  "/api/care/workspace",
  "/api/care/therapist",
  "/api/care/schedule/mine",
  "/api/visits",
  "/api/care/documentation",
  "/api/care/coordination",
  "/api/care/progress",
];

function useCollapsed() {
  const raw = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => "[]");
  let collapsed: string[] = [];
  try {
    collapsed = JSON.parse(raw) as string[];
  } catch {
    // Ignore a damaged saved value.
  }
  function toggle(group: string) {
    const next = collapsed.includes(group)
      ? collapsed.filter((g) => g !== group)
      : [...collapsed, group];
    try {
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
    } catch {
      // Private windows can block storage.
    }
    collapsedListeners.forEach((l) => l());
  }
  return [collapsed, toggle] as const;
}

/** A link is found by its own name, or by the name of a tab on its page. */
const linkMatches = (link: SubLink, q: string) =>
  [link.label, ...link.tabs.map((t) => t.label)].some((n) => n.toLowerCase().includes(q));

/**
 * Labelled sidebar from 1280 px, an icon rail down to 768 px, and a tab bar below that.
 * "Live care" (the real workflow) comes first; the other groups run on sample data and say so.
 */
export function Sidebar() {
  const pathname = usePathname();
  const role = useDemoStore((s) => s.role);
  const user = roleUsers[role];
  const notes = useDemoStore((s) => s.caseNotes);
  const notesLeft = caseNotes.filter((c) => notes[c.id]?.mode !== "approved").length;
  const { user: account, loading: sessionLoading } = useSession();
  // Once the page in front of them has loaded, the other everyday pages load quietly behind it, so
  // each opens at once the first time too.
  const therapist = account?.role === "therapist";
  useEffect(() => {
    if (!therapist) return undefined;
    const t = setTimeout(() => preload(THERAPIST_PAGES), 2500);
    return () => clearTimeout(t);
  }, [therapist]);
  // The reports overview loads behind the page for anyone who can open it, for this month (the
  // period it opens on).
  const readsReports =
    account?.role === "admin" && account.permissions.includes("reports.detail.scheduling");
  useEffect(() => {
    if (!readsReports) return undefined;
    const t = setTimeout(() => preload([systemOverviewUrl(defaultSystemFilters())]), 4000);
    return () => clearTimeout(t);
  }, [readsReports]);
  // A therapist's menu shows what is waiting: the same figures Today counts.
  const waiting = useMenuAlerts();
  const [searching, setSearching] = useState(false);
  const [collapsed, toggle] = useCollapsed();
  /** Entries whose links were opened or shut by hand; otherwise they open on their own pages. */
  const [linksOpen, setLinksOpen] = useState<Record<string, boolean>>({});
  const router = useRouter();
  const menu = useRef<HTMLElement>(null);
  // Links under an entry can sit below the fold; the page that is open is always in view.
  useEffect(() => {
    menu.current?.querySelector("ul [aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [pathname, sessionLoading]);
  const [query, setQuery] = useState("");
  const access = account?.role === "admin" ? pageAccessFor(account) : null;
  const all = useMenu(navigationFor(role, access, { liveOnly: Boolean(account) }));
  const linksOf = (href: string) => {
    const links = role === "Admin" ? subLinks(hubOf(href), access) : [];
    return links.length > 1 ? links : [];
  };

  if (isStandalone(pathname)) return null;

  // Search matches a page's own name or its section's, so "finance" lists the whole section.
  const q = query.trim().toLowerCase();
  const groups = q
    ? all
        .map((g) => ({
          ...g,
          items: g.items.filter(
            (i) =>
              `${g.group} ${i.label}`.toLowerCase().includes(q) ||
              linksOf(i.href).some((l) => linkMatches(l, q)),
          ),
        }))
        .filter((g) => g.items.length > 0)
    : all;
  const firstItem = q ? groups[0]?.items[0] : undefined;
  // A search that names one of the links opens that link, not the section's first page.
  const firstMatch =
    firstItem && !firstItem.label.toLowerCase().includes(q)
      ? (linksOf(firstItem.href).find((l) => linkMatches(l, q)) ?? firstItem)
      : firstItem;

  const renderGroup = ({ group, items, live, more, bottom }: (typeof all)[number]) => {
    // "More" starts folded and opens on a click, or when the page shown is one of its own.
    const startsFolded = more;
    const open = startsFolded && items.some((i) => isActive(pathname, i.href));
    // A therapist's everyday pages, the first admin group and Settings need no heading over them,
    // and so never fold away.
    const headless = (therapist && live && !more) || bottom || group === "Home";
    const folded =
      !headless &&
      !q &&
      !open &&
      (startsFolded ? !collapsed.includes(group) : collapsed.includes(group));
    return (
      <div key={group} className="flex flex-col gap-0.5">
        {headless ? null : live && !more ? (
          <button
            type="button"
            aria-expanded={!folded}
            aria-label={`${group}: ${folded ? "show" : "hide"} pages`}
            onClick={() => toggle(group)}
            className="hidden h-7 cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 text-label font-semibold tracking-[0.08em] text-sidebar-muted uppercase hover:text-sidebar-ink xl:flex"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <i aria-hidden="true" className="size-1.5 flex-none rounded-full bg-live-dot" />
              <span className="truncate">{group}</span>
            </span>
            <ChevronDown
              className={cn(
                "size-3.5 flex-none transition-transform duration-(--duration-fast) motion-reduce:transition-none",
                folded && "-rotate-90",
              )}
              aria-hidden="true"
            />
          </button>
        ) : (
          <button
            type="button"
            aria-expanded={!folded}
            onClick={() => toggle(group)}
            className="hidden h-7 cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 text-label font-semibold tracking-[0.08em] text-sidebar-muted uppercase hover:text-sidebar-ink xl:flex"
          >
            <span className="truncate">{group}</span>
            <span className="flex items-center gap-1.5 font-medium tracking-normal normal-case">
              {more ? `${items.length} pages` : "Sample"}
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform duration-(--duration-fast)",
                  folded && "-rotate-90",
                )}
                aria-hidden="true"
              />
            </span>
          </button>
        )}
        {items.map(({ href, label, icon: Icon, badge }) => {
          const active = isActive(pathname, href);
          const count = href.startsWith("/case-notes") ? notesLeft : badge;
          const alert = alertsFor(waiting, href);
          const links = linksOf(href);
          const found = q ? links.filter((l) => linkMatches(l, q)) : [];
          const expanded = links.length > 0 && (q ? found.length > 0 : (linksOpen[href] ?? active));
          const here = active ? subLinkOf(pathname, links) : undefined;
          const entry = (
            <Link
              key={href}
              href={href}
              title={label}
              aria-label={label}
              aria-current={active && !(expanded && here) ? "page" : undefined}
              className={cn(
                links.length > 0 && "xl:pr-10",
                // With its links showing, the link that is open carries the highlight.
                expanded &&
                  here &&
                  "xl:bg-transparent xl:text-sidebar-ink xl:shadow-none xl:hover:bg-sidebar-hover",
                "items-center justify-center gap-2.5 rounded-control px-2.5 transition-colors duration-(--duration-fast) hover:no-underline xl:justify-start",
                therapist ? "h-10 text-body" : "h-9 text-small",
                folded ? "flex xl:hidden" : "flex",
                active
                  ? "bg-sidebar-active font-semibold text-sidebar-active-ink shadow-[inset_3px_0_0_var(--color-accent-fill)]"
                  : "font-medium text-sidebar-ink hover:bg-sidebar-hover",
              )}
            >
              <span className="relative flex-none">
                <Icon
                  className={cn(
                    "size-4.5",
                    active ? "text-sidebar-active-ink" : "text-sidebar-muted",
                    expanded && here && "xl:text-sidebar-muted",
                  )}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                {alert > 0 && (
                  <i
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-sidebar bg-over-dot xl:hidden"
                  />
                )}
              </span>
              <span className="hidden flex-1 truncate xl:block">{label}</span>
              {alert > 0 && (
                <span className="hidden h-5 min-w-5 items-center justify-center rounded-full bg-over-bg px-1.5 text-label font-semibold text-over xl:flex">
                  {alert}
                  <span className="sr-only">
                    {href.endsWith("messages") ? " unread" : " waiting"}
                  </span>
                </span>
              )}
              {count !== undefined && count > 0 && (
                <span className="hidden h-5 min-w-5 items-center justify-center rounded-full bg-accent-tint px-1.5 text-label font-semibold text-accent xl:flex">
                  {count}
                </span>
              )}
            </Link>
          );
          if (!links.length) return entry;
          const listId = `links-${href.replace(/\W+/g, "-")}`;
          return (
            <div key={href} className={cn("flex flex-col gap-0.5", folded && "xl:hidden")}>
              <div className="relative">
                {entry}
                {!q && (
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={listId}
                    aria-label={`${label}: ${expanded ? "hide" : "show"} pages`}
                    onClick={() => setLinksOpen((o) => ({ ...o, [href]: !expanded }))}
                    className={cn(
                      "absolute top-1 right-1 hidden size-7 cursor-pointer items-center justify-center rounded-control xl:flex",
                      active && !(expanded && here)
                        ? "text-sidebar-active-ink"
                        : "text-sidebar-muted hover:text-sidebar-ink",
                    )}
                  >
                    <ChevronDown
                      className={cn(
                        "size-4 transition-transform duration-(--duration-fast) motion-reduce:transition-none",
                        !expanded && "-rotate-90",
                      )}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>
              {expanded && (
                <ul
                  id={listId}
                  aria-label={`${label} pages`}
                  className="ml-4.5 hidden flex-col border-l border-sidebar-border pl-2.5 xl:flex"
                >
                  {(found.length ? found : links).map((l) => {
                    const on = l.href === here?.href;
                    return (
                      <li key={l.href}>
                        <Link
                          href={l.href}
                          aria-current={on ? "page" : undefined}
                          className={cn(
                            "flex h-8 scroll-my-6 items-center rounded-control px-2.5 text-small transition-colors duration-(--duration-fast) hover:no-underline",
                            on
                              ? "bg-sidebar-active font-semibold text-sidebar-active-ink"
                              : "font-medium text-sidebar-ink hover:bg-sidebar-hover",
                          )}
                        >
                          <span className="truncate">{l.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <nav
      ref={menu}
      aria-label="Primary"
      data-tour="menu"
      style={darkFocus}
      className="no-scrollbar sticky top-0 hidden h-screen w-(--rail-w) flex-none flex-col gap-4 overflow-y-auto border-r border-sidebar-border bg-sidebar px-2 pt-4 pb-4 md:flex xl:w-(--sidebar-w) xl:px-3 print:hidden"
    >
      {/* The logo and the menu search stay at the top while the menu scrolls under them. */}
      <div className="sticky -top-4 z-10 -mx-2 -mt-4 flex flex-col gap-4 border-b border-sidebar-border bg-sidebar px-2 pt-4 pb-3 xl:-mx-3 xl:px-3">
        <Link
          href="/"
          aria-label="Medisense home"
          className="flex items-center justify-center gap-2.5 px-1 pb-2 text-sidebar-ink hover:text-sidebar-ink hover:no-underline xl:justify-start xl:px-2"
        >
          {/* The mark sits straight on the sidebar: no tile behind it. A therapist's labelled menu
              is just the name; the mark stays on the narrow rail. */}
          <MedisenseMark className={cn("h-8 w-auto", therapist && "xl:hidden")} />
          <span className="hidden min-w-0 flex-col leading-tight xl:flex">
            <span className="text-section font-bold">Medisense</span>
            <span className="truncate text-label text-sidebar-muted">
              {account
                ? `${roleName(account.role)} · ${account.name}`
                : "Clinical Operations & Supervision"}
            </span>
          </span>
        </Link>
        {therapist && !searching && (
          <button
            type="button"
            onClick={() => setSearching(true)}
            aria-label="Search the menu"
            title="Search the menu"
            className="absolute top-4 right-2 hidden size-8 cursor-pointer items-center justify-center rounded-control text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-ink xl:flex"
          >
            <Search className="size-4" aria-hidden="true" />
          </button>
        )}

        <div className={cn("hidden", (!therapist || searching) && "xl:block")}>
          <label className="flex h-9 items-center gap-2 rounded-control border border-sidebar-border bg-sidebar-hover px-2.5 text-sidebar-ink focus-within:border-accent-fill focus-within:shadow-focus">
            <Search className="size-4 flex-none text-sidebar-muted" aria-hidden="true" />
            <input
              type="search"
              // Opened from the icon, the box takes the typing straight away.
              ref={(el) => {
                if (searching) el?.focus();
              }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onBlur={() => {
                if (!query) setSearching(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  setSearching(false);
                }
                if (e.key === "Enter" && firstMatch) {
                  router.push(firstMatch.href);
                  setQuery("");
                  setSearching(false);
                }
              }}
              aria-label="Search the menu"
              placeholder="Search the menu"
              className="h-full min-w-0 flex-1 bg-transparent text-small text-sidebar-ink outline-none placeholder:text-sidebar-muted focus-visible:shadow-none [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="flex size-5 flex-none cursor-pointer items-center justify-center rounded-full text-sidebar-muted hover:text-sidebar-ink"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </label>
          {q && (
            <p role="status" className="px-1 pt-1.5 text-label text-sidebar-muted">
              {firstMatch
                ? `${groups.reduce((n, g) => n + g.items.length, 0)} found · Enter opens the first`
                : "No pages match. Try another word."}
            </p>
          )}
        </div>
      </div>

      {/* Until we know who is signed in, show the menu's shape rather than pages they may not open. */}
      {sessionLoading && (
        <div aria-hidden="true" className="flex flex-col gap-2 px-1">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <span
              key={i}
              className={cn(
                "h-7 animate-pulse rounded-control bg-sidebar-hover motion-reduce:animate-none",
                i % 4 === 0 ? "mt-3 w-1/3" : "w-full",
              )}
            />
          ))}
        </div>
      )}

      {!sessionLoading && (
        <>
          {groups.filter((g) => !g.bottom).map(renderGroup)}
          {groups.some((g) => g.bottom) && (
            // Settings sit at the foot, with space above them, apart from daily work.
            <div className="mt-auto flex flex-col gap-4 border-t border-sidebar-border pt-4">
              {groups.filter((g) => g.bottom).map(renderGroup)}
              {account && (
                <button
                  type="button"
                  aria-label="Log out"
                  title="Log out"
                  // A full load, so nothing the router kept from this account survives.
                  onClick={() => confirmSignOut(() => window.location.replace("/login"))}
                  className="flex h-10 cursor-pointer items-center justify-center gap-2.5 rounded-control bg-over px-2.5 text-small font-semibold text-on-accent transition-[background-color,transform] duration-(--duration-fast) hover:bg-over/90 active:scale-[0.98] xl:justify-start"
                >
                  <LogOut className="size-4.5 flex-none" strokeWidth={2} aria-hidden="true" />
                  <span className="hidden xl:block">Log out</span>
                </button>
              )}
            </div>
          )}
        </>
      )}

      <div className="mt-auto flex items-center justify-center gap-2.5 border-t border-sidebar-border px-1 pt-4 md:hidden xl:justify-start xl:px-3">
        <span
          aria-hidden="true"
          className="flex size-8 flex-none items-center justify-center overflow-hidden rounded-full bg-accent-tint text-caption font-semibold text-accent"
        >
          {photoFor(user.name) ? (
            // eslint-disable-next-line @next/next/no-img-element -- small local portrait
            <img
              src={photoFor(user.name) ?? ""}
              alt=""
              className="size-full rounded-full object-cover"
            />
          ) : (
            user.initials
          )}
        </span>
        <span className="hidden min-w-0 flex-col xl:flex">
          <span className="text-small font-semibold text-sidebar-ink">{user.name}</span>
          <span className="text-caption font-medium text-sidebar-muted">{user.title}</span>
        </span>
      </div>
    </nav>
  );
}
