"use client";

import { IconContext, type IconProps } from "@phosphor-icons/react";
import { ArrowLeft, Check, HeartPulse, LockKeyhole } from "lucide-react";
import { useState, type ReactNode } from "react";
import { type AppKind, AppKindContext } from "./app-kind";
import { ThemeMenu } from "@/components/shell/theme-menu";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useNow, useResource } from "@/lib/live/client";
import { AppThemeMenu } from "./app-theme-menu";
import { DeviceContext, type Device } from "./ui/device";
import { Glyph } from "./ui/icon";
import { AppTabBar, type AppCenterAction, type AppTab } from "./ui/tab-bar";
import { AppTopBar, AppTopBarShown, ProfileButton, TopTabButton } from "./ui/header";
import { AppNotificationsSheet, useAppNotifications } from "./app-notifications";

/* The device the apps are drawn in. The shared parts that screens use live in ./ui. */
export { useFrameDevice, type Device } from "./ui/device";
export { BrandMark, ProfileButton } from "./ui/header";
export { IconBadge, kindTone, type BadgeTone } from "./ui/icon-badge";
export { CountPill } from "./ui/section";
export { AppWebView } from "./ui/web-view";
export {
  AppCard,
  AppEmpty,
  AppFeatureCard,
  AppHeader,
  AppHeroCard,
  AppListCard,
  AppRow,
  AppSection,
  AppSheet,
  AppStatTiles,
  DateTile,
  heroIconButton,
  heroPillButton,
} from "./ui/legacy";

/** The apps are shown as a phone only; the tablet view was removed. */
export function useDevice(): Device {
  return "phone";
}

/** The device's status bar, shown only when the app is drawn inside a phone on a large screen. */
function StatusBar() {
  const now = useNow();
  const time = now
    ? new Intl.DateTimeFormat("en-AU", {
        hour: "numeric",
        minute: "2-digit",
        hour12: false,
        timeZone: "Australia/Brisbane",
      }).format(now)
    : "";
  return (
    <div
      aria-hidden="true"
      data-status-bar
      className="pointer-events-none absolute inset-x-0 top-0 z-20 hidden h-11 items-center justify-between bg-page px-7 text-caption font-semibold text-ink-900 md:flex"
    >
      <span>{time}</span>
      <span className="flex items-center gap-1">
        <Glyph icon="signal" size={14} weight="fill" />
        <Glyph icon="wifi" size={14} weight="bold" />
        <Glyph icon="battery" size={18} weight="fill" />
      </span>
    </div>
  );
}

/**
 * The way from an app back to the website. A person whose only home is an app (a patient) would be
 * sent straight back here, so they get the sign-in page, kept open so they can switch account.
 */
function BackToWebsite() {
  const me = useResource<{ user: unknown; home?: string }>("/api/auth/me");
  const home = me.data?.home;
  // The switch page opens for anyone, signed in or not, so it is the safe choice whenever the
  // person's home is an app (a session read before signing in may be out of date).
  const href = me.data?.user && home && !home.startsWith("/mobile") ? home : null;
  return (
    <ButtonLink href={href ?? "/login?switch=1"} prefetch={false}>
      <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden="true" />
      Back to Medisense
    </ButtonLink>
  );
}

/** One weight and size for every Phosphor icon in the apps; a part that differs says so. */
const iconDefaults: IconProps = { weight: "regular", size: 20, mirrored: false };

