"use client";

import { cn } from "@/lib/cn";
import { CountBadge } from "./count-badge";
import { Glyph, type IconRef } from "./icon";
import { AiGlyph } from "../ai-glyph";

export type AppTab = {
  id: string;
  label: string;
  icon: IconRef;
  badge?: number;
  /** Reached from the top bar instead of the tab bar. */
  top?: boolean;
};

/**
 * A round button cradled in a curve at the middle of the tab bar: the way into AI. `text` is the
 * short label under it, in line with the other tabs.
 */
export type AppCenterAction = { label: string; text: string; onClick: () => void };

/** One section button: along the bottom on a phone, down the side rail on a tablet. */
function TabButton({
  tab,
  current,
  onClick,
  className,
}: {
  tab: AppTab;
  current: boolean;
  onClick: () => void;
  className: string;
}) {
  return (
    <button
      type="button"
      aria-current={current ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "group flex cursor-pointer flex-col items-center justify-center gap-1 active:scale-[0.98]",
        className,
      )}
    >
      <span
        data-app-tab-pill
        className={cn(
          "relative flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-(--duration-base)",
          current
            ? "bg-accent-tint text-accent"
            : "text-ink-500 group-hover:bg-canvas group-hover:text-ink-900",
        )}
      >
        <Glyph icon={tab.icon} size={22} weight={current ? "fill" : "regular"} />
        {tab.badge ? <CountBadge count={tab.badge} className="-top-1 right-1" /> : null}
      </span>
      <span
        className={cn(
          "max-w-full truncate text-caption",
          current ? "font-semibold text-accent" : "font-medium text-ink-500",
        )}
      >
        {tab.label}
      </span>
    </button>
  );
}

/** The app's sections: a bar along the bottom of the phone, or the tablet's side rail. */
export function AppTabBar({
  tabs,
  active,
  onTab,
  rail,
  center,
}: {
  tabs: AppTab[];
  active: string;
  onTab: (id: string) => void;
  rail?: boolean;
  center?: AppCenterAction;
}) {
  const buttons = tabs.map((tab) => (
    <TabButton
      key={tab.id}
      tab={tab}
      current={active === tab.id}
      onClick={() => onTab(tab.id)}
      className={rail ? "min-h-16 w-full flex-none" : "min-h-14 min-w-0 flex-1"}
    />
  ));
  if (rail)
    return (
      <nav
        aria-label="App sections"
        className="no-scrollbar flex w-24 flex-none flex-col items-center gap-1 overflow-y-auto border-r border-border bg-surface pt-14 pb-4"
      >
        {buttons}
      </nav>
    );
  const foot = (
    <>
      <span
        aria-hidden="true"
        className="mx-auto mb-2 hidden h-1.5 w-32 rounded-full bg-ink-900 md:block"
      />
      <span aria-hidden="true" className="block h-[env(safe-area-inset-bottom)] md:hidden" />
    </>
  );
  if (!center)
    return (
      <nav
        aria-label="App sections"
        data-app-tabs
        className="absolute inset-x-0 bottom-0 z-10 border-t border-border bg-surface"
      >
        <div className="flex px-2 pt-1 pb-1">{buttons}</div>
        {foot}
      </nav>
    );
  // With AI on, it takes the exact middle: the bar curves down into a cradle and the round AI button
  // sits in it, with its label in line with the other tabs. Each side shares its half evenly.
  const half = Math.ceil(buttons.length / 2);
  return (
    <nav
      aria-label="App sections"
      data-app-tabs
      data-notched
      className="absolute inset-x-0 bottom-0 z-10"
    >
      <div className="flex">
        <div className="flex min-w-0 bg-surface pt-1 pb-1 pl-2" style={{ flex: 1 }}>
          {buttons.slice(0, half)}
        </div>
        <div className="relative flex w-20 flex-none flex-col">
          <svg
            aria-hidden="true"
            viewBox="0 0 80 26"
            preserveAspectRatio="none"
            className="block h-6.5 w-20 flex-none text-surface"
          >
            <path
              fill="currentColor"
              d="M0 0H6C13 0 15 3 17.5 9.5C20.5 17.5 29 23 40 23S59.5 17.5 62.5 9.5C65 3 67 0 74 0H80V26H0Z"
            />
          </svg>
          <div className="flex-1 bg-surface" />
          <button
            type="button"
            data-app-center
            aria-label={center.label}
            data-tip={center.label}
            onClick={center.onClick}
            className="group absolute inset-x-0 -top-7 bottom-0 flex cursor-pointer flex-col items-center justify-between pb-1 active:scale-[0.98]"
          >
            <span className="flex size-14 items-center justify-center rounded-full bg-accent-fill text-on-accent shadow-lift ring-4 ring-surface transition-transform duration-140 group-hover:bg-accent-fill-hover group-active:scale-95">
              <AiGlyph size={26} weight="fill" />
            </span>
            <span className="max-w-full truncate text-caption font-semibold text-accent">
              {center.text}
            </span>
          </button>
        </div>
        <div className="flex min-w-0 bg-surface pt-1 pr-2 pb-1" style={{ flex: 1 }}>
          {buttons.slice(half)}
        </div>
      </div>
      <div className="bg-surface">{foot}</div>
    </nav>
  );
}
