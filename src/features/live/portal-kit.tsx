"use client";

import {
  Baby,
  Building2,
  House,
  MapPin,
  School,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, ApiError } from "@/lib/live/client";
import type { PortalAppointment } from "@/lib/live/portal";

/** Parts every page of the patient portal shares. */

export type View =
  | "home"
  | "family"
  | "visits"
  | "care"
  | "history"
  | "documents"
  | "messages"
  | "requests"
  | "account";

/** Opens the history, or one therapy in it. The address changes, so Back and links work. */
export function openHistory(therapy?: string) {
  const query = therapy ? `?therapy=${encodeURIComponent(therapy)}` : "";
  window.history.pushState(null, "", `/patient/history${query}`);
  window.scrollTo({ top: 0 });
}

/** Opens a page; for Messages, the chat to open can be named. */
export type Go = (view: View, chat?: string) => void;

/** How a visit happens, named the way patients say it. */
function visitKind(mode: string): { label: string; icon: LucideIcon } {
  const m = mode.toLowerCase();
  if (/tele|video/.test(m)) return { label: "Telehealth", icon: Video };
  if (/^home/.test(m)) return { label: "Home visit", icon: House };
  if (/school/.test(m)) return { label: "School visit", icon: School };
  if (/daycare/.test(m)) return { label: "Daycare", icon: Baby };
  if (/day program/.test(m)) return { label: "Day program", icon: Users };
  if (/clinic/.test(m)) return { label: "Clinic", icon: Building2 };
  return { label: "Community", icon: MapPin };
}

export function VisitKind({ mode }: { mode: string }) {
  const k = visitKind(mode);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <k.icon className="size-3.5" aria-hidden="true" />
      {k.label}
    </span>
  );
}

export const isVideo = (a: PortalAppointment) => /tele|video/i.test(a.mode);

export function DateBlock({ iso, large }: { iso: string; large?: boolean }) {
  const part = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", ...o }).format(
      new Date(iso),
    );
  return (
    <span
      className={cn(
        "grid flex-none place-items-center rounded-control bg-accent-tint text-center text-accent",
        large ? "w-20 py-3 text-body" : "w-14 py-1.5 text-caption",
      )}
    >
      <span className="leading-tight font-semibold">{part({ weekday: "short" })}</span>
      <span className={cn("leading-none font-bold", large ? "text-h1" : "text-h2")}>
        {part({ day: "numeric" })}
      </span>
      <span className="leading-tight">{part({ month: "short" })}</span>
    </span>
  );
}

export function JoinButton({ id, className }: { id: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="primary"
      className={className}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { link } = await api<{ link: string }>(`/api/visits/${id}/join-link`, {
            method: "POST",
          });
          window.open(link, "_blank", "noopener");
        } catch (e) {
          toast(e instanceof ApiError ? e.message : "The video visit isn't open yet.", {
            tone: "error",
          });
        }
        setBusy(false);
      }}
    >
      <Video className="size-4" aria-hidden="true" /> Join video visit
    </Button>
  );
}

export function statusTone(s: string): TagTone {
  const v = s.toLowerCase();
  // "Unverified" and the like contain a good word but aren't good.
  if (/^un/.test(v)) return "watch";
  if (/(complete|confirmed|active|accepted|signed|verified|approved|given)/.test(v))
    return "healthy";
  if (/(cancel|overdue|declined|rejected|refused|withdrawn|missed)/.test(v)) return "over";
  if (/(pending|review|needs|waiting|due|requested|draft)/.test(v)) return "watch";
  return "neutral";
}

/** A visit's status in the words patients use. */
export const visitStatus = (a: PortalAppointment): [string, TagTone] =>
  a.status === "Upcoming"
    ? a.changeRequest?.status === "Asked"
      ? ["Change asked for", "watch"]
      : a.changeRequest?.status === "Times offered"
        ? ["Pick a new time", "watch"]
        : ["Booked", "healthy"]
    : a.status === "Completed"
      ? ["Done", "neutral"]
      : a.status === "Missed"
        ? ["Did not attend", "over"]
        : ["Cancelled", "neutral"];

/** A small tinted square that says what kind of thing a row is. */
export function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="grid size-10 flex-none place-items-center rounded-control bg-accent-tint text-accent">
      <Icon className="size-5" aria-hidden="true" />
    </span>
  );
}

/** A text link in a panel's heading, to the page with the rest. */
export function LinkButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer py-1 text-small font-semibold text-accent hover:underline"
    >
      {children}
    </button>
  );
}

/** A quiet list panel, as on the admin screens: a heading row, then rows split by hairlines. */
export function ListPanel({
  title,
  count,
  aside,
  children,
  className,
}: {
  title: string;
  count?: number;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("flex flex-col rounded-card border border-border bg-surface", className)}
    >
      <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-border px-5 py-3">
        <h2 className="text-section font-semibold text-ink-900">{title}</h2>
        {count !== undefined && count > 0 && (
          <span className="rounded-full bg-accent-tint px-2 text-small font-bold text-accent">
            {count}
          </span>
        )}
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** A side panel with a heading, for the right-hand column. */
export function RailPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-card border border-border bg-surface p-5 text-small">
      <h2 className="text-section font-semibold text-ink-900">{title}</h2>
      {children}
    </section>
  );
}
