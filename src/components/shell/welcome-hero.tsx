"use client";

import {
  CalendarDays,
  CalendarPlus,
  ChartColumn,
  Clock3,
  FileSignature,
  MapPin,
  MessagesSquare,
  Receipt,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNow, useSession } from "@/lib/live/client";
import { greetingAt } from "@/lib/live/time";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";

const ZONE = "Australia/Brisbane";

export type WelcomeAction = { href: string; label: string; icon: LucideIcon };

/**
 * The welcome panel at the top of each person's home page: their name, a greeting for the time
 * of day, today's date and time in Brisbane, and two shortcuts. A solid accent panel with quiet
 * rings for depth (no gradients or glow).
 */
export function WelcomeHero({
  name,
  place = "Brisbane, QLD",
  line,
  actions,
}: {
  name: string;
  place?: string;
  line: string;
  actions: WelcomeAction[];
}) {
  const now = useNow();
  const first = name.split(" ")[0];
  const date =
    now === null
      ? null
      : new Intl.DateTimeFormat("en-AU", {
          timeZone: ZONE,
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(now);
  const time =
    now === null
      ? null
      : new Intl.DateTimeFormat("en-AU", { timeZone: ZONE, hour: "numeric", minute: "2-digit" })
          .format(now)
          .replace(/\s?([ap])\.?m\.?/i, " $1m");
  const pill =
    "inline-flex items-center gap-1.5 rounded-full bg-on-accent/15 px-2.5 py-0.5 text-caption font-semibold";

  return (
    <section
      aria-label="Welcome"
      className="relative isolate overflow-hidden rounded-card bg-accent-fill text-on-accent"
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-16 -z-10 h-[420px] w-[420px] text-on-accent opacity-[0.07]"
        viewBox="0 0 420 420"
        fill="none"
      >
        <circle cx="210" cy="210" r="200" stroke="currentColor" strokeWidth="36" />
        <circle cx="210" cy="210" r="120" stroke="currentColor" strokeWidth="24" />
        <circle cx="210" cy="210" r="48" fill="currentColor" />
      </svg>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 left-1/3 -z-10 h-64 w-64 text-on-accent opacity-[0.06]"
        viewBox="0 0 256 256"
        fill="none"
      >
        <circle cx="128" cy="128" r="112" stroke="currentColor" strokeWidth="28" />
      </svg>

      <div className="flex flex-col gap-5 px-6 py-5 md:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className={pill}>
              <CalendarDays className="size-3.5" strokeWidth={2} aria-hidden="true" />
              {date ?? "Today"}
            </span>
            {time && (
              <span className={`${pill} tabular-nums`}>
                <Clock3 className="size-3.5" strokeWidth={2} aria-hidden="true" />
                {time}
              </span>
            )}
            <span className={pill}>
              <MapPin className="size-3.5" strokeWidth={2} aria-hidden="true" />
              {place}
            </span>
          </p>
          <h1 className="mt-2.5 type-display text-h1 leading-tight">
            {now === null ? "Welcome" : greetingAt(now)}, {first}
          </h1>
          <p className="mt-1 text-small text-on-accent/85">{line}</p>
        </div>
        {actions.length > 0 && (
          <div className="flex flex-none flex-wrap gap-2.5">
            {actions.slice(0, 2).map((a, i) => (
              <Link
                key={a.href}
                href={a.href}
                className={
                  i === 0
                    ? "inline-flex h-10 items-center gap-2 rounded-control bg-surface px-4 text-small font-semibold text-accent transition-transform hover:-translate-y-px hover:text-accent hover:no-underline active:scale-[0.98]"
                    : "inline-flex h-10 items-center gap-2 rounded-control border border-on-accent/40 px-4 text-small font-semibold text-on-accent transition-colors hover:bg-on-accent/10 hover:text-on-accent hover:no-underline active:scale-[0.98]"
                }
              >
                <a.icon className="size-4" aria-hidden="true" />
                {a.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** Shortcuts offered to office staff, in order; each shows only if their role opens it. */
const STAFF_ACTIONS: WelcomeAction[] = [
  { href: "/care/schedule", label: "Book a visit", icon: CalendarPlus },
  { href: "/care/operations", label: "Work and approvals", icon: Workflow },
  { href: "/care/messages", label: "Messages", icon: MessagesSquare },
  { href: "/care/billing", label: "Billing", icon: Receipt },
  { href: "/care/reports", label: "View reports", icon: ChartColumn },
];

const THERAPIST_ACTIONS: WelcomeAction[] = [
  { href: "/therapist/schedule", label: "My schedule", icon: CalendarDays },
  { href: "/therapist/documentation", label: "Notes to write", icon: FileSignature },
];

/**
 * Shows the welcome panel on the page each person lands on after signing in, whatever their role.
 * The Super Admin's dashboard draws its own, so it is skipped there.
 */
export function HomeWelcome() {
  const { user, home } = useSession();
  const path = usePathname();
  if (!user || !home || path !== home || path === "/admin/home") return null;
  if (user.role === "therapist") {
    return (
      <WelcomeHero
        name={user.name}
        line="Your visits, notes and patients for today, all in one place."
        actions={THERAPIST_ACTIONS}
      />
    );
  }
  if (user.role !== "admin") return null;
  const access = pageAccessFor(user);
  const actions = STAFF_ACTIONS.filter((a) => a.href !== path && canOpenPage(a.href, access));
  return (
    <WelcomeHero
      name={user.name}
      line="Here's what's waiting for you today, from live records."
      actions={actions}
    />
  );
}
