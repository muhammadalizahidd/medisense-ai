import {
  Accessibility,
  Baby,
  Building2,
  CalendarCheck,
  ClipboardList,
  HardHat,
  HeartHandshake,
  House,
  LogOut,
  MapPin,
  School,
  Target,
  Users,
  Video,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Program } from "@/lib/live/program";

/**
 * The tags a visit or patient carries beside their status: the funding program, where the visit
 * happens and what kind it is. Each has its own icon and words, so colour is never the only cue.
 */
export const programLook: Record<Program, { icon: LucideIcon; tone: string; icons: string }> = {
  "Early Childhood": {
    icon: Baby,
    tone: "bg-program-early-bg text-program-early",
    icons: "text-program-early",
  },
  NDIS: {
    icon: Accessibility,
    tone: "bg-program-ndis-bg text-program-ndis",
    icons: "text-program-ndis",
  },
  "Workers Comp": {
    icon: HardHat,
    tone: "bg-program-workers-bg text-program-workers",
    icons: "text-program-workers",
  },
  "Aged Care": {
    icon: HeartHandshake,
    tone: "bg-program-aged-bg text-program-aged",
    icons: "text-program-aged",
  },
  Private: {
    icon: Wallet,
    tone: "bg-program-private-bg text-program-private",
    icons: "text-program-private",
  },
  DVA: {
    icon: Wallet,
    tone: "bg-program-private-bg text-program-private",
    icons: "text-program-private",
  },
  Other: {
    icon: Wallet,
    tone: "bg-program-private-bg text-program-private",
    icons: "text-program-private",
  },
};

const pill =
  "inline-flex h-6 items-center gap-1.5 rounded-tag px-2.5 text-caption leading-none font-semibold whitespace-nowrap";

export function ProgramTag({ program, className }: { program: Program; className?: string }) {
  const { icon: Icon, tone } = programLook[program];
  return (
    <span className={cn(pill, tone, className)}>
      <Icon className="size-3.5 flex-none" aria-hidden="true" />
      {program}
    </span>
  );
}

export type SettingKind =
  | "Home"
  | "Telehealth"
  | "Clinic"
  | "School"
  | "Daycare"
  | "Day Program"
  | "Community";

const settingIcons: Record<SettingKind, LucideIcon> = {
  Home: House,
  Telehealth: Video,
  Clinic: Building2,
  School,
  Daycare: Baby,
  "Day Program": Users,
  Community: MapPin,
};

const settingText: Record<SettingKind, string> = {
  Home: "Home visit",
  Telehealth: "Telehealth",
  Clinic: "Clinic",
  School: "School",
  Daycare: "Daycare",
  "Day Program": "Day Program",
  Community: "Community",
};

export function settingOf(mode: string): SettingKind {
  if (/tele|video/i.test(mode)) return "Telehealth";
  if (/home/i.test(mode)) return "Home";
  if (/day ?program/i.test(mode)) return "Day Program";
  if (/day ?care|child ?care/i.test(mode)) return "Daycare";
  if (/school/i.test(mode)) return "School";
  if (/clinic|centre|center/i.test(mode)) return "Clinic";
  return "Community";
}

/** Where the visit happens. Telehealth is tinted blue, everything else quiet grey. */
export function SettingTag({ mode, className }: { mode: string; className?: string }) {
  const kind = settingOf(mode);
  const Icon = settingIcons[kind];
  return (
    <span
      className={cn(
        pill,
        kind === "Telehealth" ? "bg-available-bg text-available" : "bg-tag-neutral text-ink-700",
        className,
      )}
    >
      <Icon className="size-3.5 flex-none" aria-hidden="true" />
      {settingText[kind]}
    </span>
  );
}

export type VisitKindId = "session" | "assessment" | "review" | "discharge" | "meeting";

export const visitKinds: Record<
  VisitKindId,
  { label: string; icon: LucideIcon; bar: string; text: string }
> = {
  session: {
    label: "Session",
    icon: CalendarCheck,
    bar: "bg-visit-session",
    text: "text-visit-session",
  },
  assessment: {
    label: "Initial assessment",
    icon: ClipboardList,
    bar: "bg-visit-assessment",
    text: "text-visit-assessment",
  },
  review: { label: "Plan review", icon: Target, bar: "bg-visit-review", text: "text-visit-review" },
  discharge: {
    label: "Discharge visit",
    icon: LogOut,
    bar: "bg-visit-discharge",
    text: "text-ink-700",
  },
  meeting: {
    label: "Case conference",
    icon: Users,
    bar: "bg-visit-meeting",
    text: "text-ink-700",
  },
};

/** A tinted tag with an optional icon, for the handful of states that aren't a status. */
export function IconTag({
  icon: Icon,
  tone = "bg-sunken text-ink-700",
  children,
  className,
}: {
  icon?: LucideIcon;
  tone?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn(pill, tone, className)}>
      {Icon && <Icon className="size-3.5 flex-none" aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Which colour a visit takes, from the purpose it was booked for. */
export function visitKindOf(purpose: string): VisitKindId {
  if (/discharge/i.test(purpose)) return "discharge";
  if (/assessment/i.test(purpose)) return "assessment";
  if (/review/i.test(purpose)) return "review";
  if (/meeting|conference/i.test(purpose)) return "meeting";
  return "session";
}
