"use client";

import { useSyncExternalStore } from "react";

export type NavMode = "top" | "side";

function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-nav"] });
  return () => observer.disconnect();
}

const read = (): NavMode | "both" =>
  document.documentElement.dataset.nav === "side" ? "side" : "top";

/**
 * Where the menu sits, read from the attribute the theme script sets before first paint. The
 * server and the hydration pass answer "both": each layout is in the page and CSS hides the one
 * not chosen, so nobody sees the wrong layout flash. Once hydrated, only the chosen one stays.
 */
export function useNavMode(): NavMode | "both" {
  return useSyncExternalStore(subscribe, read, () => "both");
}
