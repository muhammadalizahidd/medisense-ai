"use client";

import { useSyncExternalStore } from "react";
import { APP_THEME_KEY, DEFAULT_APP_THEME, type AppThemeId } from "./app-theme-init";

export type { AppThemeId };

/**
 * The patient app's own look, separate from the website's appearance. Two themes only; the
 * tokens live under `[data-app-kind="patient"]` in globals.css, keyed by `data-app-theme` on <html>.
 */
export const APP_THEMES = [
  {
    id: "medisense",
    label: "Medisense",
    description: "Magenta, aqua and orange",
    swatches: ["#d4145f", "#27b5d9", "#f26a21"], // design-ok: preview of another theme
  },
  {
    id: "green",
    label: "Green",
    description: "Deep green with soft mint",
    swatches: ["#1d7a47", "#3f8a78", "#e4f2e9"], // design-ok: preview of another theme
  },
] as const;

const isAppTheme = (value: unknown): value is AppThemeId => APP_THEMES.some((t) => t.id === value);

function current(): AppThemeId {
  const value = document.documentElement.dataset.appTheme;
  return isAppTheme(value) ? value : DEFAULT_APP_THEME;
}

function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-app-theme"],
  });
  return () => observer.disconnect();
}

export function useAppTheme(): AppThemeId {
  return useSyncExternalStore(subscribe, current, () => DEFAULT_APP_THEME);
}

export function setAppTheme(theme: AppThemeId) {
  document.documentElement.dataset.appTheme = theme;
  try {
    localStorage.setItem(APP_THEME_KEY, theme);
  } catch {
    // Private windows can refuse storage; the theme still applies until the page reloads.
  }
}
