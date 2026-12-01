"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { AppLargeTitle } from "./header";
import { AppNavBar } from "./nav-bar";
import { AppPage } from "./page";
import { useLayer } from "./use-layer";

/**
 * A full screen pushed over the tabs, for reading or working on a record. Back and Escape close it.
 * Pass `header` to replace the large title, for example with a person's record header.
 */
export function AppScreen({
  title,
  eyebrow,
  header,
  actions,
  footer,
  alwaysTitle,
  onClose,
  children,
}: {
  title: string;
  eyebrow?: string;
  header?: ReactNode;
  actions?: ReactNode;
  /** The screen's main action, held at the bottom. */
  footer?: ReactNode;
  /** Keep the bar's title showing, for a screen whose header has no large title. */
  alwaysTitle?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const screen = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  // With reduced motion there is no slide to wait for.
  const back = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) onClose();
    else setLeaving(true);
  };
  useLayer(screen, back);
  // A page that isn't being drawn never reports the end of the slide, so a timer backs it up.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => close.current(), 400);
    return () => clearTimeout(timer);
  }, [leaving]);
  return (
    <div
      ref={screen}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-app-layer
      data-app-screen
      tabIndex={-1}
      className={cn(
        "absolute inset-0 z-30 flex flex-col bg-page app-safe-top outline-none",
        leaving ? "app-pop-out" : "app-push-in",
      )}
    >
      <div className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        <AppNavBar title={title} onBack={back} actions={actions} alwaysTitle={alwaysTitle} />
        {header ?? <AppLargeTitle eyebrow={eyebrow} title={title} />}
        <AppPage>{children}</AppPage>
      </div>
      {footer && (
        <footer className="flex gap-2 border-t border-border bg-surface px-4 py-3 *:min-h-12 *:flex-1 *:rounded-full!">
          {footer}
        </footer>
      )}
    </div>
  );
}
