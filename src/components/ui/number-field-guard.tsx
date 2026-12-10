"use client";

import { useEffect } from "react";

/**
 * Every number field in the app: scrolling the page over it never changes the value, and only
 * digits can be typed (a decimal point too where the field allows fractions, such as hours).
 * Done once here so no form can forget it.
 */
export function NumberFieldGuard() {
  useEffect(() => {
    const isNumber = (t: EventTarget | null): t is HTMLInputElement =>
      t instanceof HTMLInputElement && t.type === "number";
    const decimals = (el: HTMLInputElement) => el.step !== "" && !Number.isInteger(Number(el.step));

    const onWheel = (e: WheelEvent) => {
      // The browser steps a focused number field on scroll; letting go of focus stops it and
      // the page scrolls as normal.
      if (isNumber(e.target) && document.activeElement === e.target) e.target.blur();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!isNumber(e.target) || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      if (/\d/.test(e.key)) return;
      if (e.key === "." && decimals(e.target) && !e.target.value.includes(".")) return;
      e.preventDefault();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!isNumber(e.target)) return;
      const text = e.clipboardData?.getData("text") ?? "";
      const ok = decimals(e.target) ? /^\d*\.?\d*$/ : /^\d*$/;
      if (!ok.test(text.trim())) e.preventDefault();
    };

    document.addEventListener("wheel", onWheel, { passive: true, capture: true });
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("paste", onPaste, true);
    return () => {
      document.removeEventListener("wheel", onWheel, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("paste", onPaste, true);
    };
  }, []);
  return null;
}
