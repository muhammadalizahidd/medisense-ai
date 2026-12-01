"use client";

import { createContext, use } from "react";

export type AppKind = "patient" | "therapist" | "admin";

/** Which app a part is drawn in, so pages and popups opened from it can take the app's look. */
export const AppKindContext = createContext<AppKind | undefined>(undefined);

export function useAppKind(): AppKind | undefined {
  return use(AppKindContext);
}
