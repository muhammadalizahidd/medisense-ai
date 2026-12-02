"use client";

import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useFrameDevice } from "./device";
import { Glyph } from "./icon";
import { useLayer } from "./use-layer";

/**
 * A panel that rises from the bottom, inside the phone, for one decision or a short form. "auto"
 * grows with its content to 60% of the screen; "large" may use nearly all of it.
 */
export function AppSheet({
  title,
  onClose,
  children,
  footer,
  size = "auto",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "auto" | "large";
}) {
  const tablet = useFrameDevice() === "tablet";
  const panel = useRef<HTMLDivElement>(null);
  useLayer(panel, onClose);
  return (
    <div
      className={cn(
        "absolute inset-0 z-30 flex flex-col",
        tablet ? "items-center justify-center p-8" : "justify-end",
      )}
    >
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 app-scrim-in cursor-default bg-scrim"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-app-layer
        tabIndex={-1}
        className={cn(
          "relative flex flex-col bg-raised shadow-overlay outline-none",
          tablet ? "dialog-panel w-full max-w-xl rounded-sheet" : "app-sheet-in rounded-t-sheet",
          size === "large" || tablet ? "max-h-[92%]" : "max-h-[60%]",
        )}
      >
        {!tablet && (
          <span aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-border-strong" />
        )}
        <header className="flex items-center justify-between gap-3 px-5 pt-3 pb-3">
          <h3 className="type-app-title text-ink-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            data-tip="Close"
            data-tip-pos="below"
            className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full bg-over-bg text-over ring-1 ring-over/20 transition-colors duration-(--duration-fast) hover:bg-over hover:text-on-accent active:scale-95"
          >
            <Glyph icon="close" size={20} />
          </button>
        </header>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && (
          <footer className="flex gap-2 border-t border-border px-5 py-3 *:min-h-12 *:rounded-full!">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
