"use client";

import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronRight,
  ClipboardList,
  FileText,
  HeartHandshake,
  Hourglass,
  House,
  Inbox,
  MessageCircle,
  Repeat,
  Search,
  Target,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/live/client";
import type { FamilyPatientDto } from "@/lib/live/family";
import type { PortalAppointment, PortalDto, PortalPlan } from "@/lib/live/portal";
import { brisbaneDay, relativeTime, shortDate, slotLabel, timeOfDay } from "@/lib/live/time";
import type { ClientHomeDto } from "@/lib/live/types";
import { FlowHeader, StageCard } from "@/features/admin-flow/ui";
import { ActivityForm, CheckInForm, friendlyFrequency, GoalProgress } from "./portal-care-web";
import { DocumentLink } from "./portal-documents-web";
import { switchTo } from "./portal-family-web";
import { CalendarButton, CoverQuestion, OfferedTimes, type Run } from "./portal-forms";
import {
  DateBlock,
  IconTile,
  JoinButton,
  LinkButton,
  ListPanel,
  visitStatus,
  VisitKind,
  type Go,
  type View,
} from "./portal-kit";
import { VisitRequestSheet, VisitSheets, type Doing } from "./portal-visits-web";

function greeting(now: number | null) {
  if (now === null) return "Hello";
  const hour = Number(
    new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Brisbane",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** "today", "tomorrow" or "in 6 days", counted in Brisbane days. */
function howSoon(iso: string, now: number | null) {
  if (now === null) return "coming up";
  const days = Math.round(
    (brisbaneDay(new Date(iso)).getTime() - brisbaneDay(new Date(now)).getTime()) / 86_400_000,
  );
  return days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
}

export function HomeView({
  home,
  d,
  me,
  who,
  unread,
  family,
  canAddFamily,
  allowed,
  go,
  run,
}: {
  home: ClientHomeDto;
  d: PortalDto;
  /** The person signed in. */
  me: string;
  who: string | null;
  unread: number;
  family: FamilyPatientDto[];
  canAddFamily: boolean;
  allowed: (v: View) => boolean;
  go: Go;
  run: Run;
}) {
  const now = useNow();
  // The service to start the request form with; an empty one leaves the choice open.
  const [asking, setAsking] = useState<string | null>(null);
  const [doing, setDoing] = useState<Doing | null>(null);
  const upcoming = d.appointments.filter((a) => a.status === "Upcoming");
  const next = upcoming[0];
  const fresh = d.documents.filter((x) => x.unread);
  const waiting = d.bookingRequests.filter((b) => b.status === "Requested").length;
  const goals = d.plans.flatMap((p) => p.goals.map((g) => ({ ...g, service: p.service })));
  const others = family.filter((x) => !x.active);
  const visits = allowed("visits");

  return (
    <div className="space-y-5">
      <FlowHeader
        title={`${greeting(now)}, ${me.split(" ")[0]}`}
        sub={
          next
            ? `${who ? `${who.split(" ")[0]}'s` : "Your"} next visit is ${slotLabel(next.start)} with ${next.clinician}.`
            : `Everything about ${who ? `${who.split(" ")[0]}'s` : "your"} care, in one place.`
        }
        actions={
          <>
            <Button onClick={() => go("requests")}>
              <HeartHandshake className="size-4" aria-hidden="true" />
              Request therapy
            </Button>
            {/* With nothing booked, the panel below asks for one service at a time. */}
            {visits && next && (
              <Button variant="primary" onClick={() => setAsking("")}>
                <CalendarPlus className="size-4" aria-hidden="true" />
                Request a visit
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-4">
        {visits && (
          <>
            <StageCard
              icon={CalendarDays}
              label="Visits coming up"
              value={upcoming.length}
              sub={next ? `Next ${shortDate(next.start)}` : "Nothing booked"}
              tone="available"
              onClick={() => go("visits")}
            />
            <StageCard
              icon={Inbox}
              label="Visits asked for"
              value={waiting}
              sub={waiting ? "Waiting for our answer" : "Nothing waiting"}
              tone="watch"
              onClick={() => go("visits")}
            />
          </>
        )}
        {allowed("messages") && (
          <StageCard
            icon={MessageCircle}
            label="New messages"
            value={unread}
            sub={unread ? "Waiting to be read" : "All read"}
            tone="healthy"
            onClick={() => go("messages")}
          />
        )}
        {allowed("documents") && (
          <StageCard
            icon={FileText}
            label="New documents"
            value={fresh.length}
            sub={`${d.documents.length} shared with you`}
            tone="neutral"
            onClick={() => go("documents")}
          />
        )}
      </div>

      {/* The last panel in the shorter column grows, so both columns end on the same line. */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-5 xl:*:last:grow">
          <NeedsYou d={d} run={run} go={go} />
          {visits &&
            (next ? (
              <NextVisit
                a={next}
                soon={howSoon(next.start, now)}
                more={upcoming.length - 1}
                who={who}
                go={go}
                onDo={setDoing}
              />
            ) : (
              <NothingBooked home={home} d={d} who={who} go={go} onAsk={setAsking} />
            ))}
          {allowed("care") && <AtHome d={d} who={who} run={run} go={go} />}
          {allowed("care") && goals.length > 0 && (
            <ListPanel
              title={who ? `${who.split(" ")[0]}'s goals` : "Your goals"}
              count={goals.length}
              aside={<LinkButton onClick={() => go("care")}>Care plan</LinkButton>}
            >
              <ul className="grid grow gap-px overflow-hidden rounded-b-card bg-border md:grid-cols-2">
                {goals.slice(0, 4).map((g, i, shown) => (
                  <li
                    key={g.id}
                    className={cn(
                      "bg-surface p-5",
                      // An odd last goal takes the whole row instead of leaving a hole.
                      shown.length % 2 === 1 && i === shown.length - 1 && "md:col-span-2",
                    )}
                  >
                    <GoalProgress g={g} sub={g.service} />
                  </li>
                ))}
              </ul>
            </ListPanel>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-5 xl:*:last:grow">
          {visits && next && next.prep.length > 0 && (
            <ListPanel title="Before the visit" className="max-xl:hidden">
              <ul className="space-y-2 px-5 py-4 text-body text-ink-700">
                {next.prep.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 flex-none text-healthy" aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
            </ListPanel>
          )}
          <CareTeam home={home} who={who} go={go} />
          {allowed("documents") && fresh.length > 0 && (
            <ListPanel
              title="New documents"
              count={fresh.length}
              aside={<LinkButton onClick={() => go("documents")}>All documents</LinkButton>}
            >
              <ul className="divide-y divide-border">
                {fresh.slice(0, 3).map((doc) => (
                  <li key={doc.id} className="flex items-center gap-3.5 px-5 py-3.5">
                    <IconTile icon={FileText} />
                    <span className="min-w-0 flex-1">
                      <b className="block text-body text-ink-900">{doc.title}</b>
                      <span className="block text-small text-ink-500">
                        {[doc.kind, doc.date && shortDate(doc.date)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <DocumentLink doc={doc} run={run} />
                  </li>
                ))}
              </ul>
            </ListPanel>
          )}
          {(others.length > 0 || canAddFamily) && (
            <FamilyPanel others={others} canAdd={canAddFamily} go={go} />
          )}
        </aside>
      </div>

      <VisitSheets doing={doing} who={who} run={run} onChange={setDoing} />
      {asking !== null && (
        <VisitRequestSheet
          d={d}
          who={who}
          run={run}
          startWith={asking || undefined}
          onClose={() => setAsking(null)}
          onRequests={() => go("requests")}
        />
      )}
    </div>
  );
}

/** Anything waiting on the patient. Offers and questions are answered right here. */
function NeedsYou({ d, run, go }: { d: PortalDto; run: Run; go: Go }) {
  const todo = d.actions.filter((a) => a.kind === "Plan" || a.kind === "Update");
  const answers = d.offers.length + d.questions.length;
  if (todo.length + answers === 0) return null;
  const icon: Record<string, LucideIcon> = { Plan: Target, Update: HeartHandshake };
  return (
    <ListPanel title="Needs you" count={todo.length + answers}>
      {answers > 0 && (
        <div className="space-y-3 p-4">
          {d.offers.map((o) => (
            <OfferedTimes key={o.id} offer={o} run={run} />
          ))}
          {d.questions.map((q) => (
            <CoverQuestion key={q.visitId} q={q} run={run} />
          ))}
        </div>
      )}
      {todo.length > 0 && (
        <ul className="divide-y divide-border">
          {todo.map((a, i) => (
            <li key={`${a.kind}-${i}`}>
              <button
                type="button"
                onClick={() => go(a.tab === "care" ? "care" : "account")}
                className="flex w-full cursor-pointer items-center gap-3.5 px-5 py-3.5 text-left hover:bg-sunken/60"
              >
                <IconTile icon={icon[a.kind] ?? ClipboardList} />
                <span className="min-w-0 flex-1">
                  <b className="block text-body text-ink-900">{a.title}</b>
                  <span className="block text-small text-ink-500">{a.detail}</span>
                </span>
                <ChevronRight className="size-4 flex-none text-ink-500" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </ListPanel>
  );
}

function NextVisit({
  a,
  soon,
  more,
  who,
  go,
  onDo,
}: {
  a: PortalAppointment;
  soon: string;
  more: number;
  who: string | null;
  go: Go;
  onDo: (d: Doing) => void;
}) {
  const [label, tone] = visitStatus(a);
  const open = !!a.changeRequest && a.changeRequest.status !== "Declined";
  return (
    <section
      aria-label="Next visit"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 p-5">
        <DateBlock iso={a.start} large />
        <div className="min-w-56 flex-1">
          <p className="text-body font-semibold text-accent">
            {who ? `${who.split(" ")[0]}'s` : "Your"} next visit is {soon}
          </p>
          <h2 className="text-app-title font-semibold text-ink-900">
            {timeOfDay(a.start)} to {timeOfDay(a.end)}, {a.service}
          </h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-body text-ink-700">
            <span className="inline-flex items-center gap-2">
              <Avatar name={a.clinician} size={24} />
              {a.clinician}
            </span>
            <VisitKind mode={a.mode} />
          </p>
        </div>
        <span className="self-start">
          <Tag tone={tone}>{label}</Tag>
        </span>
      </div>
      {a.prep.length > 0 && (
        // Beside the visit on wide screens, in the right-hand column.
        <div className="border-t border-border bg-page px-5 py-3.5 xl:hidden">
          <h3 className="text-body font-semibold text-ink-900">Before the visit</h3>
          <ul className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1.5 text-body text-ink-700">
            {a.prep.map((p) => (
              <li key={p} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 flex-none text-healthy" aria-hidden="true" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3.5">
        {a.telehealthJoinOpen && <JoinButton id={a.id} />}
        <Button disabled={open} onClick={() => onDo({ what: "change", a })}>
          <Repeat className="size-4" aria-hidden="true" />
          Ask to change
        </Button>
        <Button variant="danger" onClick={() => onDo({ what: "cancel", a })}>
          Cancel visit
        </Button>
        <CalendarButton a={a} />
        {more > 0 && (
          <span className="ml-auto">
            <LinkButton onClick={() => go("visits")}>
              {more} more visit{more === 1 ? "" : "s"}
            </LinkButton>
          </span>
        )}
        {open && (
          <p className="w-full text-small text-ink-500">
            {a.changeRequest?.status === "Times offered"
              ? "Pick one of the new times above."
              : "We're answering your last request first."}
          </p>
        )}
      </div>
    </section>
  );
}

/** Nothing booked: who they can see, each with the way to ask, or where finding one is up to. */
function NothingBooked({
  home,
  d,
  who,
  go,
  onAsk,
}: {
  home: ClientHomeDto;
  d: PortalDto;
  who: string | null;
  go: Go;
  onAsk: (needId: string) => void;
}) {
  const finding = home.needs.filter((n) => n.status === "needs-therapist");
  const done = d.appointments.filter((a) => a.status === "Completed");
  const head = (Icon: LucideIcon, title: string, line: string) => (
    <div className="flex items-center gap-4 p-5">
      <span className="grid size-14 flex-none place-items-center rounded-card bg-accent-tint text-accent">
        <Icon className="size-6.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-app-title font-semibold text-ink-900">{title}</h2>
        <p className="text-body text-ink-700">{line}</p>
      </div>
    </div>
  );
  if (d.bookable.length === 0)
    return (
      <section className="rounded-card border border-border bg-surface">
        {finding.length > 0 ? (
          <>
            {head(
              Search,
              "We're finding a therapist",
              `${finding.map((n) => n.support).join(" and ")}. We'll tell you as soon as one says yes.`,
            )}
            <ol className="flex flex-col gap-2 border-t border-border px-5 py-4 text-body sm:flex-row sm:justify-between">
              {["Request accepted", "Finding a therapist", "First visit booked"].map((s, i) => (
                <li
                  key={s}
                  aria-current={i === 1 ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-2",
                    i === 1 ? "font-semibold text-ink-900" : "text-ink-500",
                  )}
                >
                  {i === 0 ? (
                    <Check className="size-4 text-healthy" aria-hidden="true" />
                  ) : i === 1 ? (
                    <Hourglass className="size-4 text-accent" aria-hidden="true" />
                  ) : (
                    <CalendarDays className="size-4" aria-hidden="true" />
                  )}
                  {s}
                </li>
              ))}
            </ol>
          </>
        ) : (
          <div className="flex flex-wrap items-center">
            <div className="min-w-64 flex-1">
              {head(
                HeartHandshake,
                "No therapy at the moment",
                `Tell us what ${who ? who.split(" ")[0] : "you"} would like help with.`,
              )}
            </div>
            <Button variant="primary" className="mx-5 mb-5 sm:my-5" onClick={() => go("requests")}>
              Request therapy
            </Button>
          </div>
        )}
      </section>
    );
  return (
    <section className="rounded-card border border-border bg-surface">
      {head(
        CalendarPlus,
        "No visit booked yet",
        "Choose who you'd like to see. We answer within 1 business day.",
      )}
      <ul className="divide-y divide-border border-t border-border">
        {d.bookable.map((b) => {
          const asked = d.bookingRequests.find(
            (r) => r.status === "Requested" && r.clinician === b.clinician,
          );
          const last = done.filter((a) => a.clinician === b.clinician).at(-1);
          return (
            <li
              key={b.needId}
              className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-5 py-3.5"
            >
              <Avatar name={b.clinician} size={44} />
              <span className="min-w-48 flex-1">
                <b className="block text-body text-ink-900">
                  {b.service} with {b.clinician}
                </b>
                <span className="block text-small text-ink-500">
                  {asked
                    ? `Asked ${relativeTime(asked.at)}. We'll answer soon.`
                    : last
                      ? `Last visit ${shortDate(last.start)}`
                      : "First visit not booked yet"}
                </span>
              </span>
              {asked ? (
                <Tag tone="watch">Asked for</Tag>
              ) : (
                <Button
                  variant="primary"
                  className="max-sm:w-full"
                  aria-label={`Request a visit: ${b.service} with ${b.clinician}`}
                  onClick={() => onAsk(b.needId)}
                >
                  <CalendarPlus className="size-4" aria-hidden="true" />
                  Request a visit
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type Task =
  | { kind: "check-in"; q: PortalDto["questionnaires"][number] }
  | { kind: "log"; planId: string; x: PortalPlan["activities"][number] };

/** The check-in and home practice, done from here. */
function AtHome({ d, who, run, go }: { d: PortalDto; who: string | null; run: Run; go: Go }) {
  const [task, setTask] = useState<Task | null>(null);
  const checkIns = d.questionnaires.filter((q) => q.status !== "Submitted").slice(0, 1);
  const practice = d.plans.flatMap((p) => p.activities.map((x) => ({ planId: p.id, x })));
  if (checkIns.length + practice.length === 0) return null;
  return (
    <ListPanel
      title="This week at home"
      aside={<LinkButton onClick={() => go("care")}>Care plan</LinkButton>}
    >
      <ul className="divide-y divide-border">
        {checkIns.map((q) => (
          <li key={q.id} className="flex items-center gap-3.5 px-5 py-3.5">
            <IconTile icon={ClipboardList} />
            <span className="min-w-0 flex-1">
              <b className="block text-body text-ink-900">{q.title}</b>
              <span className="block text-small text-ink-500">
                {q.status === "Draft"
                  ? "You saved some answers. Finish them when you can."
                  : "Two minutes. Your therapist reads it before the next visit."}
              </span>
            </span>
            <Button
              size="sm"
              variant="primary"
              aria-label={`Answer: ${q.title}`}
              onClick={() => setTask({ kind: "check-in", q })}
            >
              Answer
            </Button>
          </li>
        ))}
        {practice.slice(0, 5).map(({ planId, x }) => (
          <li key={planId + x.id} className="flex items-center gap-3.5 px-5 py-3.5">
            <IconTile icon={House} />
            <span className="min-w-0 flex-1">
              <b className="block text-body text-ink-900">{x.name}</b>
              <span className="block text-small text-ink-500">
                {friendlyFrequency(x.frequency)} ·{" "}
                {x.logs[0] ? `last logged ${relativeTime(x.logs[0].at)}` : "not logged yet"}
              </span>
            </span>
            <Button
              size="sm"
              aria-label={`Log it: ${x.name}`}
              onClick={() => setTask({ kind: "log", planId, x })}
            >
              Log it
            </Button>
          </li>
        ))}
      </ul>
      {task?.kind === "check-in" && (
        <Sheet title={task.q.title} onClose={() => setTask(null)} size="md">
          <CheckInForm q={task.q} who={who} run={run} onDone={() => setTask(null)} />
        </Sheet>
      )}
      {task?.kind === "log" && (
        <Sheet title={`Log: ${task.x.name}`} onClose={() => setTask(null)} size="sm">
          <ActivityForm planId={task.planId} a={task.x} run={run} onDone={() => setTask(null)} />
        </Sheet>
      )}
    </ListPanel>
  );
}

function CareTeam({ home, who, go }: { home: ClientHomeDto; who: string | null; go: Go }) {
  const finding = home.needs.filter((n) => n.status === "needs-therapist");
  return (
    <ListPanel title={who ? `${who.split(" ")[0]}'s care team` : "Your care team"}>
      {home.team.length > 0 && (
        <ul className="divide-y divide-border">
          {home.team.map((t) => (
            <li
              key={t.therapistName + t.discipline}
              className="flex items-center gap-3.5 px-5 py-3.5"
            >
              <Avatar name={t.therapistName} size={40} />
              <span className="min-w-0 flex-1">
                <b className="block text-body text-ink-900">{t.therapistName}</b>
                <span className="block text-small text-ink-500">{t.discipline}</span>
              </span>
              {t.conversationId && (
                <Button
                  size="sm"
                  aria-label={`Message ${t.therapistName}`}
                  onClick={() => go("messages", t.conversationId ?? undefined)}
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  Message
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {finding.map((n) => (
        <p
          key={n.id}
          className="flex items-center gap-2.5 border-t border-border px-5 py-3.5 text-small text-ink-700 first:border-t-0"
        >
          <Search className="size-4 flex-none text-ink-500" aria-hidden="true" />
          {n.support}: we&apos;re finding a therapist.
        </p>
      ))}
      {home.team.length + finding.length === 0 && (
        <p className="px-5 py-4 text-small text-ink-700">
          The therapist appears here once one is matched.
        </p>
      )}
    </ListPanel>
  );
}

function FamilyPanel({
  others,
  canAdd,
  go,
}: {
  others: FamilyPatientDto[];
  canAdd: boolean;
  go: Go;
}) {
  if (others.length === 0)
    return (
      <ListPanel title="My family">
        <div className="flex flex-col items-start gap-3 px-5 py-4">
          <p className="text-body text-ink-700">
            Look after someone else&apos;s care too? Add them and manage their visits from here.
          </p>
          <Button size="sm" onClick={() => go("family")}>
            <UserPlus className="size-4" aria-hidden="true" />
            Add a family member
          </Button>
        </div>
      </ListPanel>
    );
  return (
    <ListPanel
      title="My family"
      count={others.length}
      aside={canAdd && <LinkButton onClick={() => go("family")}>Manage</LinkButton>}
    >
      <ul className="divide-y divide-border">
        {others.slice(0, 4).map((x) => (
          <li key={x.clientId} className="flex items-center gap-3.5 px-5 py-3.5">
            <Avatar name={x.name} size={40} kind="patient" />
            <span className="min-w-0 flex-1">
              <b className="block text-body text-ink-900">{x.name}</b>
              <span className="block text-small text-ink-500">
                {x.relationship === "Self" ? "You" : x.relationship} ·{" "}
                {x.nextVisit ? `next visit ${shortDate(x.nextVisit.start)}` : "no visit booked"}
              </span>
            </span>
            <Button
              size="sm"
              aria-label={`Open ${x.name}'s care`}
              onClick={() =>
                void switchTo(x.relationship === "Self" ? null : x.clientId, "/patient/home")
              }
            >
              Open
            </Button>
          </li>
        ))}
      </ul>
      {canAdd && (
        <div className="mt-auto border-t border-border px-5 py-3.5">
          <Button size="sm" onClick={() => go("family")}>
            <UserPlus className="size-4" aria-hidden="true" />
            Add a family member
          </Button>
        </div>
      )}
    </ListPanel>
  );
}
