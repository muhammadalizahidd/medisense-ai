"use client";

import {
  ArrowRight,
  CalendarClock,
  IdCard,
  CalendarX,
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
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import {
  adminsOf,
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
import { FlowScreen } from "./ui";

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

function Home({ state, me }: { state: FlowState; me: string }) {
  const [who, setWho] = useState<"mine" | "team">("team");
  const { user } = useSession();
  const access = user?.role === "admin" ? pageAccessFor(user) : null;
  // Only queues this person's role opens; the menu badge counts the same rows.
  const items = needsYouToday(state).filter((i) => canOpenPage(i.href, access));
  const mine = items.filter((i) => i.owner === me);
  const list = who === "mine" ? mine : items;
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
    edge: string;
    tone: string;
  }[] = [
    {
      href: "/care/intake",
      icon: Inbox,
      label: "Referrals",
      value: q.referrals.open,
      sub: `${q.referrals.review} to review · ${q.referrals.info} need info · ${q.referrals.ready} ready to match`,
      edge: "border-l-available-dot",
      tone: "text-available",
    },
    {
      href: "/care/operations/changes",
      icon: CalendarClock,
      label: "Change requests",
      value: q.changes.new + q.changes.bookings,
      sub: `${q.changes.new} to change · ${q.changes.bookings} new visits asked for · ${q.changes.waiting} waiting on family`,
      edge: "border-l-available-dot",
      tone: "text-available",
    },
    {
      href: "/care/operations/missed",
      icon: CalendarX,
      label: "Cancelled and did not attend",
      value: q.missed.needYou,
      sub: `need you · ${q.missed.onHold} on hold`,
      edge: "border-l-over-dot",
      tone: "text-over",
    },
    {
      href: "/care/operations/close-off",
      icon: Pencil,
      label: "Visits to close off",
      value: q.closeOff.late,
      sub: `late · ${q.closeOff.open} open across ${q.closeOff.therapists} therapists`,
      edge: "border-l-watch-dot",
      tone: "text-watch",
    },
    {
      href: "/care/oversight",
      icon: Stethoscope,
      label: "Clinical oversight",
      value: q.oversight.incidents,
      sub: `open incidents · ${q.oversight.reports} reports overdue`,
      edge: "border-l-over-dot",
      tone: "text-over",
    },
    {
      href: offer ? `/care/intake?who=${offer.id}` : "/care/intake",
      icon: UserPlus,
      label: "Offers waiting",
      value: q.offers,
      sub: offer?.offer
        ? `${offer.first} ${offer.last} → ${firstName(therapistOf(state, offer.offer.therapistId)?.name ?? "")} · answer by ${dayShort(offer.offer.answerByD).slice(0, 3)} ${clock(offer.offer.answerByMin)}`
        : "No offer out",
      edge: "border-l-visit-assessment",
      tone: "text-visit-assessment",
    },
    {
      href: "/care/operations/app-requests",
      icon: Smartphone,
      label: "Patient app requests",
      value: q.appRequests,
      sub: "contact, address and health updates",
      edge: "border-l-healthy-dot",
      tone: "text-healthy",
    },
    {
      href: "/care/operations/failed-texts",
      icon: MessageSquareX,
      label: "Failed texts",
      value: q.texts,
      sub: `${q.textsToFix} phone numbers to fix`,
      edge: "border-l-over-dot",
      tone: "text-over",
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
          q.hr.checks ? `${q.hr.checks} registration and checks` : "",
        ]
          .filter(Boolean)
          .join(" · ") || "Nothing waiting",
      edge: "border-l-available-dot",
      tone: "text-available",
    },
  ];

  const ownerCount = (name: string) => items.filter((i) => i.owner === name).length;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-h1-compact font-bold text-ink-900">Work &amp; approvals</h1>
        <p className="mt-1 text-body text-ink-700">
          {greeting()}, {firstName(me)} · {dayLong(0).replace(/ \d{4}$/, "")} · {clock(nowMin())} ·
          everything that needs the admin team, in one place
        </p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <section className="rounded-card border border-border bg-surface">
            <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
              <Flag className="size-5 text-over" aria-hidden="true" />
              <h2 className="text-section font-semibold text-ink-900">Needs you today</h2>
              <span className="rounded-full bg-over-bg px-2 text-small font-bold text-over">
                {items.length}
              </span>
              <span className="text-small text-ink-500">most urgent first</span>
              <div
                role="group"
                aria-label="Whose items"
                className="ml-auto flex rounded-control bg-sunken p-1"
              >
                {(
                  [
                    ["mine", `Mine ${mine.length}`],
                    ["team", `Team ${items.length}`],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={who === k}
                    onClick={() => setWho(k)}
                    className={cn(
                      "h-8 cursor-pointer rounded-[8px] px-3 text-small font-semibold",
                      who === k ? "bg-surface text-ink-900 shadow-lift" : "text-ink-500",
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            {list.length === 0 ? (
              <p className="px-5 py-10 text-center text-body text-ink-500">
                Nothing needs you today.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {list.map((i) => (
                  <NeedRow key={i.id} item={i} me={me} />
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-3 label-caps text-ink-700">All queues</h2>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {queues
                .filter((c) => canOpenPage(c.href, access))
                .map((c) => (
                  <Link
                    key={c.label}
                    href={c.href}
                    className={cn(
                      "block rounded-card border border-l-4 border-border bg-surface p-4 hover:no-underline hover:shadow-lift",
                      c.edge,
                    )}
                  >
                    <span className="flex items-center gap-2 text-body font-semibold text-ink-900">
                      <c.icon className={cn("size-4", c.tone)} aria-hidden="true" />
                      <span className="flex-1">{c.label}</span>
                      <ArrowRight className="size-4 text-ink-500" aria-hidden="true" />
                    </span>
                    <span className="mt-1 block text-h2 font-bold text-ink-900">{c.value}</span>
                    <span className="block text-small text-ink-500">{c.sub}</span>
                  </Link>
                ))}
            </div>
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
          <section className="rounded-card border border-border bg-surface p-5 text-small">
            <h2 className="text-section font-semibold text-ink-900">Team</h2>
            <dl className="mt-2 divide-y divide-border">
              {adminsOf(state).map((a) => (
                <div key={a} className="flex justify-between py-2.5">
                  <dt className="text-ink-500">{a}</dt>
                  <dd className="font-semibold text-ink-900">{ownerCount(a)} items</dd>
                </div>
              ))}
              <div className="flex justify-between py-2.5">
                <dt className="text-ink-500">No owner</dt>
                <dd className="font-semibold text-over">{q.referrals.noOwner} referrals</dd>
              </div>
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
              Items move here from every queue when they are due today, overdue or have no owner.
              Finish them in their own screen; they leave this list by themselves.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function NeedRow({ item: i, me }: { item: NeedsItem; me: string }) {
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
    if (i.action === "Assign to me") {
      setBusy(true);
      await act({ type: "referral.assign", id: i.id, owner: me });
      setBusy(false);
    } else if (i.action === "Escalate") {
      setBusy(true);
      await act({ type: "incident.escalate", id: i.id });
      setBusy(false);
    } else router.push(i.href);
  };
  const primary =
    i.action === "Escalate" || (i.action === "Assign to me" && i.badge.tone === "over");
  return (
    <li className="grid items-center gap-x-4 gap-y-2 px-5 py-3.5 md:grid-cols-[44px_1.1fr_1.6fr_auto_auto]">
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
