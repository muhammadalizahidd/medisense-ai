"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  CircleDashed,
  CircleSlash,
  ClipboardList,
  FileSignature,
  HelpCircle,
  Inbox,
  type LucideIcon,
  MinusCircle,
  ShieldAlert,
  CirclePlus,
  Timer,
  Users,
  Wallet,
  Workflow,
  History,
  AlertTriangle,
  Clock,
  CircleDot,
  House,
  School,
  Video,
  Baby,
  UsersRound,
  MapPin,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/live/client";
import {
  AREAS,
  changeLabel,
  coverageLabel,
  severityLabel,
  type AreaId,
  placeLabel,
  type Change,
  type Coverage,
  type Place,
  type Severity,
} from "@/lib/ops-audit/daily";

/** One colour and icon per place a visit happens, used everywhere a visit is shown. */
export const PLACE_LOOK: Record<Place, { icon: LucideIcon; tone: string }> = {
  Home: { icon: House, tone: "bg-kind-teal/12 text-kind-teal" },
  School: { icon: School, tone: "bg-kind-orange/12 text-kind-orange" },
  Telehealth: { icon: Video, tone: "bg-kind-violet/12 text-kind-violet" },
  Daycare: { icon: Baby, tone: "bg-kind-blue/12 text-kind-blue" },
  "Day program": { icon: UsersRound, tone: "bg-kind-blue/12 text-kind-blue" },
  Community: { icon: MapPin, tone: "bg-healthy-bg text-healthy" },
};

/** "Home visit 3": where visits happened, as a small coloured chip. */
export function PlaceChip({ place, count }: { place: Place; count?: number }) {
  const { icon: Icon, tone } = PLACE_LOOK[place];
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold whitespace-nowrap",
        tone,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {placeLabel[place]}
      {count !== undefined && <span className="tabular-nums">{count}</span>}
    </span>
  );
}

/** One colour per area, so each part of the journey is recognisable at a glance. */
export const AREA_LOOK: Record<AreaId, { icon: LucideIcon; tile: string; bar: string }> = {
  referrals: { icon: Inbox, tile: "bg-kind-teal/12 text-kind-teal", bar: "bg-kind-teal" },
  patients: {
    icon: ShieldAlert,
    tile: "bg-kind-violet/12 text-kind-violet",
    bar: "bg-kind-violet",
  },
  capacity: { icon: Users, tile: "bg-kind-blue/12 text-kind-blue", bar: "bg-kind-blue" },
  timesheets: { icon: Timer, tile: "bg-kind-orange/12 text-kind-orange", bar: "bg-kind-orange" },
  visits: { icon: CalendarCheck, tile: "bg-accent-tint text-accent", bar: "bg-accent-fill" },
  plans: { icon: ClipboardList, tile: "bg-healthy-bg text-healthy", bar: "bg-healthy-dot" },
  notes: { icon: FileSignature, tile: "bg-available-bg text-available", bar: "bg-available-dot" },
  billing: { icon: Wallet, tile: "bg-watch-bg text-watch", bar: "bg-watch-dot" },
  comms: { icon: Workflow, tile: "bg-kind-violet/12 text-kind-violet", bar: "bg-kind-violet" },
  access: { icon: History, tile: "bg-kind-blue/12 text-kind-blue", bar: "bg-kind-blue" },
};

export const areaName = (id: AreaId) => AREAS.find((a) => a.id === id)?.name ?? id;

/** A soft coloured square with an icon: the visual anchor of cards and rows. */
export function IconTile({
  icon: Icon,
  tone,
  size = "md",
}: {
  icon: LucideIcon;
  tone: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex flex-none items-center justify-center rounded-control",
        size === "sm" ? "size-7" : size === "md" ? "size-9" : "size-12",
        tone,
      )}
    >
      <Icon
        className={size === "sm" ? "size-3.5" : size === "md" ? "size-4.5" : "size-6"}
        strokeWidth={1.9}
      />
    </span>
  );
}

// Literal class names so Tailwind sees them: the solid fill that matches each tinted tone.
const SOLID: Record<string, string> = {
  "text-accent": "bg-accent-fill",
  "text-healthy": "bg-healthy-dot",
  "text-over": "bg-over-dot",
  "text-watch": "bg-watch-dot",
  "text-available": "bg-available-dot",
  "text-kind-violet": "bg-kind-violet",
  "text-kind-teal": "bg-kind-teal",
  "text-kind-blue": "bg-kind-blue",
  "text-kind-orange": "bg-kind-orange",
};

/** A bold, solid colour badge: the tinted tone ("bg-… text-healthy") becomes a full fill. */
export function SolidIcon({
  icon: Icon,
  tone,
  size = "md",
  ring = false,
}: {
  icon: LucideIcon;
  tone: string;
  size?: "sm" | "md" | "lg";
  /** A ring that lifts the badge off a dark band. */
  ring?: boolean;
}) {
  const text = tone.split(" ").find((c) => c in SOLID);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex flex-none items-center justify-center text-on-accent",
        size === "sm"
          ? "size-10 rounded-control"
          : size === "md"
            ? "size-11 rounded-control"
            : "size-13 rounded-card",
        text ? SOLID[text] : "bg-accent-fill",
        ring && "ring-4 ring-sidebar-border",
      )}
    >
      <Icon
        className={size === "sm" ? "size-5" : size === "md" ? "size-6" : "size-7"}
        strokeWidth={2.1}
      />
    </span>
  );
}

