"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Glyph } from "./icon";

/**
 * The slim bar at the top of a screen. Its title appears, with a hairline, once the large title has
 * scrolled under it; `alwaysTitle` is for screens that have no large title.
 */
export function AppNavBar({
  title,
  onBack,
  actions,
  alwaysTitle,
}: {
  title: string;
  onBack?: () => void;
  /** Up to two icon buttons. */
  actions?: ReactNode;
  alwaysTitle?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const scroller = ref.current?.parentElement;
    const mark = scroller?.querySelector("[data-app-title-sentinel]");
    if (!scroller || !mark) return;
    const watch = new IntersectionObserver(
      ([entry]) => setScrolled(entry !== undefined && !entry.isIntersecting),
      { root: scroller, rootMargin: "-52px 0px 0px 0px" },
    );
    watch.observe(mark);
    return () => watch.disconnect();
  }, []);

  const shown = alwaysTitle || scrolled;
  return (
    <div
      ref={ref}
      className={cn(
        "sticky top-0 z-10 grid h-13 flex-none grid-cols-[6rem_1fr_6rem] items-center border-b bg-page px-2",
        shown ? "border-border" : "border-transparent",
      )}
    >
      <div className="flex justify-start">
        {onBack && (
          <button
            type="button"
            aria-label="Back"
            data-tip="Back"
            data-tip-pos="below"
            onClick={onBack}
            className="flex size-11 cursor-pointer items-center justify-center rounded-full text-ink-900 active:scale-[0.98]"
          >
            <Glyph icon="back" size={24} />
          </button>
        )}
      </div>
      <p
        aria-hidden={!shown}
        className={cn(
          "truncate text-center type-app-nav text-ink-900 transition-opacity duration-(--duration-fast)",
          !shown && "opacity-0",
        )}
      >
        {title}
      </p>
      <div className="flex justify-end">{actions}</div>
    </div>
  );
}
