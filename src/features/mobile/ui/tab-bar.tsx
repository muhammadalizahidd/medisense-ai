"use client";

import { cn } from "@/lib/cn";
import { CountBadge } from "./count-badge";
import { Glyph, type IconRef } from "./icon";

export type AppTab = { id: string; label: string; icon: IconRef; badge?: number };

/** A round button docked in a notch at the middle of the tab bar, such as the way into AI. */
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
  return (
    <nav
      aria-label="App sections"
      data-app-tabs
      className="absolute inset-x-0 bottom-0 z-10 border-t border-border bg-surface"
    >
      {center && (
        <>
          {/* The bar rises in a round hump in the middle; the button sits in it with a soft halo. */}
          <span
            aria-hidden="true"
            data-app-hump
            className="absolute -top-12 left-1/2 size-17 -translate-x-1/2 rounded-full bg-surface"
          />
          <button
            type="button"
            data-app-center
            aria-label={center.label}
            data-tip={center.label}
            onClick={center.onClick}
            className="absolute -top-10.5 left-1/2 flex size-14 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full bg-accent-fill text-app-body font-extrabold tracking-tight text-on-accent ring-4 ring-accent-tint transition-transform duration-140 hover:bg-accent-fill-hover active:scale-95"
          >
            {center.text}
          </button>
        </>
      )}
      <div className={cn("flex px-2 pb-1", center ? "pt-5" : "pt-1")}>{buttons}</div>
      <span
        aria-hidden="true"
        className="mx-auto mb-2 hidden h-1.5 w-32 rounded-full bg-ink-900 md:block"
      />
      <span aria-hidden="true" className="block h-[env(safe-area-inset-bottom)] md:hidden" />
    </nav>
  );
}