export function AreaTile({ id, size = "md" }: { id: AreaId; size?: "sm" | "md" | "lg" }) {
  const look = AREA_LOOK[id];
  return <IconTile icon={look.icon} tone={look.tile} size={size} />;
}

/** An area name with its little coloured icon, for table cells. */
export function AreaChip({ id }: { id: AreaId }) {
  const Icon = AREA_LOOK[id].icon;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 text-caption font-medium text-ink-700">
      <span
        className={cn(
          "flex size-5 flex-none items-center justify-center rounded-tag",
          AREA_LOOK[id].tile,
        )}
      >
        <Icon className="size-3" strokeWidth={2} aria-hidden="true" />
      </span>
      <span className="truncate">{areaName(id)}</span>
    </span>
  );
}

const pill =
  "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold whitespace-nowrap";

const SEV: Record<Severity, { look: string; icon: LucideIcon }> = {
  high: { look: "bg-over-bg text-over", icon: AlertTriangle },
  medium: { look: "bg-watch-bg text-watch", icon: Clock },
  low: { look: "bg-available-bg text-available", icon: CircleDot },
};

export function PriorityBadge({ severity }: { severity: Severity }) {
  const Icon = SEV[severity].icon;
  return (
    <span className={cn(pill, SEV[severity].look)}>
      <Icon className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
      {severityLabel[severity]}
    </span>
  );
}

const CHANGE: Record<Change, { look: string; icon: LucideIcon }> = {
  new: { look: "bg-kind-blue/12 text-kind-blue", icon: CirclePlus },
  "still-open": { look: "border border-border-strong text-ink-700", icon: CircleDashed },
  worse: { look: "bg-over-bg text-over", icon: ArrowUpRight },
  better: { look: "bg-healthy-bg text-healthy", icon: ArrowDownRight },
  resolved: { look: "bg-healthy-bg text-healthy", icon: CheckCircle2 },
  unverified: { look: "bg-watch-bg text-watch", icon: HelpCircle },
};

export function ChangeBadge({ change }: { change: Change }) {
  const Icon = CHANGE[change].icon;
  return (
    <span className={cn(pill, CHANGE[change].look)}>
      <Icon className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
      {changeLabel[change]}
    </span>
  );
}

const COVER: Record<Coverage, { look: string; icon: LucideIcon }> = {
  checked: { look: "bg-healthy-bg text-healthy", icon: CheckCircle2 },
  partial: { look: "bg-watch-bg text-watch", icon: CircleDashed },
  "not-checked": { look: "bg-over-bg text-over", icon: CircleSlash },
  off: { look: "bg-sunken text-ink-500", icon: MinusCircle },
};

export function CoverageBadge({ coverage }: { coverage: Coverage }) {
  const Icon = COVER[coverage].icon;
  return (
    <span className={cn(pill, COVER[coverage].look)}>
      <Icon className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
      {coverageLabel[coverage]}
    </span>
  );
}

/** A white card with a hairline border: the one container every section uses. */
export function Card({
  title,
  hint,
  icon,
  tone = "bg-accent-tint text-accent",
  action,
  children,
  className,
  flush = false,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** No inner padding: for tables and lists that run edge to edge. */
  flush?: boolean;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-surface",
        className,
      )}
    >
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {icon && <IconTile icon={icon} tone={tone} />}
            <div className="min-w-0">
              <h2 className="text-section font-semibold text-ink-900">{title}</h2>
              {hint && <p className="text-caption text-ink-500">{hint}</p>}
            </div>
          </div>
          {action}
        </header>
      )}
      <div className={cn("flex-1", !flush && "p-5")}>{children}</div>
    </section>
  );
}

const day = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  weekday: "short",
  day: "numeric",
  month: "short",
});
const time = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Brisbane",
  hour: "numeric",
  minute: "2-digit",
});
export const fmtDay = (iso: string) => day.format(new Date(iso));
export const fmtTime = (iso: string) => time.format(new Date(iso));
export const fmtWhen = (iso: string) => `${fmtDay(iso)}, ${fmtTime(iso)}`;

/** "Due today", "2 days late" or "Due Mon 7 Dec", with the late ones in red. */
export function DueText({ iso }: { iso: string }) {
  // The clock is read after hydration, so the server's HTML always matches.
  const now = useNow();
  if (now === null) return <span className="text-caption text-ink-500">Due {fmtDay(iso)}</span>;
  const ms = new Date(iso).getTime() - now;
  const days = Math.round(ms / 86_400_000);
  const late = ms < 0;
  return (
    <span className={cn("text-caption font-semibold", late ? "text-over" : "text-ink-700")}>
      {late
        ? days === 0
          ? "Due today"
          : `${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"} late`
        : days === 0
          ? "Due today"
          : `Due ${fmtDay(iso)}`}
    </span>
  );
}

/** Adds one query value to a link that may already carry ?report=. */
export const withParam = (href: string, key: string, value: string) =>
  `${href}${href.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}`;