/** Full-screen on a phone. On a larger screen, a device beside a short description of the app. */
export function PhoneFrame({
  name,
  description,
  features,
  tabs,
  active,
  onTab,
  overlay,
  kind,
  hideTabs,
  center,
  profile,
  children,
}: {
  name: string;
  description: string;
  features: string[];
  tabs: AppTab[];
  active: string;
  onTab: (id: string) => void;
  overlay?: ReactNode;
  /** The patient app has its own two themes and typeface; the other apps follow the website. */
  kind?: AppKind;
  /** No tab bar, for a screen before sign-in. */
  hideTabs?: boolean;
  /** A round button docked in the middle of the tab bar (the way into AI). */
  center?: AppCenterAction;
  /**
   * The signed-in person: shows the fixed top bar (brand, bell, photo) on every screen. The bell
   * opens their notifications and the photo opens Me.
   */
  profile?: { name: string; kind: "staff" | "patient" };
  children: ReactNode;
}) {
  const device = useDevice();
  const tablet = device === "tablet";
  const bar = profile && !hideTabs;
  const barTabs = tabs.filter((t) => !t.top);
  // "Me" needs no button of its own up there: the photo opens it.
  const topTabs = tabs.filter((t) => t.top && t.id !== "me");
  // The bell opens the person's notifications (not Messages, which has its own tab and badge).
  const notes = useAppNotifications(Boolean(bar));
  const unreadNotes = (notes.data?.notifications ?? []).filter((n) => !n.read).length;
  const [bellOpen, setBellOpen] = useState(false);
  const bellSheet = bellOpen ? (
    <AppNotificationsSheet tabs={tabs} onTab={onTab} onClose={() => setBellOpen(false)} />
  ) : null;
  const topBar = bar ? (
    <div
      data-app-topbar
      className="relative z-10 flex-none border-b border-border bg-page app-safe-top"
    >
      <AppTopBar
        onBell={() => setBellOpen(true)}
        bellCount={unreadNotes}
        aside={
          <>
            {topTabs.map((t) => (
              <TopTabButton
                key={t.id}
                tab={t}
                current={active === t.id}
                onClick={() => onTab(t.id)}
              />
            ))}
            <ProfileButton name={profile.name} kind={profile.kind} onClick={() => onTab("me")} />
          </>
        }
      />
    </div>
  ) : null;
  return (
    <DeviceContext value={device}>
      <AppKindContext value={kind}>
        <AppTopBarShown value={Boolean(bar)}>
          <IconContext.Provider value={iconDefaults}>
            <div
              data-app-kind={kind}
              className={cn(
                "flex min-h-dvh items-center justify-center gap-16 bg-canvas md:pt-16 md:pb-3 lg:px-10",
                tablet && "md:px-6",
                !tablet && "lg:pt-3 lg:pb-3",
              )}
            >
              <div className="fixed top-4 left-4 z-10 hidden md:block">
                <BackToWebsite />
              </div>
              {/* Beside the floating Guide button: it themes the website and the app alike. */}
              <div className="fixed top-3 right-28 z-30 hidden md:block">
                {kind ? <AppThemeMenu /> : <ThemeMenu floating />}
              </div>

              <div className={cn("hidden max-w-96", !tablet && "lg:block")}>
                <p className="flex items-center gap-2.5 text-label font-semibold tracking-[0.12em] text-ink-500 uppercase">
                  <span
                    aria-hidden="true"
                    className="flex size-7 items-center justify-center rounded-control bg-ink-900 text-page"
                  >
                    <HeartPulse className="size-3.5" strokeWidth={2} />
                  </span>
                  Medisense
                </p>
                <h1 className="mt-6 type-display text-[52px] leading-[1.02] tracking-tight text-ink-900">
                  {name}
                </h1>
                <p className="mt-4 text-body leading-relaxed text-ink-700">{description}</p>
                <ul className="mt-8 flex flex-col divide-y divide-border border-y border-border">
                  {features.map((f) => (
                    <li key={f} className="flex items-center gap-3 py-3 text-small text-ink-900">
                      <span
                        aria-hidden="true"
                        className="flex size-6 flex-none items-center justify-center rounded-full bg-accent-tint text-accent"
                      >
                        <Check className="size-3.5" strokeWidth={2.5} />
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
                <p className="mt-6 flex items-center gap-2 text-caption text-ink-500">
                  <LockKeyhole className="size-3.5" aria-hidden="true" />
                  Private to you and your care team. Clinical notes stay with your clinicians.
                </p>
              </div>

              {tablet ? (
                <div
                  data-app
                  className="relative isolate flex h-[min(52rem,calc(100dvh-7rem))] w-[min(80rem,100%)] overflow-hidden rounded-[40px] border-[14px] border-ink-900 bg-page shadow-overlay ring-1 ring-border-strong"
                >
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 -left-[9px] z-30 size-1.5 -translate-y-1/2 rounded-full bg-ink-700"
                  />
                  <StatusBar />
                  {!hideTabs && <AppTabBar rail tabs={barTabs} active={active} onTab={onTab} />}
                  <div className="relative flex min-w-0 flex-1 flex-col">
                    {topBar}
                    <div
                      data-app-content
                      className={cn(
                        "no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10",
                        !bar && "app-safe-top",
                      )}
                    >
                      <div className="@container mx-auto w-full max-w-5xl px-2">{children}</div>
                    </div>
                    {overlay}
                    {bellSheet}
                  </div>
                </div>
              ) : (
                <div
                  data-app="phone"
                  className="relative isolate flex h-dvh w-full flex-col overflow-hidden bg-page md:h-[866px] md:w-[412px] md:flex-none md:rounded-[56px] md:border-[11px] md:border-ink-900 md:shadow-overlay md:ring-1 md:ring-border-strong"
                >
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 left-1/2 z-30 hidden h-6 w-24 -translate-x-1/2 rounded-full bg-ink-900 md:block"
                  />
                  <StatusBar />
                  {topBar}
                  <div
                    data-app-content
                    className={cn(
                      "no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain",
                      !bar && "app-safe-top",
                      hideTabs ? "pb-6" : center ? "pb-40" : "pb-28",
                    )}
                  >
                    {children}
                  </div>
                  {!hideTabs && (
                    <AppTabBar tabs={barTabs} active={active} onTab={onTab} center={center} />
                  )}
                  {overlay}
                  {bellSheet}
                </div>
              )}
            </div>
          </IconContext.Provider>
        </AppTopBarShown>
      </AppKindContext>
    </DeviceContext>
  );
}
