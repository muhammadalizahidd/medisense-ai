"use client";

import { createContext, use, type ReactNode } from "react";
import { Avatar } from "@/components/ui/premium";
import { cn } from "@/lib/cn";
import { MedisenseMark } from "@/components/ui/brand";
import { Glyph } from "./icon";
import { CountBadge } from "./count-badge";
import type { AppTab } from "./tab-bar";

/** The Medisense "M" mark, the same picture as on the website. */
export function BrandMark({ className }: { className?: string }) {
  return <MedisenseMark className={cn("h-7 w-auto", className)} />;
}

/** Soft rolling shapes behind a landing greeting. Flat fills only. */
function AppHeaderArt() {
  return (
    <svg
      viewBox="0 0 240 150"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute right-0 bottom-0 h-36 w-3/4 fill-accent-tint"
    >
      <path d="M0 150C50 140 70 80 130 62s75 14 110-42v130Z" opacity="0.5" />
      <path d="M40 150c40-8 62-52 108-56s60 22 92-4v60Z" opacity="0.7" />
      <path d="M90 150c30-4 48-26 80-28s46 10 70-2v30Z" />
    </svg>
  );
}

/** The signed-in person's photo, with a dot that says whether updates are live. */
export function ProfileButton({
  name,
  kind,
  live = true,
  onClick,
}: {
  name: string;
  kind?: "staff" | "patient";
  live?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label="My profile"
      data-tip="My profile"
      data-tip-pos="below-end"
      onClick={onClick}
      className="relative flex-none cursor-pointer rounded-full active:scale-95"
    >
      <Avatar name={name} kind={kind} size={48} className="ring-4 ring-surface" />
      <i
        aria-hidden="true"
        className={cn(
          "absolute right-0 bottom-0 size-3.5 rounded-full border-2 border-surface",
          live ? "bg-healthy-dot" : "bg-watch-dot",
        )}
      />
    </button>
  );
}

/** A section that lives in the top bar instead of the tab bar, with its unread count. */
export function TopTabButton({
  tab,
  current,
  onClick,
}: {
  tab: AppTab;
  current: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={tab.badge ? `${tab.label}, ${tab.badge} unread` : tab.label}
      aria-current={current ? "page" : undefined}
      data-tip={tab.label}
      data-tip-pos="below"
      onClick={onClick}
      className={cn(
        "relative flex size-11 flex-none cursor-pointer items-center justify-center rounded-full active:scale-95",
        current ? "bg-accent-tint text-accent" : "text-ink-900",
      )}
    >
      <Glyph icon={tab.icon} size={24} weight={current ? "fill" : "regular"} />
      {tab.badge ? <CountBadge count={tab.badge} className="top-0 right-0" /> : null}
    </button>
  );
}

/** True inside an app whose frame shows the fixed top bar, so a landing header leaves out its own. */
export const AppTopBarShown = createContext(false);

/**
 * The bar across the top of every screen of a signed-in app: the brand, the bell and the person's
 * photo. The frame keeps it fixed while the screen scrolls underneath.
 */
export function AppTopBar({
  aside,
  onBell,
  bellCount,
}: {
  aside?: ReactNode;
  onBell?: () => void;
  bellCount?: number;
}) {
  return (
    <div className="flex items-center gap-2 px-4 py-2">
      <p className="flex min-w-0 flex-1 items-center gap-2 text-app-brand font-bold tracking-tight text-ink-900">
        <BrandMark />
        Medisense
      </p>
      {onBell && (
        <button
          type="button"
          aria-label={bellCount ? `Notifications, ${bellCount} unread` : "Notifications"}
          data-tip="Notifications"
          data-tip-pos="below"
          onClick={onBell}
          className="relative flex size-11 flex-none cursor-pointer items-center justify-center rounded-full text-ink-900 active:scale-95"
        >
          <Glyph icon="bell" size={24} />
          {bellCount ? <CountBadge count={bellCount} className="top-0 right-0" /> : null}
        </button>
      )}
      {aside}
    </div>
  );
}

/** The top of an app's first tab: the brand, the bell, the photo and a two-line greeting. */
export function AppLandingHeader({
  eyebrow,
  title,
  name,
  aside,
  onBell,
  bellCount,
  children,
}: {
  eyebrow?: string;
  title: string;
  /** The second, coloured line of the greeting. */
  name?: string;
  aside?: ReactNode;
  onBell?: () => void;
  bellCount?: number;
  children?: ReactNode;
}) {
  // In a framed app the brand, bell and photo already sit in the fixed bar above.
  const framed = use(AppTopBarShown);
  return (
    <header className={cn("relative px-4 pb-5", framed ? "pt-1" : "pt-3")}>
      <AppHeaderArt />
      {!framed && (
        <div className="relative -mx-4">
          <AppTopBar aside={aside} onBell={onBell} bellCount={bellCount} />
        </div>
      )}
      <div className="relative mt-1">
        {eyebrow && <p className="text-body text-ink-500">{eyebrow}</p>}
        <h2 className="mt-1 type-app-hero text-ink-900">
          {name ? `${title},` : title}
          {name && <span className="block break-words text-accent">{name}</span>}
        </h2>
        {children}
      </div>
    </header>
  );
}

/** The large title of every other screen. The nav bar shows its own once this scrolls away. */
export function AppLargeTitle({
  eyebrow,
  title,
  aside,
  children,
}: {
  /** Usually text; an icon may lead it, such as the AI mark on an AI tab. */
  eyebrow?: ReactNode;
  title: string;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="px-4 pt-3 pb-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && (
            <p className="flex items-center gap-1.5 text-small text-ink-500">{eyebrow}</p>
          )}
          <h2 className="mt-1 type-app-large text-ink-900">{title}</h2>
        </div>
        {aside}
      </div>
      {children}
      <span aria-hidden="true" data-app-title-sentinel className="block h-px" />
    </header>
  );
}
