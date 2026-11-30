/*
 * The patient app's theme ids and the script that applies the saved one before first paint. No
 * "use client" here: the root layout's ThemeScript inlines this string on the server.
 */
export const APP_THEME_IDS = ["medisense", "green"] as const;
export type AppThemeId = (typeof APP_THEME_IDS)[number];
export const APP_THEME_KEY = "medisense-app-theme";
export const DEFAULT_APP_THEME: AppThemeId = "medisense";

export const appThemeInitScript = `try{var t=localStorage.getItem("${APP_THEME_KEY}");document.documentElement.dataset.appTheme=${JSON.stringify(APP_THEME_IDS)}.indexOf(t)>-1?t:"${DEFAULT_APP_THEME}"}catch(e){document.documentElement.dataset.appTheme="${DEFAULT_APP_THEME}"}`;
