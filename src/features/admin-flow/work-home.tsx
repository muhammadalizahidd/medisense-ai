"use client";

import {
  ArrowRight,
  CalendarClock,
  IdCard,
  CalendarX,
  ChevronRight,
  Clock,
  Flag,
  Inbox,
  ListChecks,
  MapPin,
  MessageSquareX,
  Pencil,
  ShieldAlert,
  Smartphone,
  Stethoscope,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import {
  dayStats,
  firstName,
  needsYouToday,
  offersWaiting,
  queueCounts,
  referralWait,
  therapistOf,
  type NeedsItem,
  working,
} from "@/lib/admin-flow/derive";
import { clock, dayLong, dayShort, nowMin } from "@/lib/admin-flow/time";
import { type FlowState } from "@/lib/admin-flow/types";
import { useSession } from "@/lib/live/client";
import { canOpenPage, pageAccessFor } from "@/lib/permissions/pages";
import { act } from "./use-flow";
import { FlowScreen, StageCard, type CardTone } from "./ui";

const kindLook: Record<string, { icon: LucideIcon; text: string; tile: string }> = {
  Incident: { icon: ShieldAlert, text: "text-over", tile: "bg-over-bg text-over" },
  Referral: { icon: Inbox, text: "text-available", tile: "bg-available-bg text-available" },
  "Change request": {
    icon: CalendarClock,
    text: "text-available",
    tile: "bg-available-bg text-available",
  },
  Cancelled: { icon: CalendarX, text: "text-over", tile: "bg-over-bg text-over" },
  "Visit clash": { icon: CalendarX, text: "text-over", tile: "bg-over-bg text-over" },
  "Did not attend": { icon: CalendarX, text: "text-over", tile: "bg-over-bg text-over" },
  "Offer waiting": {
    icon: UserPlus,
    text: "text-visit-assessment",
    tile: "bg-visit-assessment/12 text-visit-assessment",
  },
};
const badgeLook = {
  over: "bg-over-bg text-over",
  watch: "bg-watch-bg text-watch",
  available: "bg-available-bg text-available",
};

export function WorkHome() {
  return <FlowScreen>{(state, actor) => <Home state={state} me={actor.name} />}</FlowScreen>;
}

function greeting() {
  return nowMin() < 12 * 60
    ? "Good morning"
    : nowMin() < 17 * 60
      ? "Good afternoon"
      : "Good evening";
}

const CARDS = 6;

function Home({ state, me }: { state: FlowState; me: string }) {
  const { user } = useSession();
  const access = user?.role === "admin" ? pageAccessFor(user) : null;
  // Only queues this person's role opens; the menu badge counts the same rows.
  const items = needsYouToday(state).filter((i) => canOpenPage(i.href, access));
  const [kind, setKind] = useState("all");
  const kinds = [...new Set(items.map((i) => i.kind))];
  // The last one of a kind can be finished while it is the chosen filter.
  const shown = kinds.some((k) => k === kind) ? kind : "all";
  const list = items.filter((i) => shown === "all" || i.kind === shown);
  const q = queueCounts(state);
  const stats = dayStats(state, 0);
  const openRefs = state.referrals.filter(
    (r) => r.stage === "needs-review" || r.stage === "needs-info",
  );
  const oldest = [...openRefs].sort((a, b) => referralWait(b) - referralWait(a))[0];
  const offer = offersWaiting(state)[0];
  const tasks = state.tasks.filter((t) => !t.done).slice(0, 4);

  const queues: {
    href: string;
    icon: LucideIcon;
    label: string;
    value: number;
    sub: string;
    tone: CardTone;
  }[] = [
    {
      href: "#needs-you",
      icon: Flag,
      label: "Needs you today",
      value: items.length,
      sub: "due, late or waiting",
      tone: "over",
    },
    {
      href: "/care/intake",
      icon: Inbox,
      label: "Referrals",
      value: q.referrals.open,
      sub: `${q.referrals.review} to review · ${q.referrals.info} need info`,
      tone: "available",
    },
    {
      href: "/care/operations/changes",
      icon: CalendarClock,
      label: "Change requests",
      value: q.changes.new + q.changes.bookings,
      sub: `${q.changes.bookings} new visits · ${q.changes.waiting} with family`,
      tone: "available",
    },
    {
      href: "/care/operations/missed",
      icon: CalendarX,
      label: "Missed visits",
      value: q.missed.needYou,
      sub: `need you · ${q.missed.onHold} on hold`,
      tone: "over",
    },
    {
      href: "/care/operations/close-off",
      icon: Pencil,
      label: "Visits to close off",
      value: q.closeOff.late,
      sub: `late · ${q.closeOff.open} open in all`,
      tone: "watch",
    },
    {
      href: "/care/hr",
      icon: IdCard,
      label: "People and HR",
      value: q.hr.total,
      sub:
        [
          q.hr.leave ? `${q.hr.leave} leave` : "",
          q.hr.hours ? `${q.hr.hours} change${q.hr.hours === 1 ? "" : "s"} of hours` : "",
          q.hr.checks ? `${q.hr.checks} check${q.hr.checks === 1 ? "" : "s"}` : "",
        ]
          .filter(Boolean)
          .join(" · ") || "Nothing waiting",
      tone: "watch",
    },
    {
      href: "/care/oversight",
      icon: Stethoscope,
      label: "Clinical oversight",
      value: q.oversight.incidents,
      sub: "incidents open",
      tone: "over",
    },
    {
      href: offer ? `/care/intake/matching?who=${offer.id}` : "/care/intake/matching",
      icon: UserPlus,
      label: "Offers waiting",
      value: q.offers,
      sub: offer?.offer
        ? `${offer.first} ${offer.last} with ${firstName(therapistOf(state, offer.offer.therapistId)?.name ?? "")}`
        : "No offer out",
      tone: "available",
    },
    {
      href: "/care/operations/app-requests",
      icon: Smartphone,
      label: "Patient app requests",
      value: q.appRequests,
      sub: "contact and health updates",
      tone: "available",
    },
    {
      href: "/care/operations/failed-texts",
      icon: MessageSquareX,
      label: "Failed texts",
      value: q.texts,
      sub: `${q.textsToFix} phone numbers to fix`,
      tone: "over",
    },
  ];

  const opens = queues.filter((c) => c.href.startsWith("#") || canOpenPage(c.href, access));
  // The rest stay as links, and only when something is waiting, so the figures keep to one row.
  const rest = opens.slice(CARDS).filter((c) => c.value > 0);

  return (
    <div className="space-y-4">
      <header>
        <PageTitle>Work &amp; approvals</PageTitle>
        <p className="mt-1 text-body text-ink-700">
          {greeting()}, {firstName(me)} · {dayLong(0).replace(/ \d{4}$/, "")} · {clock(nowMin())} ·
          everything that needs the admin team, in one place
        </p>
      </header>

      <div className="kpi-row">
        {opens.slice(0, CARDS).map((c) => (
          <StageCard key={c.label} {...c} />
        ))}
      </div>
      {rest.length > 0 && (
        <ul aria-label="Also waiting" className="flex flex-wrap gap-2">
          {rest.map((c) => (
            <li key={c.label}>
              <Link
                href={c.href}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-surface pr-2 pl-3 text-small text-ink-700 hover:bg-sunken hover:no-underline"
              >
                <c.icon className="size-4 text-ink-500" aria-hidden="true" />
                <b className="text-ink-900">{c.value}</b> {c.label.toLowerCase()}
                <ChevronRight className="size-3.5 text-ink-400" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <section
            id="needs-you"
            className="scroll-mt-[calc(var(--topbar-h)+16px)] rounded-card border border-border bg-surface"
          >
            <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
              <Flag className="size-5 text-over" aria-hidden="true" />
              <h2 className="text-section font-semibold text-ink-900">Needs you today</h2>
              <span className="text-small text-ink-500">most urgent first</span>
              {kinds.length > 1 && (
                <div role="group" aria-label="Kind" className="ml-auto flex flex-wrap gap-1.5">
                  {["all", ...kinds].map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={shown === k}
                      onClick={() => setKind(k)}
                      className={cn(
                        "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border px-3 text-caption font-semibold",
                        shown === k
                          ? "border-select bg-select text-on-select"
                          : "border-border text-ink-900 hover:bg-sunken",
                      )}
                    >
                      {k === "all" ? "All" : k}
                      <span className={shown === k ? "opacity-80" : "text-ink-500"}>
                        {k === "all" ? items.length : items.filter((i) => i.kind === k).length}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {list.length === 0 ? (
              <p className="px-5 py-10 text-center text-body text-ink-500">
                Nothing needs you today.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {list.map((i) => (
                  <NeedRow key={i.id} item={i} />
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-card border border-border bg-surface p-5 text-small">
            <h2 className="text-section font-semibold text-ink-900">Today</h2>
            <dl className="mt-2 divide-y divide-border">
              {[
                ["Visits", `${stats.total} · ${stats.done} done`],
                ["Therapists working", `${working(state).length} of ${state.therapists.length}`],
                ["Done by the team today", `${state.doneToday} items`],
                [
                  "Oldest open item",
                  oldest ? `${oldest.first} ${oldest.last} · ${referralWait(oldest)} days` : "None",
                ],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 py-2.5">
                  <dt className="text-ink-500">{k}</dt>
                  <dd className="text-right font-semibold text-ink-900">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
          {tasks.length > 0 && (
            <section className="rounded-card border border-border bg-surface p-5 text-small">
              <h2 className="flex items-center gap-2 text-section font-semibold text-ink-900">
                <ListChecks className="size-4 text-accent" aria-hidden="true" />
                Tasks
              </h2>
              <ul className="mt-2 divide-y divide-border">
                {tasks.map((t) => (
                  <li key={t.id} className="py-2">
                    <b className="block text-ink-900">{t.title}</b>
                    <span className="text-ink-500">
                      {t.owner ?? "No owner"} · due {dayShort(t.dueD)} · from {t.source}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href="/care/coordination"
                className="mt-2 inline-flex items-center gap-1 font-semibold"
              >
                All tasks and follow-ups
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </section>
          )}
          <section className="rounded-card border border-border bg-surface p-5 text-small">
            <h2 className="text-section font-semibold text-ink-900">How this list works</h2>
            <p className="mt-2 text-ink-700">
              Items move here from every queue when they are due today, late or ready to approve.
              Any admin can handle any of them. Finish one in its own screen and it leaves this list
              by itself.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function NeedRow({ item: i }: { item: NeedsItem }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const look = kindLook[i.kind] ?? {
    icon: MapPin,
    text: "text-ink-700",
    tile: "bg-sunken text-ink-700",
  };
  const Icon =
    i.kind === "Change request" && /location|school/i.test(i.title)
      ? MapPin
      : i.kind === "Change request" && /→ (Mon|Tue|Wed|Thu|Fri)/.test(i.title)
        ? Clock
        : look.icon;
  const run = async () => {
    if (i.action === "Escalate") {
      setBusy(true);
      await act({ type: "incident.escalate", id: i.id });
      setBusy(false);
    } else router.push(i.href);
  };
  const primary = i.action === "Escalate";
  return (
    <li className="grid items-center gap-x-4 gap-y-2 px-5 py-3.5 md:grid-cols-[44px_1.1fr_1.6fr_132px_112px]">
      <span
        className={cn("inline-flex size-10 items-center justify-center rounded-control", look.tile)}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span>
        <span className={cn("block label-caps", look.text)}>{i.kind}</span>
        <Link href={i.href} className="text-body font-semibold text-ink-900">
          {i.patient}
        </Link>
      </span>
      <span className="text-small">
        <b className="block text-body text-ink-900">{i.title}</b>
        <span className="text-ink-500">{i.sub}</span>
      </span>
      <span
        className={cn(
          "justify-self-start rounded-tag px-2.5 py-1 text-caption font-semibold",
          badgeLook[i.badge.tone],
        )}
      >
        {i.badge.label}
      </span>
      {i.action.startsWith("Call") ? (
        <ButtonLink href={i.href} className="justify-self-end">
          {i.action}
        </ButtonLink>
      ) : (
        <Button
          variant={primary ? "primary" : "secondary"}
          loading={busy}
          onClick={() => void run()}
          className="justify-self-end"
        >
          {i.action}
        </Button>
      )}
    </li>
  );
}
