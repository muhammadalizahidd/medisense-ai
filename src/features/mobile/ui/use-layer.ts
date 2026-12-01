"use client";

import { useEffect, useRef, type RefObject } from "react";

const focusable =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

/**
 * Keyboard behaviour for a sheet or pushed screen: focus moves in and stays in, Escape closes the
 * top one only, and focus returns to what opened it. The element needs data-app-layer.
 */
export function useLayer(ref: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const layer = ref.current;
    if (!layer) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!layer.contains(document.activeElement)) layer.focus({ preventScroll: true });

    function onKey(event: KeyboardEvent) {
      if (!layer || event.defaultPrevented) return;
      const layers = document.querySelectorAll("[data-app-layer]");
      if (layers[layers.length - 1] !== layer) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...layer.querySelectorAll<HTMLElement>(focusable)].filter(
        (item) => item.getClientRects().length > 0,
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return event.preventDefault();
      const at = document.activeElement;
      const outside = !layer.contains(at) || at === layer;
      if (event.shiftKey && (outside || at === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!layer.contains(at) || at === last)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [ref]);
}
