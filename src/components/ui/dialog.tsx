"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { portalHost } from "./portal-host";
import { cn } from "@/lib/cn";
import {
  OVERLAY_FRAME,
  overlayPanel,
  useOverlayStack,
  useScrollLock,
  type OverlaySize,
} from "./overlay";
import { OverlayCrumbs } from "./overlay-crumbs";

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, a[href], [tabindex]:not([tabindex="-1"])';

/**
 * A large, centred dialog for a task that needs the whole screen's attention, such as editing one
 * role's permissions. The header, toolbar and footer stay put while the body scrolls. Escape, the
 * close button or the backdrop all call `onRequestClose`, so the caller can ask before discarding
 * unsaved work. On a phone it fills the screen.
 */
export function Dialog({
  title,
  description,
  meta,
  actions,
  toolbar,
  footer,
  onRequestClose,
  above = false,
  size = "lg",
  children,
}: {
  title: string;
  description?: ReactNode;
  /** Small labels beside the title: tags, who holds it, and so on. */
  meta?: ReactNode;
  /** Secondary actions, shown beside the close button. */
  actions?: ReactNode;
  /** A fixed strip under the header: search, filters, counts. */
  toolbar?: ReactNode;
  footer?: ReactNode;
  onRequestClose: () => void;
  /** Opens above another dialog or sheet. */
  above?: boolean;
  /** How wide it is on a large screen; see `OverlaySize`. */
  size?: OverlaySize;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const request = useRef(onRequestClose);
  const { isTop, below } = useOverlayStack(title, onRequestClose);
  useScrollLock();

  useEffect(() => {
    request.current = onRequestClose;
  });

  useEffect(() => {
    const opener = document.activeElement;
    const node = panel.current;
    const items = () => Array.from(node?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    // Start on whatever asks for it, else the first field, else the first control that isn't the
    // close button.
    const list = items().filter((el) => !el.closest("[data-crumbs]"));
    (
      list.find((el) => el.hasAttribute("data-autofocus")) ??
      list.find((el) => el.matches("input, textarea")) ??
      list[1] ??
      list[0]
    )?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (!isTop()) return;
      if (event.key === "Escape") {
        event.preventDefault();
        request.current();
        return;
      }
      if (event.key !== "Tab") return;
      const all = items();
      const first = all[0];
      const last = all[all.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener instanceof HTMLElement) opener.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once; isTop reads a stable stack
  }, []);

  return createPortal(
    <div className={cn(OVERLAY_FRAME, above ? "z-60" : "z-50")}>
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={() => request.current()}
        className="absolute inset-0 cursor-default bg-scrim"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={overlayPanel(size)}
      >
        <OverlayCrumbs title={title} below={below} onClose={onRequestClose} />
        <header className="relative flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-6 sm:py-5">
          <div className="min-w-0 flex-1 pr-12 sm:pr-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="type-display text-h2 leading-tight text-ink-900">{title}</h2>
              {meta}
            </div>
            {description && <div className="mt-1 text-small text-ink-700">{description}</div>}
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-2 sm:flex-none">{actions}</div>
          )}
          <button
            type="button"
            onClick={() => request.current()}
            aria-label={`Close ${title}`}
            className="absolute top-3 right-3 flex size-10 flex-none cursor-pointer items-center justify-center rounded-full bg-over-bg text-over ring-1 ring-over/20 transition-colors duration-(--duration-fast) hover:bg-over hover:text-on-accent active:scale-95 sm:static sm:order-last"
          >
            <X className="size-5" strokeWidth={2.25} aria-hidden="true" />
          </button>
        </header>
        {toolbar && (
          <div className="border-b border-border bg-surface px-5 py-3 sm:px-6">{toolbar}</div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto bg-canvas px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-raised px-5 py-3.5 sm:px-6">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    portalHost(),
  );
}
