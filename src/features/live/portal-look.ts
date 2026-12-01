"use client";

import { useSyncExternalStore } from "react";

/**
 * The patient portal's look: its own Medisense palette (the default), or the theme the person
 * picked from Appearance, like the rest of the site. Saved per browser.
 */
export type PortalLook = "medisense" | "theme";

const KEY = "medisense.portal-look";
const EVENT = "medisense:portal-look";

function subscribe(listener: () => void) {
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

const read = (): PortalLook =>
  window.localStorage.getItem(KEY) === "theme" ? "theme" : "medisense";

export function usePortalLook(): [PortalLook, (look: PortalLook) => void] {
  const look = useSyncExternalStore(subscribe, read, () => "medisense" as const);
  const set = (next: PortalLook) => {
    window.localStorage.setItem(KEY, next);
    window.dispatchEvent(new Event(EVENT));
  };
  return [look, set];
}
