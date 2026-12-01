"use client";

import { IconContext, type IconProps } from "@phosphor-icons/react";
import { ArrowLeft, Check, HeartPulse, LockKeyhole } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { jakarta } from "@/app/fonts";
import { type AppKind, AppKindContext } from "./app-kind";
import { ThemeMenu } from "@/components/shell/theme-menu";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useNow, useResource } from "@/lib/live/client";
import type { IconName } from "./icons";
import { AppThemeMenu } from "./app-theme-menu";
import { DeviceContext, type Device } from "./ui/device";
import { Glyph } from "./ui/icon";
import { AppTabBar, type AppTab } from "./ui/tab-bar";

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

/*
 * Which device the apps are drawn in on a large screen. The choice is shared by every app and
 * remembered in this browser. On a real phone it is always the phone, because the app fills the
 * screen.
 */
const DEVICE_KEY = "medisense-device";
const LARGE_SCREEN = "(min-width: 48rem)";
const listeners = new Set<() => void>();
let chosen: Device | null = null;

function readDevice(): Device {
  try {
    if (!window.matchMedia(LARGE_SCREEN).matches) return "phone";
    const stored = chosen ?? localStorage.getItem(DEVICE_KEY);
    return stored === "tablet" ? "tablet" : "phone";
  } catch {
    return chosen ?? "phone";
  }
}

function subscribeDevice(onChange: () => void) {
  listeners.add(onChange);
  const media = window.matchMedia(LARGE_SCREEN);
  media.addEventListener("change", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    media.removeEventListener("change", onChange);
    window.removeEventListener("storage", onChange);
  };
}

function chooseDevice(device: Device) {
  chosen = device;
  try {
    localStorage.setItem(DEVICE_KEY, device);
  } catch {
    // Private windows can refuse storage; the choice still holds until the page is closed.
  }
  listeners.forEach((l) => l());
}

export function useDevice(): Device {
  return useSyncExternalStore(subscribeDevice, readDevice, () => "phone");
}

const devices: { id: Device; label: string; icon: IconName }[] = [
  { id: "phone", label: "Phone", icon: "devicePhone" },
  { id: "tablet", label: "Tablet", icon: "deviceTablet" },
];

function DeviceSwitch({ value }: { value: Device }) {
  return (
    // Drawn in the device's own dark finish, with a light thumb that slides to the chosen one.
    <div
      role="group"
      aria-label="Show the app on"
      className="relative grid grid-cols-2 rounded-full bg-ink-900 p-1 shadow-overlay"
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-page transition-transform duration-300 ease-out motion-reduce:transition-none",
          value === "tablet" && "translate-x-full",
        )}
      />
      {devices.map(({ id, label, icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => chooseDevice(id)}
          className={cn(
            "relative z-10 flex h-9 cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-small font-semibold whitespace-nowrap transition-colors duration-300 active:scale-[0.98]",
            value === id ? "text-ink-900" : "text-page/65 hover:text-page",
          )}
        >
          <Glyph icon={icon} size={16} weight={value === id ? "bold" : "regular"} />
          {label}
        </button>
      ))}
    </div>
  );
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
  // Until we know who is here, the switch page is the safe choice: it opens for anyone.
  const signedOut = me.data && !me.data.user;
  const href = signedOut ? "/login" : home && !home.startsWith("/mobile") ? home : null;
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
  children: ReactNode;
}) {
  const device = useDevice();
  const tablet = device === "tablet";
  return (
    <DeviceContext value={device}>
      <AppKindContext value={kind}>
        <IconContext.Provider value={iconDefaults}>
          <div
            data-app-kind={kind}
            className={cn(
              "flex min-h-dvh items-center justify-center gap-16 bg-canvas md:pt-16 md:pb-3 lg:px-10",
              tablet && "md:px-6",
              !tablet && "lg:pt-3 lg:pb-3",
              kind && jakarta.variable,
            )}
          >
            <div className="fixed top-4 left-4 z-10 hidden md:block">
              <BackToWebsite />
            </div>
            <div
              className={cn(
                "fixed top-4 left-1/2 z-10 hidden -translate-x-1/2 md:block",
                !tablet && "lg:hidden",
              )}
            >
              <DeviceSwitch value={device} />
            </div>
            {/* Beside the floating Guide button: it themes the website and the app alike. */}
            <div className="fixed top-3 right-28 z-30 hidden md:block">
              {kind ? <AppThemeMenu /> : <ThemeMenu floating />}
            </div>

            <div className={cn("hidden max-w-96", !tablet && "lg:block")}>
              <div className="mb-10 w-fit">
                <DeviceSwitch value={device} />
              </div>
              <p className="flex items-center gap-2.5 text-label font-semibold tracking-[0.12em] text-ink-500 uppercase">
                <span
                  aria-hidden="true"
                  className="flex size-7 items-center justify-center rounded-control bg-ink-900 text-page"
                >
                  <HeartPulse className="size-3.5" strokeWidth={2} />
                </span>
                Medisense
              </p>
              <h1 className="mt-6 type-display text-[52px] leading-[1.02] tracking-tight">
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
                className="relative flex h-[min(52rem,calc(100dvh-7rem))] w-[min(80rem,100%)] overflow-hidden rounded-[40px] border-[14px] border-ink-900 bg-page shadow-overlay ring-1 ring-border-strong"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 -left-[9px] z-30 size-1.5 -translate-y-1/2 rounded-full bg-ink-700"
                />
                <StatusBar />
                {!hideTabs && <AppTabBar rail tabs={tabs} active={active} onTab={onTab} />}
                <div className="relative flex min-w-0 flex-1 flex-col">
                  <div
                    data-app-content
                    className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain app-safe-top pb-10"
                  >
                    <div className="@container mx-auto w-full max-w-5xl px-2">{children}</div>
                  </div>
                  {overlay}
                </div>
              </div>
            ) : (
              <div
                data-app="phone"
                className="relative flex h-dvh w-full flex-col overflow-hidden bg-page md:h-[866px] md:w-[412px] md:flex-none md:rounded-[56px] md:border-[11px] md:border-ink-900 md:shadow-overlay md:ring-1 md:ring-border-strong"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-2.5 left-1/2 z-30 hidden h-6 w-24 -translate-x-1/2 rounded-full bg-ink-900 md:block"
                />
                <StatusBar />
                <div
                  data-app-content
                  className={cn(
                    "no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain app-safe-top",
                    hideTabs ? "pb-6" : "pb-28",
                  )}
                >
                  {children}
                </div>
                {!hideTabs && <AppTabBar tabs={tabs} active={active} onTab={onTab} />}
                {overlay}
              </div>
            )}
          </div>
        </IconContext.Provider>
      </AppKindContext>
    </DeviceContext>
  );
}
