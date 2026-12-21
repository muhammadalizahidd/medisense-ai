"use client";

import { useEffect, useRef } from "react";
import {
  effectiveNav,
  loadAppearance,
  ROLE_NAV_KEY,
  roleNav,
  saveAppearance,
} from "@/app/theme-script";
import { useSession } from "@/lib/live/client";

/**
 * Applies the appearance saved on a person's profile when they sign in on another device.
 * The theme script has already painted the device copy, so this only changes something when the
 * two differ. It also records the signed-in role's menu side, so the theme script can place the
 * menu before first paint next time.
 */
export function AppearanceSync() {
  const { user } = useSession();
  const applied = useRef<string | null>(null);
  useEffect(() => {
    if (!user) return;
    try {
      localStorage.setItem(ROLE_NAV_KEY, roleNav(user.role));
    } catch {}
    if (applied.current === user.id) return;
    applied.current = user.id;
    if (user.appearance && JSON.stringify(user.appearance) !== JSON.stringify(loadAppearance())) {
      saveAppearance({ ...user.appearance, nav: user.appearance.nav ?? "top" });
      return;
    }
    document.documentElement.dataset.nav = effectiveNav(loadAppearance());
  }, [user]);
  return null;
}
