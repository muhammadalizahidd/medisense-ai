"use client";

import {
  Activity,
  CalendarCheck,
  CalendarOff,
  ChevronRight,
  ClipboardList,
  FileText,
  Video,
} from "lucide-react";
import Link from "next/link";
import {
  cancelledIn,
  headlineNumbers,
  kindCounts,
  listHref,
  visitsIn,
  type Filters,
} from "@/lib/admin-flow/dashboard";
import {
  changeCounts,
  closeOffTotals,
  missedCounts,
  referralCounts,
} from "@/lib/admin-flow/derive";
import type { FlowState } from "@/lib/admin-flow/types";
import { FigureStrip } from "./dashboard/figure-strip";
import { useOpens } from "./dashboard/use-opens";

const quiet = (text: string) => <span className="text-ink-500">{text}</span>;
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What the day, week or month on show holds, counted the way the Dashboard counts it. */
export function CalendarFigures({ state, f }: { state: FlowState; f: Filters }) {
  const n = headlineNumbers(state, f);
  const kinds = new Map(kindCounts(visitsIn(state, f)).map((x) => [x.key, x.n]));
  const of = (k: Parameters<typeof kinds.get>[0]) => kinds.get(k) ?? 0;
  const cancelled = cancelledIn(state, f).length;
  return (
    <FigureStrip
      label="Figures for the dates on show"
      figures={[
        {
          icon: CalendarCheck,
          tile: "bg-cat-1/10 text-cat-1",
          label: "Visits",
          value: n.visits,
          sub: quiet(
            `${n.done.toLocaleString("en-AU")} done · ${(n.visits - n.done).toLocaleString("en-AU")} to go`,
          ),
          href: listHref(f, { show: "visits" }),
        },
        {
          icon: ClipboardList,
          tile: "bg-cat-2/10 text-cat-2",
          label: "Assessments",
          value: n.initial + n.review,
          sub: quiet(`${n.initial} initial · ${n.review} review`),
          href: listHref(f, { show: "visits", kind: "Assessments" }),
        },
        {
          icon: Activity,
          tile: "bg-cat-4/10 text-cat-4",
          label: "Sessions",
          value: n.sessions,
          sub: quiet(`${n.visits ? Math.round((n.sessions / n.visits) * 100) : 0}% of visits`),
          href: listHref(f, { show: "visits", kind: "Sessions" }),
        },
        {
          icon: FileText,
          tile: "bg-cat-3/10 text-cat-3",
          label: "Plan reviews",
          value: of("Plan reviews"),
          sub: quiet(
            `${count(of("Discharges"), "discharge")} · ${count(of("Case conferences"), "meeting")}`,
          ),
          href: listHref(f, { show: "visits", kind: "Plan reviews" }),
        },
        {
          icon: Video,
          tile: "bg-available-bg text-available",
          label: "Telehealth",
          value: n.telehealth,
          sub: quiet(`${n.telehealthShare}% of visits`),
          href: listHref({ ...f, setting: ["Telehealth"] }, { show: "visits" }),
        },
        {
          icon: CalendarOff,
          tile: "bg-sunken text-ink-700",
          label: "Cancelled",
          value: cancelled,
          sub: quiet("not in visits"),
          href: "/care/operations/missed",
        },
      ]}
    />
  );
}

/** Scheduling work waiting for someone, whatever dates are on show. */
export function ScheduleWaiting({ state }: { state: FlowState }) {
  const opens = useOpens();
  const links = [
    { n: closeOffTotals(state).late, label: "late close-offs", href: "/care/operations/close-off" },
    { n: changeCounts(state).new, label: "new change requests", href: "/care/operations/changes" },
    {
      n: missedCounts(state).needYou,
      label: "cancelled or missed to follow up",
      href: "/care/operations/missed",
    },
    {
      n: referralCounts(state).ready,
      label: "ready to match",
      href: "/care/intake/matching?stage=ready",
    },
  ].filter((x) => x.n > 0 && opens(x.href));
  if (!links.length) return null;
  return (
    <ul aria-label="Waiting for you" className="flex flex-wrap gap-2">
      {links.map((x) => (
        <li key={x.href}>
          <Link
            href={x.href}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-surface pr-2 pl-3 text-small text-ink-700 hover:bg-sunken hover:no-underline"
          >
            <b className="text-ink-900">{x.n}</b> {x.label}
            <ChevronRight className="size-3.5 text-ink-400" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
