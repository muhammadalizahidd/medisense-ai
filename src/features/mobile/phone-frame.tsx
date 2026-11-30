"use client";

import {
  ArrowLeft,
  BatteryFull,
  Bell,
  ChevronLeft,
  ChevronRight,
  Check,
  HeartPulse,
  LockKeyhole,
  Signal,
  Smartphone,
  Tablet,
  Wifi,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ThemeMenu } from "@/components/shell/theme-menu";
import { ButtonLink } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { cn } from "@/lib/cn";
import { useNow, useResource } from "@/lib/live/client";

/*
 * Which device the apps are drawn in on a large screen: a phone, or a tablet in landscape. The
 * choice is shared by every app and remembered in this browser. On a real phone it is always the
 * phone, because the app fills the screen.
 */
export type Device = "phone" | "tablet";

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

/** The device the current app is drawn in, for parts that lay out differently on a tablet. */
const DeviceContext = createContext<Device>("phone");
export const useFrameDevice = () => useContext(DeviceContext);

const devices: { id: Device; label: string; icon: LucideIcon }[] = [
  { id: "phone", label: "Phone", icon: Smartphone },
  { id: "tablet", label: "Tablet", icon: Tablet },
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
      {devices.map(({ id, label, icon: Icon }) => (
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
          <Icon className="size-4" strokeWidth={value === id ? 2 : 1.75} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

/** One section button: along the bottom on a phone, down the side rail on a tablet. */
function SectionButton({
  label,
  icon: Icon,
  badge,
  current,
  onClick,
  className,
}: {
  label: string;
  icon: LucideIcon;
  badge?: number;
  current: boolean;
  onClick: () => void;
  className: string;
}) {
  return (
    <button
      type="button"
      aria-current={current ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "group flex cursor-pointer flex-col items-center justify-center gap-0.5 transition-transform duration-150 active:scale-95",
        className,
      )}
    >
      <span
        className={cn(
          "relative flex h-9 w-16 items-center justify-center rounded-full transition-colors duration-200",
          current
            ? "bg-accent-tint text-accent"
            : "text-ink-500 group-hover:bg-canvas group-hover:text-ink-900",
        )}
      >
        <Icon
          className={cn("size-6 flex-none", current && "fill-accent/15")}
          strokeWidth={current ? 2.25 : 1.75}
          aria-hidden="true"
        />
        {badge ? <CountBadge count={badge} className="-top-1 right-2" /> : null}
      </span>
      <span
        className={cn(
          "max-w-full truncate text-caption",
          current ? "font-semibold text-accent" : "font-medium text-ink-500",
        )}
      >
        {label}
      </span>
    </button>
  );
}

/** The red unread count that sits on a tab icon or the bell. */
function CountBadge({ count, className }: { count: number; className?: string }) {
  return (
    <span
      className={cn(
        "absolute flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 border-surface bg-over-dot px-1 text-label leading-none font-bold tracking-normal text-surface",
        className,
      )}
    >
      {count > 9 ? "9+" : count}
      <span className="sr-only"> unread</span>
    </span>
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
      className="pointer-events-none absolute inset-x-0 top-0 z-20 hidden h-11 items-center justify-between bg-page px-7 text-caption font-semibold text-ink-900 md:flex"
    >
      <span>{time}</span>
      <span className="flex items-center gap-1">
        <Signal className="size-3.5" strokeWidth={2.5} />
        <Wifi className="size-3.5" strokeWidth={2.5} />
        <BatteryFull className="size-4" strokeWidth={2} />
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

/** Full-screen on a phone. On a larger screen, a device beside a short description of the app. */
export function PhoneFrame({
  name,
  description,
  features,
  tabs,
  active,
  onTab,
  overlay,
  children,
}: {
  name: string;
  description: string;
  features: string[];
  tabs: { id: string; label: string; icon: LucideIcon; badge?: number }[];
  active: string;
  onTab: (id: string) => void;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const device = useDevice();
  const tablet = device === "tablet";
  const sections = tabs.map(({ id, label, icon, badge }) => ({
    id,
    label,
    icon,
    badge,
    current: active === id,
    onClick: () => onTab(id),
  }));
  return (
    <DeviceContext value={device}>
      <div
        className={cn(
          "flex min-h-dvh items-center justify-center gap-16 bg-canvas md:pt-16 md:pb-3 lg:px-10",
          tablet && "md:px-6",
        )}
      >
        <div className="fixed top-4 left-4 z-10 hidden md:block">
          <BackToWebsite />
        </div>
        <div className="fixed top-4 left-1/2 z-10 hidden -translate-x-1/2 md:block">
          <DeviceSwitch value={device} />
        </div>
        {/* Beside the floating Guide button: it themes the website and the app alike. */}
        <div className="fixed top-3 right-28 z-30 hidden md:block">
          <ThemeMenu floating />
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
          <h1 className="mt-6 type-display text-[52px] leading-[1.02] tracking-tight">{name}</h1>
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
            <nav
              aria-label="App sections"
              className="no-scrollbar flex w-24 flex-none flex-col items-center gap-1 overflow-y-auto border-r border-border bg-surface pt-14 pb-4"
            >
              {sections.map(({ id, ...section }) => (
                <SectionButton key={id} {...section} className="h-17 w-full flex-none" />
              ))}
            </nav>
            <div className="relative flex min-w-0 flex-1 flex-col">
              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10">
                <div className="@container mx-auto w-full max-w-5xl px-2">{children}</div>
              </div>
              {overlay}
            </div>
          </div>
        ) : (
          <div
            data-app="phone"
            className="relative flex h-dvh w-full flex-col overflow-hidden bg-page md:h-[954px] md:w-[452px] md:flex-none md:rounded-[56px] md:border-[11px] md:border-ink-900 md:shadow-overlay md:ring-1 md:ring-border-strong"
          >
            <span
              aria-hidden="true"
              className="absolute top-2.5 left-1/2 z-30 hidden h-6 w-24 -translate-x-1/2 rounded-full bg-ink-900 md:block"
            />
            <StatusBar />
            <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pb-28">
              {children}
            </div>
            <nav
              aria-label="App sections"
              className="absolute inset-x-0 bottom-0 z-10 border-t border-border bg-surface"
            >
              <div className="flex px-1.5 pt-1.5 pb-1">
                {sections.map(({ id, ...section }) => (
                  <SectionButton key={id} {...section} className="h-16 min-w-0 flex-1" />
                ))}
              </div>
              <span
                aria-hidden="true"
                className="mx-auto mb-2 hidden h-1.5 w-32 rounded-full bg-ink-900 md:block"
              />
              <span
                aria-hidden="true"
                className="block h-[env(safe-area-inset-bottom)] md:hidden"
              />
            </nav>
            {overlay}
          </div>
        )}
      </div>
    </DeviceContext>
  );
}

/** The Medisense two-leaf mark, drawn in the theme's accent. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 28" aria-hidden="true" className={cn("h-7 w-8 flex-none", className)}>
      <path d="M1 3c9 0 15 5 15 13v9C7 25 1 18 1 9Z" className="fill-accent" />
      <path d="M31 6c-8 0-13 4-13 11v8c8-1 13-7 13-14Z" className="fill-accent-fill" />
    </svg>
  );
}

/** Soft rolling shapes behind a landing greeting. Flat fills only. */
function AppHeaderArt() {
  return (
    <svg
      viewBox="0 0 240 150"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute right-0 bottom-0 h-36 w-3/4 fill-accent-tint"
    >
      <path d="M0 150C50 140 70 80 130 62s75 14 110-42v130Z" opacity="0.5" />
      <path d="M40 150c40-8 62-52 108-56s60 22 92-4v60Z" opacity="0.7" />
      <path d="M90 150c30-4 48-26 80-28s46 10 70-2v30Z" />
    </svg>
  );
}

/** The signed-in person's photo, with a dot that says whether updates are live. */
export function ProfileButton({
  name,
  kind,
  live = true,
  onClick,
}: {
  name: string;
  kind?: "staff" | "patient";
  live?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label="My profile"
      onClick={onClick}
      className="relative flex-none cursor-pointer rounded-full active:scale-95"
    >
      <Avatar name={name} kind={kind} size={52} className="ring-4 ring-surface" />
      <i
        aria-hidden="true"
        className={cn(
          "absolute right-0 bottom-0 size-3.5 rounded-full border-2 border-surface",
          live ? "bg-healthy-dot" : "bg-watch-dot",
        )}
      />
    </button>
  );
}

/**
 * The heading at the top of a screen. A "landing" header (the first tab of each app) carries the
 * brand, the bell, the photo and a two-line greeting; every other screen has a plain title.
 */
export function AppHeader({
  variant = "plain",
  eyebrow,
  title,
  name,
  aside,
  onBell,
  bellCount,
  children,
}: {
  variant?: "landing" | "plain";
  eyebrow?: string;
  title: string;
  /** The second, coloured line of a landing greeting. */
  name?: string;
  aside?: ReactNode;
  onBell?: () => void;
  bellCount?: number;
  children?: ReactNode;
}) {
  if (variant === "landing")
    return (
      <header className="relative px-4 pt-14 pb-4 md:pt-13">
        <AppHeaderArt />
        <div className="relative flex items-center gap-2">
          <p className="flex min-w-0 flex-1 items-center gap-2 text-app-brand font-bold tracking-tight text-ink-900">
            <BrandMark />
            Medisense
          </p>
          {onBell && (
            <button
              type="button"
              aria-label={bellCount ? `Notifications, ${bellCount} unread` : "Notifications"}
              onClick={onBell}
              className="relative flex size-11 flex-none cursor-pointer items-center justify-center rounded-full text-ink-900 active:scale-95"
            >
              <Bell className="size-6" strokeWidth={1.75} aria-hidden="true" />
              {bellCount ? <CountBadge count={bellCount} className="top-0.5 right-0.5" /> : null}
            </button>
          )}
          {aside}
        </div>
        <div className="relative mt-1">
          {eyebrow && <p className="text-body text-ink-500">{eyebrow}</p>}
          <h2 className="mt-1 type-app-hero text-ink-900">
            {name ? `${title},` : title}
            {name && <span className="block break-words text-accent">{name}</span>}
          </h2>
          {children}
        </div>
      </header>
    );
  return (
    <header className="px-4 pt-14 pb-4 md:pt-15">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && <p className="text-small text-ink-500">{eyebrow}</p>}
          <h2 className="mt-0.5 text-app-page font-bold tracking-tight text-ink-900">{title}</h2>
        </div>
        {aside}
      </div>
      {children}
    </header>
  );
}

const card = "rounded-card border border-border bg-surface shadow-lift";

export function AppCard({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mb-3 p-4", card, className)}>
      {(title || action) && (
        <div className="mb-2.5 flex items-start justify-between gap-2">
          <div className="min-w-0">
            {title && <h3 className="type-app-card text-ink-900">{title}</h3>}
            {subtitle && <p className="text-small text-ink-500">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** A heading between groups of cards. */
export function AppSection({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mt-5 mb-2 flex items-end justify-between gap-2 px-0.5">
      <div className="min-w-0">
        <h3 className="type-app-title text-ink-900">{title}</h3>
        {subtitle && <p className="text-small text-ink-500">{subtitle}</p>}
      </div>
      {action && <div className="flex-none self-center">{action}</div>}
    </div>
  );
}

/** "7 items ›": how many, and a way in. */
export function CountPill({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  const pill =
    "inline-flex h-8 items-center gap-1 rounded-full bg-accent-tint px-3 text-caption font-semibold text-accent";
  if (!onClick) return <span className={pill}>{children}</span>;
  return (
    <button type="button" onClick={onClick} className={cn(pill, "cursor-pointer active:scale-95")}>
      {children}
      <ChevronRight className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
    </button>
  );
}

/** One card holding a list of rows. */
export function AppListCard({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <ul aria-label={label} className={cn("mb-3 overflow-hidden", card, className)}>
      {children}
    </ul>
  );
}

/** A row of a list card: a tile or photo, two lines, and where it leads. */
export function AppRow({
  icon,
  tone = "blue",
  leading,
  title,
  subtitle,
  meta,
  trailing,
  onClick,
  disabled,
}: {
  icon?: LucideIcon;
  tone?: BadgeTone;
  /** A photo or date tile in place of the icon. */
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const body = (
    <>
      {leading ?? (icon ? <IconBadge icon={icon} tone={tone} size={40} /> : null)}
      <span className="flex min-w-0 flex-1 items-center gap-2 self-stretch border-b border-border py-3 pr-4 group-last/row:border-0">
        <span className="min-w-0 flex-1">
          <span className="block text-body leading-5 font-semibold text-ink-900">{title}</span>
          {subtitle && <span className="line-clamp-2 text-small text-ink-500">{subtitle}</span>}
        </span>
        {meta && <span className="flex-none text-small text-ink-700 tabular-nums">{meta}</span>}
        {trailing ??
          (onClick ? (
            <ChevronRight className="size-4.5 flex-none text-ink-900" aria-hidden="true" />
          ) : null)}
      </span>
    </>
  );
  const row = "flex min-h-16 w-full items-center gap-3 pl-4 text-left";
  return (
    <li className="group/row">
      {onClick ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onClick}
          className={cn(row, "cursor-pointer hover:bg-sunken disabled:cursor-default")}
        >
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

/** Up to three figures at a glance, each its own tappable card. */
export function AppStatTiles({
  tiles,
}: {
  tiles: {
    label: string;
    value: ReactNode;
    icon: LucideIcon;
    tone: BadgeTone;
    onClick?: () => void;
  }[];
}) {
  return (
    <ul className="mb-3 grid grid-cols-3 gap-2.5">
      {tiles.map((t) => (
        <li key={t.label} className="@container min-w-0">
          <button
            type="button"
            disabled={!t.onClick}
            onClick={t.onClick}
            className={cn(
              "flex h-full w-full cursor-pointer flex-col items-start gap-1.5 p-2.5 text-left active:scale-[0.98] disabled:cursor-default @min-[7.75rem]:flex-row @min-[7.75rem]:items-center @min-[7.75rem]:gap-2",
              card,
            )}
          >
            <IconBadge icon={t.icon} tone={t.tone} size={36} />
            <span className="min-w-0">
              <span className="block text-section leading-6 font-bold whitespace-nowrap text-ink-900 tabular-nums">
                {t.value}
              </span>
              <span className="block text-caption text-ink-700">{t.label}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The one thing worth opening: a large tile and title, with up to two quick actions under it. */
export function AppFeatureCard({
  leading,
  title,
  subtitle,
  onClick,
  actions,
}: {
  leading: ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
  actions?: {
    label: string;
    icon: LucideIcon;
    onClick: () => void;
    alert?: boolean;
    count?: number;
  }[];
}) {
  return (
    <section aria-label={title} className={cn("mb-3 overflow-hidden", card)}>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full cursor-pointer items-center gap-3 p-3.5 text-left hover:bg-sunken"
      >
        {leading}
        <span className="min-w-0 flex-1">
          <span className="block type-app-title text-ink-900">{title}</span>
          <span className="block text-small leading-5 text-ink-700">{subtitle}</span>
        </span>
        <ChevronRight className="size-5 flex-none text-ink-900" aria-hidden="true" />
      </button>
      {actions && actions.length > 0 && (
        <div className="mx-3.5 grid auto-cols-fr grid-flow-col divide-x divide-border border-t border-border">
          {actions.map(({ label, icon: Icon, onClick: run, alert, count }) => (
            <button
              key={label}
              type="button"
              onClick={run}
              className={cn(
                "flex min-h-12 cursor-pointer items-center justify-center gap-2 text-small font-semibold",
                alert ? "text-over" : "text-ink-900",
              )}
            >
              <Icon
                className={cn("size-4.5", !alert && "text-accent")}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              {label}
              {count ? (
                <span className="rounded-full bg-over-bg px-1.5 text-caption text-over">
                  {count}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** A white calendar leaf: weekday, day and month. */
export function DateTile({ iso, small }: { iso: string; small?: boolean }) {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return (
    <span
      className={cn(
        "flex flex-none flex-col items-center rounded-control border border-border bg-surface leading-tight text-ink-900",
        small ? "w-13 py-1" : "w-19 py-2",
      )}
    >
      <span className="text-caption font-semibold text-ink-500">{part("weekday")}</span>
      <span className={cn("font-bold", small ? "text-app-title" : "text-app-figure")}>
        {part("day")}
      </span>
      <span className="text-caption font-bold text-accent">{part("month")}</span>
    </span>
  );
}

/** The accent card for the next thing that matters: the next visit, or today's briefing. */
export function AppHeroCard({
  label,
  icon: Icon,
  chip,
  watermark: Watermark,
  footer,
  children,
}: {
  label: string;
  icon: LucideIcon;
  chip?: ReactNode;
  watermark?: LucideIcon;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="relative mb-3 overflow-hidden rounded-card bg-accent-fill p-4 text-on-accent shadow-lift"
    >
      {Watermark && (
        <Watermark
          aria-hidden="true"
          strokeWidth={1.25}
          className="pointer-events-none absolute top-14 right-3 size-24 opacity-10"
        />
      )}
      <div className="relative flex items-center gap-2.5">
        <Icon className="size-6 flex-none" strokeWidth={1.75} aria-hidden="true" />
        <h3 className="min-w-0 flex-1 type-app-card">{label}</h3>
        {chip && (
          <span className="flex h-8 flex-none items-center gap-1.5 rounded-full bg-on-accent/15 px-3 text-small font-semibold">
            {chip}
          </span>
        )}
      </div>
      <div className="relative mt-3">{children}</div>
      {footer && (
        <div className="relative mt-3.5 flex items-center gap-2.5 border-t border-on-accent/25 pt-3.5">
          {footer}
        </div>
      )}
    </section>
  );
}

/** The two buttons that sit on a hero card: a round icon one and the white pill. */
export const heroIconButton =
  "flex size-11 flex-none cursor-pointer items-center justify-center rounded-full bg-on-accent/15 active:scale-95";
export const heroPillButton =
  "flex h-11 flex-none cursor-pointer items-center justify-center gap-1.5 rounded-full bg-surface px-4 text-small font-semibold text-accent active:scale-[0.98]";

/** What a screen shows when there is nothing yet: never a blank screen. */
export function AppEmpty({
  icon: Icon,
  title,
  children,
  action,
  compact,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "mb-3 flex flex-col items-center rounded-card border border-dashed border-border-strong bg-surface text-center",
        compact ? "px-5 py-5" : "px-6 py-9",
      )}
    >
      <IconBadge
        icon={Icon}
        tone="accent"
        size={compact ? 44 : 56}
        className={compact ? "mb-3" : "mb-4"}
      />
      <p className="type-app-card text-ink-900">{title}</p>
      {children && <p className="mt-1 max-w-68 text-small text-ink-700">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** A panel that rises from the bottom, inside the phone. */
export function AppSheet({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const tablet = useFrameDevice() === "tablet";
  return (
    <div
      className={cn(
        "absolute inset-0 z-30 flex flex-col",
        tablet ? "items-center justify-center p-8" : "justify-end",
      )}
    >
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-scrim"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "relative flex flex-col bg-raised",
          tablet
            ? "max-h-[85%] w-full max-w-xl rounded-sheet shadow-overlay"
            : "max-h-[88%] rounded-t-sheet shadow-overlay",
        )}
      >
        {!tablet && (
          <span aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-border-strong" />
        )}
        <header className="flex items-center justify-between gap-3 px-5 pt-3 pb-3">
          <h3 className="type-app-title text-ink-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="flex size-10 flex-none cursor-pointer items-center justify-center rounded-full bg-sunken text-ink-700"
          >
            <X className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && (
          <footer className="flex gap-2 border-t border-border px-5 py-3 *:min-h-12">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

/**
 * A full portal screen inside the app: the same screen and data as the web, with the app's own
 * back button. Pages opened here hide the desktop sidebar and top bar (html[data-embedded]).
 */
export function AppWebView({
  title,
  href,
  onClose,
}: {
  title: string;
  href: string;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-page">
      <header className="flex items-center gap-3 border-b border-border bg-page px-4 pt-12 pb-3">
        <button
          type="button"
          aria-label="Back"
          onClick={onClose}
          className="flex size-10 flex-none cursor-pointer items-center justify-center rounded-full bg-surface shadow-lift"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <p className="min-w-0 flex-1 truncate type-app-card text-ink-900">{title}</p>
      </header>
      <div className="relative min-h-0 flex-1">
        {/* Behind the page: it shows until the page paints over it, not until every file loads. */}
        {!loaded && (
          <div className="absolute inset-0 flex flex-col gap-3 p-4" aria-hidden="true">
            <div className="h-24 animate-pulse rounded-card bg-sunken" />
            <div className="h-40 animate-pulse rounded-card bg-sunken" />
            <div className="h-40 animate-pulse rounded-card bg-sunken" />
          </div>
        )}
        <iframe
          title={title}
          src={`${href}${href.includes("?") ? "&" : "?"}embed=1`}
          onLoad={() => setLoaded(true)}
          allow="camera; microphone; display-capture; autoplay"
          className="absolute inset-0 size-full border-0 bg-transparent"
        />
      </div>
    </div>
  );
}

export type BadgeTone =
  "blue" | "orange" | "teal" | "violet" | "green" | "amber" | "red" | "indigo" | "ink" | "accent";

/** One colour per kind of thing, the same in every app. */
export const kindTone = {
  visit: "blue",
  document: "blue",
  referral: "orange",
  plan: "green",
  money: "violet",
  message: "accent",
  task: "teal",
  alert: "red",
  ai: "accent",
} satisfies Record<string, BadgeTone>;

const badgeTones: Record<BadgeTone, string> = {
  blue: "[--tile:var(--color-kind-blue)]",
  orange: "[--tile:var(--color-kind-orange)]",
  teal: "[--tile:var(--color-kind-teal)]",
  violet: "[--tile:var(--color-kind-violet)]",
  green: "[--tile:var(--color-healthy)]",
  amber: "[--tile:var(--color-watch)]",
  red: "[--tile:var(--color-over)]",
  indigo: "[--tile:var(--color-available)]",
  ink: "[--tile:var(--color-ink-500)]",
  accent: "[--tile:var(--color-accent)]",
};

/** A soft, rounded-square tile with an icon: each kind of thing keeps its own colour. */
export function IconBadge({
  icon: Icon,
  tone = "blue",
  size = 40,
  className,
}: {
  icon: ComponentType<{
    className?: string;
    style?: CSSProperties;
    strokeWidth?: number;
  }>;
  tone?: BadgeTone;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn(
        "flex flex-none items-center justify-center rounded-control icon-soft",
        badgeTones[tone],
        className,
      )}
    >
      <Icon style={{ width: size * 0.52, height: size * 0.52 }} strokeWidth={1.75} />
    </span>
  );
}
