"use client";

import { useAiEnabled } from "@/components/ai/ai-switch";
import { NoteAssist, wantsAssist } from "@/components/ai/note-assist";
import { PatientAiTab, useTherapistInbox, VisitCheckin } from "./enhance-therapist";
import { AssessmentAppScreen } from "./app-assessment";
import { BookingAgent } from "./booking-agent";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { AiChip, AiIcon } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { Avatar, Ring } from "@/components/ui/premium";
import { Tag, type TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import type { IconName } from "@/features/mobile/icons";
import { PhoneFrame } from "@/features/mobile/phone-frame";
import {
  AppCard,
  AppEmpty,
  AppFacts,
  AppHeroCard,
  AppLandingHeader,
  AppLargeTitle,
  AppList,
  AppPage,
  AppProgress,
  AppQuickActions,
  AppRow,
  AppScreen,
  AppSearchField,
  AppSection,
  AppSegmented,
  AppSheet,
  AppWebView,
  BrandMark,
  CountPill,
  Glyph,
  HeroIconButton,
  HeroPillButton,
  IconBadge,
  kindTone,
  ProfileButton,
  SeeAll,
  SkeletonHero,
  SkeletonList,
  type AppTab,
  type BadgeTone,
} from "@/features/mobile/ui";
import { cardSurface } from "@/features/mobile/ui/styles";
import { cn } from "@/lib/cn";
import { declineReasons } from "@/lib/live/catalogue";
import { api, signOut, useNow, useResource, useSession } from "@/lib/live/client";
import type { TaskRow } from "@/lib/live/coord";
import { brisbaneDay, shortDate, timeOfDay } from "@/lib/live/time";
import type { AppointmentDto, SessionUser, TherapistHomeDto, DemoAccount } from "@/lib/live/types";
import { ErrorNote, Skeleton } from "./bits";
import { ChatOverlay } from "./chat-overlay";
import { ConversationList, useConversations, useUnreadMessages } from "./conversations";
import { MyEarnings } from "./my-earnings";
import { SignInForm } from "./sign-in-form";
import { QuickSignIn } from "@/features/mobile/quick-sign-in";

/* ------------------------------------------------------------------ frame */

const tabs: AppTab[] = [
  { id: "today", label: "Today", icon: "home" },
  { id: "schedule", label: "Schedule", icon: "visits" },
  { id: "patients", label: "Patients", icon: "patients" },
  { id: "clinical", label: "Clinical", icon: "clinical" },
  { id: "messages", label: "Messages", icon: "messages" },
];

const frame = {
  name: "Therapist app",
  description:
    "For clinicians on the road: today's visits with everything to know before arriving, check-in and check-out, notes drafted from what you dictate, tasks and messages.",
  features: [
    "Today's visits, briefings and precautions",
    "Check in and out; the actual time is recorded",
    "Dictate rough notes; AI drafts, you edit and sign",
    "New patient requests to accept or decline",
    "Tasks, messages and your caseload in one place",
  ],
};

type Home = TherapistHomeDto;
type Visit = AppointmentDto;
type Briefing = {
  patient: string;
  when: string;
  service: string;
  location: string;
  suburb: string;
  phone: string | null;
  precautions: string | null;
  notes: string;
  consent: boolean;
  plan: {
    status: string;
    goals: { id: string; description: string; target: string; current: string }[];
  } | null;
  lastVisit: { at: string; plan: string; summary: string } | null;
};

const brisbaneDate = (v: string | number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(new Date(v));

/* ------------------------------------------------------------------ app */

export function TherapistApp({ demoAccounts = [] }: { demoAccounts?: DemoAccount[] }) {
  const { user, loading, reload } = useSession();
  const [tab, setTab] = useState("today");
  const [chat, setChat] = useState<string | null>(null);
  const [sheet, setSheet] = useState<ReactNode>(null);
  const signedIn = user?.role === "therapist";
  const unread = useUnreadMessages(signedIn);
  const withBadges = tabs.map((t) => (t.id === "messages" ? { ...t, badge: unread } : t));

  if (loading) {
    return (
      <PhoneFrame {...frame} kind="therapist" tabs={tabs} active={tab} onTab={setTab}>
        <TodaySkeleton full />
      </PhoneFrame>
    );
  }

  if (!signedIn) {
    // The tab bar did nothing before sign-in, so it isn't shown.
    return (
      <PhoneFrame
        {...frame}
        kind="therapist"
        tabs={tabs}
        active="today"
        onTab={() => undefined}
        hideTabs
      >
        <TherapistWelcome
          user={user}
          quick={<QuickSignIn accounts={demoAccounts} onSignedIn={() => setTab("today")} />}
          onSignedIn={() => reload()}
        />
      </PhoneFrame>
    );
  }

  const close = () => setSheet(null);
  return (
    <PhoneFrame
      {...frame}
      kind="therapist"
      tabs={withBadges}
      active={tab}
      onTab={setTab}
      overlay={
        chat ? (
          <ChatOverlay conversationId={chat} myId={user.id} onBack={() => setChat(null)} />
        ) : (
          (sheet ?? undefined)
        )
      }
    >
      <Tabs
        tab={tab}
        user={user}
        onTab={setTab}
        onChat={setChat}
        open={(node) => setSheet(node)}
        close={close}
        onSignedOut={reload}
      />
    </PhoneFrame>
  );
}

/**
 * Signed out: the patient app's welcome look with the form inline, because a clinician signs in
 * once per shift and an extra tap would only slow them down.
 */
function TherapistWelcome({
  user,
  quick,
  onSignedIn,
}: {
  user: SessionUser | null;
  quick: ReactNode;
  onSignedIn: () => void;
}) {
  return (
    <div data-t-welcome className="relative -mt-2 min-h-full overflow-hidden pb-8">
      <svg
        viewBox="0 0 410 260"
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 right-0 w-75 fill-(--color-art-blob)"
      >
        <path d="M410 0v220c-60 10-110-20-130-70S220 40 260 0Z" />
      </svg>
      <div className="relative flex items-center justify-center gap-3 pt-4">
        <BrandMark className="h-11 w-12" />
        <p className="text-app-hero leading-none font-extrabold tracking-tight text-ink-900">
          Medisense
        </p>
      </div>
      <div className="mx-auto w-full max-w-md">
        {user && (
          <p className="relative mx-4 mt-6 rounded-card bg-watch-bg px-4 py-3 text-body text-watch">
            You&apos;re signed in as {user.role === "client" ? "a patient" : "staff"}. Sign in with
            a therapist account to use this app.
          </p>
        )}
        <h2 className="relative mt-6 px-4 text-app-page leading-tight font-extrabold tracking-tight text-ink-900">
          Therapist sign-in
        </h2>
        <div className="relative mt-4 px-4">
          <AppCard>
            <SignInForm staffOnly onSignedIn={onSignedIn} />
          </AppCard>
        </div>
        <div data-quick-link className="relative mt-3 flex justify-center">
          {quick}
        </div>
      </div>
    </div>
  );
}

const bone = "animate-pulse bg-sunken motion-reduce:animate-none";

/** The three home tiles while they load, at the tiles' real height. */
function TileSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-3 gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className={cn("h-25 rounded-card", bone)} />
      ))}
    </div>
  );
}

/** Today while it loads. `full` adds the greeting header, for before the session is known. */
function TodaySkeleton({ full = false }: { full?: boolean }) {
  const body = (
    <div className="grid gap-8 @3xl:grid-cols-2 @3xl:items-start">
      <div className="flex flex-col gap-3 @3xl:gap-6">
        <SkeletonHero />
        <TileSkeleton />
      </div>
      <SkeletonList rows={3} />
    </div>
  );
  if (!full) return body;
  return (
    <>
      <div aria-hidden="true" className="px-4 pt-3 pb-5">
        <div className={cn("h-7 w-36 rounded-tag", bone)} />
        <div className={cn("mt-3 h-4 w-40 rounded-tag", bone)} />
        <div className={cn("mt-3 h-8 w-3/5 rounded-tag", bone)} />
        <div className={cn("mt-2 h-8 w-2/5 rounded-tag", bone)} />
      </div>
      <AppPage className="pt-0">{body}</AppPage>
    </>
  );
}

/** A person in a rounded square: one patient in a list or at the top of their record. */
function SquarePhoto({ name, size }: { name: string; size: 48 | 56 | 64 | 80 }) {
  const box = { 48: "size-12", 56: "size-14", 64: "size-16", 80: "size-20" }[size];
  return (
    <span className={cn("block flex-none overflow-hidden rounded-card", box)}>
      <Avatar name={name} kind="patient" size={size} className="rounded-none ring-0" />
    </span>
  );
}

/** A group's heading with its count or date on the right. */
function GroupHeading({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="type-app-section text-ink-900">{title}</h3>
      {aside !== undefined && <span className="text-small font-medium text-ink-500">{aside}</span>}
    </div>
  );
}

/**
 * A screen's body at tablet width: capped, and a container for its two-column layouts. The
 * tablet column is wider than max-w-5xl and AppScreen doesn't cap it. `className` replaces the
 * default stack.
 */
function ScreenBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="@container mx-auto w-full max-w-5xl">
      <div className={className ?? "flex flex-col gap-6"}>{children}</div>
    </div>
  );
}

/** A patient's photo, name and lines about them, at the top of a record screen. */
function PersonBlock({
  name,
  size = 80,
  children,
}: {
  name: string;
  size?: 64 | 80;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4">
      <SquarePhoto name={name} size={size} />
      <div className="min-w-0">
        <p className="type-app-title text-ink-900">{name}</p>
        {children}
      </div>
    </div>
  );
}

const footerPrimary = "h-13! w-full rounded-full!";

function Tabs({
  tab,
  user,
  onTab,
  onChat,
  open,
  close,
  onSignedOut,
}: {
  tab: string;
  user: SessionUser;
  onTab: (t: string) => void;
  onChat: (id: string) => void;
  open: (node: ReactNode) => void;
  close: () => void;
  onSignedOut: () => void;
}) {
  const home = useResource<Home>(
    "/api/care/therapist",
    (e) => e.type === "care" || e.type === "notification",
  );
  const tasks = useResource<{ rows: TaskRow[] }>(
    "/api/care/coordination",
    (e) => e.type === "care",
  );
  if (home.error && !home.data)
    return (
      <div className="p-4">
        <ErrorNote message={home.error} onRetry={home.reload} />
      </div>
    );
  const data = home.data;
  const done = () => {
    close();
    home.reload();
    tasks.reload();
  };
  const ctx: Ctx = { data, open, close, done, onChat, onTab, reload: home.reload };
  if (tab === "patients") return <PatientsTab ctx={ctx} />;
  if (tab === "schedule") return <ScheduleTab ctx={ctx} />;
  if (tab === "clinical") return <ClinicalTab ctx={ctx} rows={tasks.data?.rows ?? null} />;
  if (tab === "tasks") return <TasksTab ctx={ctx} rows={tasks.data?.rows ?? null} />;
  if (tab === "messages") return <MessagesTab onChat={onChat} />;
  if (tab === "me") return <MeTab ctx={ctx} user={user} onSignedOut={onSignedOut} />;
  return <TodayTab ctx={ctx} user={user} rows={tasks.data?.rows ?? null} onTab={onTab} />;
}

type Ctx = {
  data: Home | null;
  open: (node: ReactNode) => void;
  close: () => void;
  done: () => void;
  onChat: (id: string) => void;
  onTab: (tab: string) => void;
  reload: () => void;
};

/* ------------------------------------------------------------------ today */

function untilLabel(start: string, now: number) {
  const mins = Math.round((new Date(start).getTime() - now) / 60_000);
  if (mins <= 0) return "Now";
  if (mins < 60) return `In ${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `In ${h} h ${m} min` : `In ${h} h`;
}

function TodayTab({
  ctx,
  user,
  rows,
  onTab,
}: {
  ctx: Ctx;
  user: SessionUser;
  rows: TaskRow[] | null;
  onTab: (t: string) => void;
}) {
  const now = useNow();
  const d = ctx.data;
  const today = now ? brisbaneDate(now) : "";
  const all = [...(d?.upcoming ?? []), ...(d?.recent ?? [])];
  const todays = all
    .filter((v, i, list) => list.findIndex((x) => x.id === v.id) === i)
    .filter((v) => brisbaneDate(v.start) === today && v.status !== "cancelled")
    .sort((a, b) => a.start.localeCompare(b.start));
  const next = todays.find((v) => v.status === "booked") ?? null;
  const doneToday = todays.filter((v) => v.status === "completed").length;
  const myTasks = (rows ?? []).filter(
    (t) => t.mine && !["Completed", "Cancelled"].includes(t.status),
  );
  const overdue = myTasks.filter((t) => t.overdue).length;
  const hour = now
    ? Number(
        new Intl.DateTimeFormat("en-AU", {
          hour: "numeric",
          hour12: false,
          timeZone: "Australia/Brisbane",
        }).format(now),
      )
    : 9;
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const inbox = useTherapistInbox();
  const notes = d?.notesToWrite ?? [];
  const waiting: Waiting[] = [
    ...(inbox.total
      ? [
          {
            key: "inbox",
            group: "Patient updates" as const,
            node: (
              <AppRow
                icon="inbox"
                tone={kindTone.alert}
                title="Patient updates to review"
                titleLines={2}
                subtitle={inbox.summary}
                status={<Tag tone="over">{inbox.total}</Tag>}
                onClick={inbox.open}
              />
            ),
          },
        ]
      : []),
    ...notes.map((v) => ({
      key: `note-${v.id}`,
      group: "Notes to write" as const,
      node: (
        <AppRow
          leading={<SquarePhoto name={v.clientName} size={48} />}
          title={v.clientName}
          subtitle={shortDate(v.start)}
          status={<Tag tone="over">Note due</Tag>}
          onClick={() => ctx.open(<NoteScreen visit={v} ctx={ctx} />)}
        />
      ),
    })),
    ...(d?.toRecord ?? []).map((v) => ({
      key: `record-${v.id}`,
      group: "Did it happen?" as const,
      node: (
        <AppRow
          leading={<SquarePhoto name={v.clientName} size={48} />}
          title={v.clientName}
          subtitle={shortDate(v.start)}
          status={<Tag tone="watch">Did it happen?</Tag>}
          onClick={() => ctx.open(<VisitScreen visit={v} ctx={ctx} />)}
        />
      ),
    })),
    ...(d?.requests ?? []).map((r) => ({
      key: `request-${r.id}`,
      group: "New patients" as const,
      node: (
        <AppRow
          leading={<SquarePhoto name={r.clientName} size={48} />}
          title={r.clientName}
          subtitle={`${r.support} · ${r.suburb}`}
          status={<Tag tone="outline">Reply</Tag>}
          onClick={() => ctx.open(<RequestSheet r={r} ctx={ctx} />)}
        />
      ),
    })),
  ];
  const rowsOf = (list: Waiting[]) => (
    <AppList>
      {list.map((w) => (
        <Fragment key={w.key}>{w.node}</Fragment>
      ))}
    </AppList>
  );
  const seeWaiting = () =>
    ctx.open(
      <AppScreen title="Needs you" onClose={ctx.close}>
        <ScreenBody className="grid gap-6 @3xl:grid-cols-2 @3xl:items-start">
          {waitingGroups.map((g) => {
            const list = waiting.filter((w) => w.group === g);
            if (!list.length) return null;
            return (
              <section key={g} aria-label={g} className="flex flex-col gap-2">
                <GroupHeading title={g} aside={list.length} />
                {rowsOf(list)}
              </section>
            );
          })}
        </ScreenBody>
      </AppScreen>,
    );
  const book = () =>
    ctx.open(
      <AppSheet size="large" title="Booking agent" onClose={ctx.close}>
        <BookingAgent compact />
      </AppSheet>,
    );
  const quick = (
    <AppQuickActions
      actions={[
        { label: "Book", icon: "book", tone: kindTone.visit, onClick: book },
        {
          label: "New note",
          icon: "note",
          tone: kindTone.referral,
          disabled: !notes[0],
          onClick: () => notes[0] && ctx.open(<NoteScreen visit={notes[0]} ctx={ctx} />),
        },
        {
          label: "Patients",
          icon: "patients",
          tone: "accent",
          onClick: () => onTab("patients"),
        },
      ]}
    />
  );

  return (
    <>
      <AppLandingHeader
        eyebrow={
          now
            ? new Intl.DateTimeFormat("en-AU", {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: "Australia/Brisbane",
              }).format(now)
            : "Today"
        }
        title={greeting}
        name={user.name.split(" ")[0]}
        onBell={() => onTab("tasks")}
        bellCount={overdue}
        aside={<ProfileButton name={user.name} kind="staff" onClick={() => onTab("me")} />}
      />
      <AppPage className="pt-0">
        {!d ? (
          <TodaySkeleton />
        ) : (
          // On a tablet the next visit and tiles sit left, what's waiting and today's list right.
          <div className="grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @3xl:items-start">
            <div className="flex flex-col gap-3 @3xl:gap-6">
              {next ? (
                <NextVisitHero visit={next} now={now} ctx={ctx} />
              ) : (
                <AppCard className="flex items-center gap-3">
                  <IconBadge icon="done" tone="green" size={48} />
                  <p className="type-app-row text-ink-900">
                    {todays.length ? "All of today's visits are done" : "No visits today"}
                  </p>
                </AppCard>
              )}
              <TodayTiles
                tiles={[
                  {
                    key: "visits",
                    icon: "confirmed",
                    value: `${doneToday}/${todays.length}`,
                    label: "Visits done",
                    aria: `${doneToday} of ${todays.length} visits done`,
                    onClick: () => onTab("schedule"),
                  },
                  {
                    key: "notes",
                    icon: "note",
                    value: notes.length,
                    label: "Notes to write",
                    aria: `${notes.length} notes to write`,
                    onClick: notes.length ? seeWaiting : undefined,
                  },
                  {
                    key: "tasks",
                    icon: "task",
                    value: myTasks.length,
                    label: overdue ? `Tasks, ${overdue} late` : "Open tasks",
                    aria: overdue
                      ? `${myTasks.length} open tasks, ${overdue} late`
                      : `${myTasks.length} open tasks`,
                    late: overdue,
                    onClick: () => onTab("tasks"),
                  },
                ]}
              />
              <div className="hidden @3xl:block">{quick}</div>
            </div>

            <div className="flex flex-col gap-8">
              <AppSection
                title="Needs you"
                action={
                  waiting.length ? (
                    <CountPill onClick={seeWaiting}>
                      {waiting.length} {waiting.length === 1 ? "item" : "items"}
                    </CountPill>
                  ) : (
                    <Tag tone="healthy">All done</Tag>
                  )
                }
              >
                {waiting.length ? (
                  rowsOf(waiting.slice(0, NEEDS_SHOWN))
                ) : (
                  <AppCard>
                    <p className="text-app-body text-ink-700">Nothing is waiting on you.</p>
                  </AppCard>
                )}
                {inbox.sheet}
              </AppSection>

              <AppSection
                title="Today"
                subtitle={
                  todays.length
                    ? `${todays.length} ${todays.length === 1 ? "visit" : "visits"}`
                    : undefined
                }
                action={<SeeAll onClick={() => onTab("schedule")} />}
              >
                {todays.length === 0 ? (
                  <AppEmpty icon="confirmed" title="No visits today" compact>
                    Your next visits are on your schedule.
                  </AppEmpty>
                ) : (
                  <VisitList visits={todays} ctx={ctx} />
                )}
              </AppSection>
            </div>

            <div className="@3xl:hidden">{quick}</div>
          </div>
        )}
      </AppPage>
    </>
  );
}

const waitingGroups = [
  "Patient updates",
  "Notes to write",
  "Did it happen?",
  "New patients",
] as const;

type Waiting = { key: string; group: (typeof waitingGroups)[number]; node: ReactNode };

const NEEDS_SHOWN = 5;

type Tile = {
  key: string;
  icon: IconName;
  value: ReactNode;
  label: string;
  aria: string;
  /** Overdue count; the tile turns to the watch colour and carries a badge. */
  late?: number;
  onClick?: () => void;
};

/** Three bold at-a-glance tiles. One without an action is a plain block, not a button. */
function TodayTiles({ tiles, rail = false }: { tiles: Tile[]; rail?: boolean }) {
  return (
    <div data-app-tiles className={cn("grid grid-cols-3 gap-3", rail && "@3xl:grid-cols-1")}>
      {tiles.map((t) => {
        const tile = cn(
          cardSurface,
          "relative flex h-25 flex-col items-center justify-center gap-1 px-1 text-center",
          rail && "@3xl:h-auto @3xl:flex-row @3xl:justify-start @3xl:gap-3 @3xl:px-4 @3xl:py-3",
        );
        const body = (
          <>
            {t.late ? (
              <span
                aria-hidden="true"
                className="absolute top-2.5 right-3 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-surface bg-over px-1 text-caption leading-none font-bold text-on-accent"
              >
                {t.late}
              </span>
            ) : null}
            <Glyph icon={t.icon} size={32} className={cn("text-accent", rail && "@3xl:size-6")} />
            <span className="text-app-title font-extrabold text-ink-900 tabular-nums">
              {t.value}
            </span>
            <span className="text-small leading-tight font-medium text-ink-500">{t.label}</span>
          </>
        );
        return t.onClick ? (
          <button
            key={t.key}
            type="button"
            aria-label={t.aria}
            data-late={t.late ? "" : undefined}
            onClick={t.onClick}
            className={cn(tile, "cursor-pointer active:scale-[0.98]")}
          >
            {body}
          </button>
        ) : (
          <div key={t.key} role="group" aria-label={t.aria} className={tile}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

function NextVisitHero({ visit, now, ctx }: { visit: Visit; now: number | null; ctx: Ctx }) {
  const chat = ctx.data?.clients.find((c) => c.id === visit.clientId)?.conversationId;
  return (
    <AppHeroCard
      label="Next visit"
      icon="visit"
      chip={now ? untilLabel(visit.start, now) : timeOfDay(visit.start)}
      watermark="visit"
      footer={
        <>
          <p className="flex min-w-0 flex-1 items-center gap-2 text-small font-semibold">
            <Glyph icon="time" size={18} />
            <span className="truncate">
              {timeOfDay(visit.start)} to {timeOfDay(visit.end)}
            </span>
          </p>
          {chat && (
            <HeroIconButton
              label={`Message ${visit.clientName}`}
              icon="messages"
              onClick={() => ctx.onChat(chat)}
            />
          )}
          <HeroPillButton
            icon={visit.checkIn ? "next" : "briefing"}
            onClick={() => ctx.open(<VisitScreen visit={visit} ctx={ctx} />)}
          >
            {visit.checkIn ? "Continue" : "Briefing"}
          </HeroPillButton>
        </>
      }
    >
      <div className="flex items-center gap-4">
        <span className="rounded-card ring-2 ring-on-accent/30">
          <SquarePhoto name={visit.clientName} size={64} />
        </span>
        <div className="min-w-0">
          <p className="truncate type-app-title">{visit.clientName}</p>
          <p className="text-small opacity-85">
            {visit.discipline}
            {visit.series ? ` · visit ${visit.series.index} of ${visit.series.total}` : ""}
          </p>
        </div>
      </div>
    </AppHeroCard>
  );
}

function visitTag(v: Visit): { tone: TagTone; label: string } {
  if (v.note?.status === "Final" || v.note?.status === "Amended")
    return { tone: "healthy", label: "Note signed" };
  if (v.status === "completed") return { tone: "watch", label: "Note due" };
  if (v.status === "no-show") return { tone: "over", label: "Did not attend" };
  if (v.checkIn) return { tone: "available", label: "In progress" };
  return { tone: "neutral", label: "Booked" };
}

const statusBar: Partial<Record<TagTone, string>> = {
  healthy: "bg-healthy-dot",
  available: "bg-available-dot",
  over: "bg-over-dot",
  watch: "bg-watch-dot",
};

/** A day's visits in one list: the time, a bar in the visit's state, and who it is. */
function VisitList({ visits, ctx }: { visits: Visit[]; ctx: Ctx }) {
  return (
    <AppList>
      {visits.map((v) => {
        const tag = visitTag(v);
        return (
          <li key={v.id} className="border-border not-first:border-t">
            <button
              type="button"
              onClick={() => ctx.open(<VisitScreen visit={v} ctx={ctx} />)}
              className="flex w-full cursor-pointer items-stretch gap-3 px-4 py-3 text-left hover:bg-sunken active:bg-sunken"
            >
              <span className="w-18 flex-none">
                <span className="block text-app-body font-bold whitespace-nowrap text-ink-900">
                  {timeOfDay(v.start)}
                </span>
                <span className="block text-small whitespace-nowrap text-ink-500">
                  {timeOfDay(v.end)}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "w-1 flex-none rounded-full",
                  statusBar[tag.tone] ?? "bg-accent-fill",
                )}
              />
              <span className="self-center">
                <SquarePhoto name={v.clientName} size={48} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <span className="max-w-full truncate type-app-row text-ink-900">
                  {v.clientName}
                </span>
                <span className="max-w-full truncate text-body text-ink-500">
                  {v.modality === "Telehealth" ? "Video call" : v.discipline}
                </span>
                <Tag tone={tag.tone}>{tag.label}</Tag>
              </span>
            </button>
          </li>
        );
      })}
    </AppList>
  );
}

/* ------------------------------------------------------------------ visit */

function VisitScreen({ visit, ctx }: { visit: Visit; ctx: Ctx }) {
  const brief = useResource<{ briefing: Briefing }>(`/api/visits/${visit.id}/briefing`);
  const b = brief.data?.briefing;
  const [step, setStep] = useState<"brief" | "checkin">("brief");
  const [attendees, setAttendees] = useState("");
  const [notes, setNotes] = useState("");
  const [safe, setSafe] = useState(true);
  const [arrived, setArrived] = useState<"now" | "booked">("now");
  const [left, setLeft] = useState<"now" | "booked">("now");
  const [busy, setBusy] = useState(false);
  const started = visit.start <= new Date().toISOString();
  const past = visit.end < new Date().toISOString();

  async function run(label: string, url: string, body: unknown) {
    setBusy(true);
    try {
      await api(url, { body });
      toast(label, { tone: "success" });
      ctx.done();
    } catch (e) {
      toast("Couldn't save", {
        tone: "error",
        detail: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  const footer =
    visit.status !== "booked" ? null : visit.checkIn ? (
      <div className="flex flex-col gap-2">
        <Choices
          label="Left at"
          value={left}
          onChange={setLeft}
          options={[
            ["now", "Now"],
            ["booked", `${timeOfDay(visit.end)} (booked end)`],
          ]}
        />
        <Button
          variant="primary"
          className={footerPrimary}
          loading={busy}
          onClick={() =>
            run("Checked out. Your note is next.", `/api/visits/${visit.id}/checkout`, {
              at: left === "booked" ? visit.end : undefined,
            })
          }
        >
          <Glyph icon="done" size={18} /> Check out
        </Button>
      </div>
    ) : step === "brief" ? (
      <div className="flex flex-col gap-1">
        {past && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run("Recorded as did not attend", `/api/visits/${visit.id}/outcome`, {
                  outcome: "no-show",
                })
              }
              className="h-11 cursor-pointer px-3 text-app-body font-bold text-over disabled:cursor-default disabled:opacity-45"
            >
              They didn&apos;t attend
            </button>
          </div>
        )}
        <Button variant="primary" className={footerPrimary} onClick={() => setStep("checkin")}>
          <Glyph icon="location" size={18} /> I&apos;ve arrived: check in
        </Button>
      </div>
    ) : (
      <Button
        variant="primary"
        className={footerPrimary}
        loading={busy}
        disabled={attendees.trim().length < 2 || !safe}
        onClick={() =>
          run("Checked in", `/api/visits/${visit.id}/checkin`, {
            attendees,
            safe,
            notes,
            at: arrived === "booked" ? visit.start : undefined,
          })
        }
      >
        Check in
      </Button>
    );

  const tag = visitTag(visit);
  const banner = visit.checkIn && visit.status === "booked" && (
    <p className="rounded-card bg-available-bg px-4 py-3 text-app-body text-available">
      Checked in at {timeOfDay(visit.checkIn.at)} with {visit.checkIn.attendees}.
    </p>
  );
  // Safety leads: the precaution sits first, before the facts and anything else.
  const top = (banner || b?.precautions) && (
    <div className="flex flex-col gap-4 @3xl:col-start-1">
      {banner}
      {b?.precautions && <Precaution text={b.precautions} />}
    </div>
  );

  return (
    <AppScreen
      title={visit.clientName}
      alwaysTitle
      header={<span className="block h-1" />}
      onClose={ctx.close}
      footer={footer}
    >
      <ScreenBody>
        <PersonBlock name={visit.clientName}>
          <p className="text-body text-ink-500">{visit.discipline}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Tag tone={tag.tone}>{tag.label}</Tag>
            {visit.modality === "Telehealth" && <Tag tone="outline">Video call</Tag>}
          </div>
        </PersonBlock>
        {step === "checkin" && !visit.checkIn ? (
          <div className="flex flex-col gap-4">
            <Choices
              label="Arrived at"
              value={arrived}
              onChange={setArrived}
              options={
                started
                  ? [
                      ["now", "Now"],
                      ["booked", `${timeOfDay(visit.start)} (booked time)`],
                    ]
                  : [["now", "Now"]]
              }
            />
            <Text
              label="Who is present?"
              value={attendees}
              onChange={setAttendees}
              placeholder="For example, participant and mother"
            />
            <label className="flex cursor-pointer items-start gap-3 rounded-card bg-surface p-4 shadow-lift">
              <input
                type="checkbox"
                checked={safe}
                onChange={(e) => setSafe(e.target.checked)}
                className="mt-0.5 size-5.5 flex-none accent-(--color-accent-fill)"
              />
              <span>
                <span className="block text-app-body font-bold text-ink-900">
                  It&apos;s safe to start
                </span>
                <span className="block text-small text-ink-500">
                  If not, don&apos;t check in: leave and call the office.
                </span>
              </span>
            </label>
            <Text
              label="Anything to note on arrival (optional)"
              value={notes}
              onChange={setNotes}
            />
          </div>
        ) : !b ? (
          <>
            {banner}
            <Skeleton className="h-40 rounded-card" />
            <Skeleton className="h-24 rounded-card" />
          </>
        ) : (
          <div className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_20rem] @3xl:items-start">
            {top}
            <div
              className={cn(
                "flex flex-col gap-3 @3xl:sticky @3xl:top-4 @3xl:col-start-2 @3xl:row-start-1",
                top && "@3xl:row-span-2",
              )}
            >
              <AppFacts
                rows={[
                  ["When", shortDate(visit.start)],
                  ["Time", `${timeOfDay(visit.start)} to ${timeOfDay(visit.end)}`],
                  ["Where", `${b.location} · ${b.suburb}`],
                  ["Service", b.service],
                  ["Consent", b.consent ? "Recorded" : "Not yet recorded"],
                ]}
              />
              {visit.modality === "Telehealth" && visit.status === "booked" && (
                <Button
                  variant="primary"
                  className={footerPrimary}
                  onClick={() =>
                    ctx.open(
                      <AppWebView
                        title={`Video call · ${visit.clientName}`}
                        href={`/telehealth/room/${visit.id}`}
                        onClose={ctx.close}
                      />,
                    )
                  }
                >
                  <Glyph icon="video" size={18} /> Start video call
                </Button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <a
                  data-app-outline
                  href={b.phone ? `tel:${b.phone.replace(/\s/g, "")}` : undefined}
                  className={outlinePill}
                >
                  <Glyph icon="phone" size={18} /> Call
                </a>
                <a
                  data-app-outline
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.suburb} QLD`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className={outlinePill}
                >
                  <Glyph icon="location" size={18} /> Directions
                </a>
              </div>
            </div>
            <div className="flex flex-col gap-6 @3xl:col-start-1">
              {visit.status === "booked" && (
                <VisitCheckin clientId={visit.clientId} appointmentId={visit.id} />
              )}
              {b.lastVisit && (
                <AppCard title={`Last visit · ${shortDate(b.lastVisit.at)}`}>
                  <p className="text-app-body text-ink-900">
                    {b.lastVisit.plan || b.lastVisit.summary || "No plan recorded."}
                  </p>
                </AppCard>
              )}
              {b.plan && b.plan.goals.length > 0 && (
                <section aria-label="Goals" className="flex flex-col gap-2">
                  <h3 className="flex items-center gap-2 type-app-section text-ink-900">
                    <Glyph icon="goal" size={20} className="text-accent" /> Goals ({b.plan.status})
                  </h3>
                  <AppList>
                    {b.plan.goals.slice(0, 3).map((g) => (
                      <AppRow
                        key={g.id}
                        icon="goal"
                        tone={kindTone.plan}
                        title={g.description}
                        titleLines={2}
                        subtitle={`Now ${g.current || "not measured"} · target ${g.target}`}
                      />
                    ))}
                  </AppList>
                </section>
              )}
              {visit.status === "completed" && !visit.note?.signedAt && (
                <Button
                  variant="secondary"
                  className={footerPrimary}
                  onClick={() => ctx.open(<NoteScreen visit={visit} ctx={ctx} />)}
                >
                  <Glyph icon="note" size={18} /> Write the note
                </Button>
              )}
            </div>
          </div>
        )}
      </ScreenBody>
    </AppScreen>
  );
}

/** Call and Directions: outline pills that are plain links. */
const outlinePill =
  "flex min-h-13 items-center justify-center gap-2 rounded-full border-[1.5px] border-border-strong bg-surface text-app-body font-bold text-ink-900 hover:no-underline active:scale-[0.98]";

/** A precaution: the high-contrast callout that leads a visit (design rule §11). */
function Precaution({ text }: { text: string }) {
  return (
    <div className="rounded-card border border-over bg-over-bg p-4">
      <p className="flex items-center gap-2 text-app-body font-extrabold text-over">
        <Glyph icon="alert" size={20} /> Precaution
      </p>
      <p className="mt-1 text-app-body text-ink-900">{text}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ note */

type Draft = {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  forPatient: string;
};

function NoteScreen({ visit, ctx }: { visit: Visit; ctx: Ctx }) {
  const [rough, setRough] = useState("");
  const [draft, setDraft] = useState<Draft | null>(
    visit.note?.soap ? { ...visit.note.soap, forPatient: visit.note.forPatient } : null,
  );
  const [missing, setMissing] = useState<string[]>([]);
  const [busy, setBusy] = useState<"draft" | "sign" | null>(null);
  const ai = useAiEnabled();
  const [drafted, setDrafted] = useState(Boolean(visit.note?.soap));
  const [listening, setListening] = useState(false);
  const recogniser = useRef<{ stop: () => void } | null>(null);
  useEffect(() => () => recogniser.current?.stop(), []);

  function dictate() {
    type Rec = {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => Rec;
      webkitSpeechRecognition?: new () => Rec;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      toast("Dictation isn't available in this browser", {
        tone: "info",
        detail: "Type the notes instead.",
      });
      return;
    }
    if (listening) {
      recogniser.current?.stop();
      return;
    }
    const r = new Ctor();
    r.lang = "en-AU";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      const text = Array.from(e.results)
        .map((x) => x[0]?.transcript ?? "")
        .join(" ");
      setRough((t) => `${t} ${text}`.trim());
    };
    r.onend = () => setListening(false);
    recogniser.current = r;
    setListening(true);
    r.start();
  }

  async function makeDraft() {
    setBusy("draft");
    try {
      const out = await api<Draft & { missing: string[] }>(`/api/visits/${visit.id}/note/draft`, {
        body: { rough },
      });
      // The clinical assessment stays the clinician's own words.
      setDraft({ ...out, assessment: draft?.assessment ?? "" });
      setMissing(out.missing ?? []);
      setDrafted(true);
    } catch (e) {
      toast("No draft this time", {
        tone: "error",
        detail: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function sign() {
    if (!draft) return;
    setBusy("sign");
    try {
      await api(`/api/visits/${visit.id}/note`, {
        body: { ...draft, aiDrafted: drafted, sign: true },
      });
      toast("Note signed", { tone: "success", detail: "The patient sees the plain summary only." });
      ctx.done();
    } catch (e) {
      toast("Couldn't sign", {
        tone: "error",
        detail: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  const set = (k: keyof Draft) => (v: string) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  // On a tablet the dictation card waits on the right while the draft is read on the left.
  const twoUp = Boolean(draft) || busy === "draft";
  return (
    <AppScreen
      title={visit.clientName}
      eyebrow={`Visit note · ${visit.discipline} · ${shortDate(visit.start)}${visit.checkOut ? ` · ${visit.checkOut.minutes} min` : ""}`}
      onClose={ctx.close}
      footer={
        draft ? (
          <div className="flex flex-col gap-2">
            {draft.assessment.trim().length < 5 && (
              <p className="text-center text-small text-ink-700">Add your assessment to sign.</p>
            )}
            <Button
              variant="primary"
              className={footerPrimary}
              loading={busy === "sign"}
              disabled={draft.assessment.trim().length < 5}
              onClick={sign}
            >
              <Glyph icon="note" size={18} /> Sign note as {visit.therapistName}
            </Button>
          </div>
        ) : !ai ? (
          <Button
            variant="primary"
            className={footerPrimary}
            onClick={() =>
              setDraft({
                subjective: rough,
                objective: "",
                assessment: "",
                plan: "",
                forPatient: "",
              })
            }
          >
            Write the note
          </Button>
        ) : (
          <Button
            data-ai-only
            variant="primary"
            className={footerPrimary}
            loading={busy === "draft"}
            disabled={rough.trim().length < 15}
            onClick={makeDraft}
          >
            <AiIcon className="size-4" /> Draft the note with AI
          </Button>
        )
      }
    >
      <ScreenBody
        className={cn(
          "grid gap-6",
          twoUp && "@3xl:grid-cols-[minmax(0,1fr)_20rem] @3xl:items-start",
        )}
      >
        <div
          className={cn(
            cardSurface,
            "flex flex-col gap-3 p-4",
            twoUp && "@3xl:sticky @3xl:top-4 @3xl:col-start-2 @3xl:row-start-1",
          )}
        >
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={dictate}
              aria-pressed={listening}
              aria-label={listening ? "Stop dictating" : "Dictate"}
              className={cn(
                "flex size-16 cursor-pointer items-center justify-center rounded-full shadow-lift active:scale-[0.98]",
                listening ? "bg-over-bg text-over" : "bg-accent-fill text-on-accent",
              )}
            >
              <Glyph icon={listening ? "micOff" : "mic"} size={28} />
            </button>
            <p aria-hidden="true" className="text-small font-bold text-ink-700">
              {listening ? "Stop" : "Dictate"}
            </p>
          </div>
          <label className="flex flex-col gap-2">
            <span className="text-small font-bold text-ink-700">Your rough notes</span>
            <textarea
              data-no-assist=""
              value={rough}
              onChange={(e) => setRough(e.target.value)}
              rows={draft ? 2 : 6}
              placeholder="What happened, what you saw, what's next. AI turns it into a SOAP draft; you check and sign."
              className="w-full rounded-field border border-border-strong bg-surface px-4 py-3 text-app-body text-ink-900 placeholder:text-ink-400 focus:outline-2 focus:outline-accent"
            />
          </label>
        </div>
        {twoUp && (
          <div className="flex flex-col gap-6 @3xl:col-start-1 @3xl:row-start-1">
            {busy === "draft" && (
              <div
                role="status"
                aria-label="Drafting"
                className="flex flex-col gap-2 rounded-card p-4 surface-draft"
              >
                <span className="ai-shimmer h-3 w-11/12 rounded-tag" />
                <span className="ai-shimmer h-3 w-8/12 rounded-tag" />
                <span className="ai-shimmer h-3 w-10/12 rounded-tag" />
              </div>
            )}
            {draft && (
              <div className="flex flex-col gap-4 rounded-card p-4 surface-draft">
                <div className="flex items-center justify-between gap-2">
                  <AiChip>AI draft, needs your approval</AiChip>
                  <button
                    data-ai-only
                    type="button"
                    onClick={makeDraft}
                    className="min-h-11 cursor-pointer text-small font-bold text-accent"
                  >
                    Redraft
                  </button>
                </div>
                <Area label="Subjective" value={draft.subjective} onChange={set("subjective")} />
                <Area label="Objective" value={draft.objective} onChange={set("objective")} />
                <Area
                  label="Assessment (your clinical judgement)"
                  value={draft.assessment}
                  onChange={set("assessment")}
                  placeholder="AI doesn't write the assessment. Add yours to sign."
                />
                <Area label="Plan" value={draft.plan} onChange={set("plan")} />
                <Area
                  label="Summary the patient sees"
                  value={draft.forPatient}
                  onChange={set("forPatient")}
                />
                {missing.length > 0 && (
                  <div data-ai-only className="rounded-card bg-watch-bg p-3 text-small text-watch">
                    <p className="font-bold">Not in your notes</p>
                    <ul className="mt-1 list-disc pl-4 text-ink-700">
                      {missing.slice(0, 4).map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </ScreenBody>
    </AppScreen>
  );
}

/* ------------------------------------------------------------------ requests */

function RequestSheet({ r, ctx }: { r: TherapistHomeDto["requests"][number]; ctx: Ctx }) {
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState<(typeof declineReasons)[number]>(declineReasons[0]);
  const [busy, setBusy] = useState(false);
  async function reply(body: unknown, label: string) {
    setBusy(true);
    try {
      await api(`/api/care/requests/${r.id}`, { body });
      toast(label, { tone: "success" });
      ctx.done();
    } catch (e) {
      toast("Couldn't reply", {
        tone: "error",
        detail: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <AppSheet
      title="New patient request"
      onClose={ctx.close}
      footer={
        declining ? (
          // The decline step is the confirmation itself, so its one action carries the colour.
          <Button
            variant="soft-danger"
            className="w-full"
            loading={busy}
            onClick={() =>
              reply({ decision: "decline", reason }, "Declined; the team will find someone else")
            }
          >
            Decline request
          </Button>
        ) : (
          <>
            <Button variant="secondary" className="flex-1" onClick={() => setDeclining(true)}>
              Decline
            </Button>
            <Button
              variant="primary"
              className="flex-1"
              loading={busy}
              onClick={() =>
                reply({ decision: "accept" }, `${r.clientName} added to your caseload`)
              }
            >
              Accept
            </Button>
          </>
        )
      }
    >
      <PersonBlock name={r.clientName} size={64}>
        <p className="text-body text-ink-500">{r.suburb}</p>
      </PersonBlock>
      <AppFacts
        className="mt-4"
        rows={[
          ["Service", r.support],
          ["How often", r.frequency],
          ["Where", r.location],
        ]}
      />
      {declining && (
        <div className="mt-4">
          <Choices
            label="Why can't you take them?"
            value={reason}
            onChange={setReason}
            options={declineReasons.map((x) => [x, x] as [typeof x, string])}
          />
        </div>
      )}
    </AppSheet>
  );
}

/* ------------------------------------------------------------------ patients */

function PatientsTab({ ctx }: { ctx: Ctx }) {
  const now = useNow();
  const [q, setQ] = useState("");
  const active = (ctx.data?.clients ?? []).filter((c) => !c.discharged);
  const nextOf = (id: string) => ctx.data?.upcoming.find((v) => v.clientId === id);
  // Whoever is seen soonest comes first; those with nothing booked follow, by name.
  const list = active
    .filter((c) => `${c.name} ${c.suburb} ${c.discipline}`.toLowerCase().includes(q.toLowerCase()))
    .sort(
      (a, b) =>
        (nextOf(a.id)?.start ?? "9").localeCompare(nextOf(b.id)?.start ?? "9") ||
        a.name.localeCompare(b.name),
    );
  // The list is already in next-visit order, so cutting it into runs never reorders anyone.
  const groupOf = (id: string) => {
    const next = nextOf(id);
    if (!next || now === null) return "No visit booked";
    const days = Math.round(
      (brisbaneDay(new Date(next.start)).getTime() - brisbaneDay(new Date(now)).getTime()) / DAY_MS,
    );
    return days <= 0 ? "Today" : days === 1 ? "Tomorrow" : days < 7 ? "This week" : "Later";
  };
  const groups = list.reduce<{ title: string; list: Client[] }[]>((acc, c) => {
    const title = groupOf(c.id);
    const last = acc[acc.length - 1];
    if (last?.title === title) last.list.push(c);
    else acc.push({ title, list: [c] });
    return acc;
  }, []);
  return (
    <>
      <AppLargeTitle eyebrow={`${active.length} on your caseload`} title="Patients" />
      <AppPage className="mx-auto w-full max-w-3xl gap-4!">
        <AppSearchField label="Search patients" value={q} onChange={setQ} />
        {!ctx.data || now === null ? (
          <SkeletonList rows={6} />
        ) : list.length === 0 ? (
          <AppEmpty icon="patients" title="No patients found" compact>
            Try a name, suburb or service.
          </AppEmpty>
        ) : (
          groups.map((g) => (
            <section key={g.title} aria-label={g.title} className="flex flex-col gap-2">
              <GroupHeading
                title={g.title}
                aside={`${g.list.length} ${g.list.length === 1 ? "patient" : "patients"}`}
              />
              <AppList>
                {g.list.map((c) => {
                  const next = nextOf(c.id);
                  return (
                    <AppRow
                      key={c.id}
                      leading={<SquarePhoto name={c.name} size={48} />}
                      title={c.name}
                      subtitle={`${c.suburb} · ${c.discipline}`}
                      meta={next && shortDate(next.start).split(" ").slice(1).join(" ")}
                      onClick={() =>
                        ctx.open(<PatientScreen c={c} ctx={ctx} onClose={ctx.close} />)
                      }
                    />
                  );
                })}
              </AppList>
            </section>
          ))
        )}
      </AppPage>
    </>
  );
}

/* ------------------------------------------------------------------ tasks */

const priorityTone: Record<string, TagTone> = {
  Urgent: "over",
  High: "over",
  Medium: "watch",
  Normal: "neutral",
  Low: "neutral",
};
function TasksTab({ ctx, rows }: { ctx: Ctx; rows: TaskRow[] | null }) {
  const [view, setView] = useState<"open" | "done">("open");
  const mine = (rows ?? []).filter((t) => t.mine);
  const open = mine.filter((t) => !["Completed", "Cancelled"].includes(t.status));
  const done = mine.filter((t) => t.status === "Completed").slice(0, 12);
  const overdue = open.filter((t) => t.overdue).length;
  const list = view === "open" ? open : done;
  return (
    <>
      <AppLargeTitle eyebrow={overdue ? `${overdue} overdue` : "Care coordination"} title="Tasks" />
      <AppPage className="mx-auto w-full max-w-3xl gap-4!">
        <AppSegmented
          label="Tasks"
          value={view}
          onChange={setView}
          items={[
            { id: "open", label: open.length ? `Open (${open.length})` : "Open" },
            { id: "done", label: "Completed" },
          ]}
        />
        {!rows ? (
          <SkeletonList rows={6} />
        ) : list.length === 0 ? (
          <AppEmpty
            icon="task"
            title={view === "open" ? "Nothing open" : "Nothing completed yet"}
            compact
          />
        ) : (
          <AppList>
            {list.map((t) => (
              <AppRow
                key={t.id}
                icon={t.overdue ? "alert" : "task"}
                tone={t.overdue ? kindTone.alert : kindTone.task}
                title={t.title}
                titleLines={2}
                subtitle={`${t.dueAt ? `Due ${shortDate(t.dueAt)} · ` : ""}${t.participant ?? t.category}`}
                status={
                  t.overdue ? (
                    <Tag tone="over">Overdue</Tag>
                  ) : ["Urgent", "High"].includes(t.priority) ? (
                    <Tag tone={priorityTone[t.priority] ?? "neutral"}>{t.priority}</Tag>
                  ) : undefined
                }
                onClick={() => ctx.open(<TaskSheet t={t} ctx={ctx} />)}
              />
            ))}
          </AppList>
        )}
      </AppPage>
    </>
  );
}

function TaskSheet({ t, ctx }: { t: TaskRow; ctx: Ctx }) {
  const [outcome, setOutcome] = useState("");
  const [busy, setBusy] = useState(false);
  const closed = ["Completed", "Cancelled"].includes(t.status);
  async function move(to: string, label: string) {
    setBusy(true);
    try {
      await api(`/api/care/coordination/${t.id}`, {
        body: { type: "status", to, reason: "", outcome },
      });
      toast(label, { tone: "success" });
      ctx.done();
    } catch (e) {
      toast("Couldn't update", {
        tone: "error",
        detail: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <AppSheet
      title={t.ref}
      onClose={ctx.close}
      footer={
        closed ? null : t.status === "In Progress" ? (
          <Button
            variant="primary"
            className={footerPrimary}
            loading={busy}
            disabled={outcome.trim().length < 5}
            onClick={() => move("Completed", "Task completed")}
          >
            <Glyph icon="done" size={18} /> Complete task
          </Button>
        ) : (
          <Button
            variant="primary"
            className={footerPrimary}
            loading={busy}
            onClick={() => move("In Progress", "Started")}
          >
            Start task
          </Button>
        )
      }
    >
      <h4 className="type-app-row text-ink-900">{t.title}</h4>
      <div className="mt-2 flex flex-wrap gap-2">
        <Tag tone={priorityTone[t.priority] ?? "neutral"}>{t.priority}</Tag>
        <Tag tone="outline">{t.status}</Tag>
        <Tag tone="outline">{t.category}</Tag>
      </div>
      <AppFacts
        className="mt-4"
        rows={[
          ["Patient", t.participant ?? "None"],
          [
            "Due",
            t.dueAt ? `${shortDate(t.dueAt)}${t.overdue ? " (overdue)" : ""}` : "No due date",
          ],
          ["From", t.source],
        ]}
      />
      {t.status === "In Progress" && (
        <div className="mt-4">
          <Area
            label="What was done?"
            value={outcome}
            onChange={setOutcome}
            placeholder="Recorded with the task when you complete it."
          />
        </div>
      )}
    </AppSheet>
  );
}

/* ------------------------------------------------------------------ messages and me */

function MessagesTab({ onChat }: { onChat: (id: string) => void }) {
  const chats = useConversations();
  return (
    <>
      <AppLargeTitle eyebrow="Patients and families" title="Messages" />
      <AppPage className="mx-auto w-full max-w-3xl gap-3!">
        <div className={cn(cardSurface, "overflow-hidden")}>
          <ConversationList
            conversations={chats.data?.conversations}
            error={chats.error}
            loading={chats.loading}
            onRetry={chats.reload}
            selected={null}
            onSelect={onChat}
            emptyText="Conversations start when you accept a patient."
          />
        </div>
      </AppPage>
    </>
  );
}

function MeTab({
  ctx,
  user,
  onSignedOut,
}: {
  ctx: Ctx;
  user: SessionUser;
  onSignedOut: () => void;
}) {
  const t = ctx.data?.therapist;
  const avail = useResource<{
    weekly: { weekday: number; start: number; end: number }[];
    timeOff: { id: string; from: string; to: string; reason: string }[];
  }>("/api/me/availability");
  const days = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const hhmm = (m: number) =>
    timeOfDay(new Date(Date.UTC(2026, 0, 1, Math.floor(m / 60) - 10, m % 60)));
  const pct = t ? Math.round((t.activeClients / Math.max(1, t.capacity)) * 100) : 0;
  const hours = (avail.data?.weekly ?? []).reduce((s, w) => s + (w.end - w.start) / 60, 0);
  const statusTone: TagTone =
    t?.status === "At Risk" ? "over" : t?.status === "Healthy" ? "healthy" : "watch";
  return (
    <>
      <div className="mx-auto w-full max-w-5xl px-4 pt-3 pb-5">
        <div className={cn(cardSurface, "flex items-center gap-4 p-4")}>
          <Avatar name={user.name} size={76} kind="staff" className="ring-4 ring-accent-tint" />
          <div className="min-w-0">
            <h2 className="type-app-title text-ink-900">{user.name}</h2>
            <p className="mt-1 text-body text-ink-500">
              {t?.discipline ?? "Therapist"}
              {t?.region ? ` · ${t.region}` : ""}
            </p>
          </div>
        </div>
      </div>
      <AppPage className="gap-4! pt-0">
        <div className="grid gap-4 @3xl:grid-cols-2 @3xl:items-start">
          {t && (
            <section
              aria-label="Caseload"
              className={cn(cardSurface, "flex items-center gap-4 p-4")}
            >
              <Ring percent={pct} size={64} stroke={6} label={`Caseload ${pct}%`}>
                <span className="text-small font-extrabold text-ink-900">{pct}%</span>
              </Ring>
              <div className="min-w-0 flex-1">
                <p className="text-small font-semibold text-ink-500">Caseload</p>
                <p className="text-app-figure font-extrabold text-ink-900">
                  {t.activeClients}
                  <span className="text-body font-normal text-ink-500"> of {t.capacity}</span>
                </p>
                <div className="mt-1">
                  <Tag tone={statusTone}>{t.status}</Tag>
                </div>
              </div>
            </section>
          )}
          <section aria-label="My working week" className={cn(cardSurface, "p-4")}>
            <div className="flex items-baseline justify-between gap-2">
              <p className="type-app-row text-ink-900">My working week</p>
              <p className="text-small font-bold text-ink-500">{hours} h</p>
            </div>
            {!avail.data ? (
              <Skeleton className="mt-3 h-24" />
            ) : (
              <div className="mt-3 grid grid-cols-7 items-end gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                  const w = avail.data?.weekly.find((x) => x.weekday === day);
                  const h = w ? (w.end - w.start) / 60 : 0;
                  return (
                    <div key={day} className="flex flex-col items-center gap-1">
                      <div className="flex h-20 w-full items-end overflow-hidden rounded-control bg-sunken">
                        <div
                          className="w-full rounded-control bg-accent-fill"
                          style={{ height: `${(h / 10) * 100}%` }}
                        />
                      </div>
                      <span className="text-caption text-ink-500">{days[day]}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {avail.data && avail.data.weekly[0] && (
              <p className="mt-3 text-small text-ink-700">
                Usually {hhmm(avail.data.weekly[0].start)} to {hhmm(avail.data.weekly[0].end)}
              </p>
            )}
            {avail.data && avail.data.timeOff.length > 0 && (
              <div className="mt-3 border-t border-border pt-3">
                <p className="text-small font-bold text-ink-700">Approved leave</p>
                <ul className="mt-1 flex flex-col gap-1 text-small">
                  {avail.data.timeOff.slice(0, 3).map((o) => (
                    <li key={o.id} className="text-ink-900">
                      {shortDate(`${o.from}T00:00:00Z`)} to {shortDate(`${o.to}T00:00:00Z`)} ·{" "}
                      {o.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
        <AppList label="Me">
          <AppRow
            icon="wallet"
            tone={kindTone.money}
            title="My earnings"
            subtitle="This week, this month, the financial year and what’s pending"
            subtitleLines={2}
            onClick={() =>
              ctx.open(
                <AppSheet size="large" title="My earnings" onClose={ctx.close}>
                  <MyEarnings compact />
                </AppSheet>,
              )
            }
          />
          <LinkRow icon="time" tone="teal" title="Change hours" href="/profile?tab=availability" />
          <LinkRow icon="visits" tone="blue" title="Request leave" href="/profile?tab=leave" />
          <LinkRow icon="document" tone="ink" title="My timesheet" href="/profile?tab=timesheet" />
        </AppList>
        <button
          type="button"
          onClick={async () => {
            await signOut();
            onSignedOut();
          }}
          className="flex min-h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-app-body font-bold text-over hover:bg-over-bg active:scale-[0.98]"
        >
          <Glyph icon="signOut" size={20} />
          Sign out
        </button>
      </AppPage>
    </>
  );
}

/** A list row that is a plain link: it leaves the app for the full web page. */
function LinkRow({
  icon,
  tone,
  title,
  href,
}: {
  icon: IconName;
  tone: BadgeTone;
  title: string;
  href: string;
}) {
  return (
    <li className="relative not-first:before:absolute not-first:before:top-0 not-first:before:right-0 not-first:before:left-17 not-first:before:h-px not-first:before:bg-border">
      <a
        href={href}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-sunken hover:no-underline active:bg-sunken"
      >
        <IconBadge icon={icon} tone={tone} size={40} />
        <span className="min-w-0 flex-1 type-app-row text-ink-900">{title}</span>
        <Glyph icon="next" size={18} weight="bold" className="text-ink-400" />
      </a>
    </li>
  );
}

/* ------------------------------------------------------------------ schedule */

const DAY_MS = 86_400_000;
/** A calendar day ("2026-11-30") moved by whole days. */
const addDays = (day: string, by: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY_MS).toISOString().slice(0, 10);
const dayText = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { ...options, timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );

function ScheduleTab({ ctx }: { ctx: Ctx }) {
  const now = useNow();
  const today = now ? brisbaneDate(now) : "";
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? today;
  const visits = [...(ctx.data?.upcoming ?? []), ...(ctx.data?.recent ?? [])]
    .filter((v, i, all) => all.findIndex((x) => x.id === v.id) === i && v.status !== "cancelled")
    .sort((a, b) => a.start.localeCompare(b.start));
  if (!day || !ctx.data)
    return (
      <>
        <AppLargeTitle title="My schedule" />
        <AppPage className="mx-auto w-full max-w-3xl gap-4!">
          <div aria-hidden="true" className="grid grid-cols-7 gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className={cn("h-17 rounded-control", bone)} />
            ))}
          </div>
          <div aria-hidden="true" className={cn("h-5 w-32 rounded-tag", bone)} />
          <SkeletonList rows={5} />
        </AppPage>
      </>
    );
  const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const list = visits.filter((v) => brisbaneDate(v.start) === day);
  const dayTitle = dayText(day, { weekday: "long", day: "numeric", month: "short" });
  const arrow = (label: string, icon: IconName, by: number) => (
    <button
      type="button"
      aria-label={label}
      onClick={() => setPicked(addDays(day, by))}
      className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-surface text-ink-900 shadow-lift active:scale-[0.98]"
    >
      <Glyph icon={icon} size={20} />
    </button>
  );
  return (
    <>
      <AppLargeTitle
        eyebrow={dayText(day, { month: "long", year: "numeric" })}
        title="My schedule"
        aside={
          <div className="flex items-center gap-1.5">
            {arrow("Previous week", "back", -7)}
            <button
              type="button"
              onClick={() => setPicked(null)}
              className="h-11 cursor-pointer rounded-full bg-accent-tint px-3.5 text-small font-bold text-accent active:scale-[0.98]"
            >
              Today
            </button>
            {arrow("Next week", "next", 7)}
          </div>
        }
      />
      <AppPage className="mx-auto w-full max-w-3xl gap-4!">
        <div role="group" aria-label="Week" className="grid grid-cols-7 gap-1.5">
          {week.map((d) => {
            const on = d === day;
            const count = visits.filter((v) => brisbaneDate(v.start) === d).length;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={`${dayText(d, { weekday: "long", day: "numeric", month: "long" })}, ${count} visits`}
                onClick={() => setPicked(d)}
                className={cn(
                  "flex h-17 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-control shadow-lift transition-colors duration-(--duration-base) active:scale-[0.98]",
                  on ? "bg-accent-fill text-on-accent" : "bg-surface",
                  !on && (count ? "text-ink-900" : "text-ink-500"),
                )}
              >
                <b className="text-app-title leading-none font-extrabold">
                  {dayText(d, { day: "numeric" })}
                </b>
                <span
                  className={cn(
                    "text-caption font-semibold",
                    on ? "text-on-accent opacity-85" : "text-ink-500",
                  )}
                >
                  {dayText(d, { weekday: "narrow" })}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 rounded-full",
                    d === today || count
                      ? on
                        ? "bg-on-accent"
                        : d === today
                          ? "bg-accent-fill"
                          : "bg-app-2"
                      : "bg-transparent",
                  )}
                />
              </button>
            );
          })}
        </div>
        <section aria-label={dayTitle} className="flex flex-col gap-2">
          <GroupHeading
            title={dayTitle}
            aside={`${list.length} visit${list.length === 1 ? "" : "s"}`}
          />
          {list.length === 0 ? (
            <AppEmpty icon="confirmed" title="No visits on this day" compact />
          ) : (
            <VisitList visits={list} ctx={ctx} />
          )}
        </section>
      </AppPage>
    </>
  );
}

/* ------------------------------------------------------------------ patient */

type Client = TherapistHomeDto["clients"][number];
type PlanRowLite = {
  id: string | null;
  clientId: string;
  needId: string;
  support: string;
  state: string;
};
type Goal = {
  id: string;
  title: string;
  description: string;
  type: string;
  unit: string;
  baseline: string;
  target: string;
  current: string;
  state: string;
  priority: string;
  points: { value: string; date: string; source: string; by: string }[];
};
type AssessRowLite = {
  id: string;
  ref: string;
  clientId: string;
  support: string;
  status: string;
  purpose: string;
  progress: number;
  updatedAt: string;
};
type Domain = { key: string; title: string; items: string[] };
type TimelineItem = {
  id: string;
  at: string;
  kind: string;
  title: string;
  detail: string;
  by: string | null;
  restricted: boolean;
};

const eventTone: Record<string, BadgeTone> = {
  Visit: "blue",
  Assessment: "violet",
  "Treatment plan": "teal",
  Entry: "orange",
  Report: "green",
  Risk: "red",
  Consent: "indigo",
};

const kindIcon: Record<string, IconName> = {
  Visit: "confirmed",
  Assessment: "task",
  "Treatment plan": "goal",
  Entry: "note",
  Report: "note",
};

function PatientScreen({ c, ctx, onClose }: { c: Client; ctx: Ctx; onClose: () => void }) {
  const [picked, setView] = useState<"history" | "goals" | "assess" | "ai">("history");
  const ai = useAiEnabled();
  const view = !ai && picked === "ai" ? "history" : picked;
  const [inner, setInner] = useState<ReactNode>(null);
  const record = useResource<{ record: { timeline: TimelineItem[] } }>(`/api/care/records/${c.id}`);
  const plans = useResource<{ rows: PlanRowLite[] }>("/api/care/plans");
  const assess = useResource<{ rows: AssessRowLite[] }>("/api/care/assessments");
  const versions = (plans.data?.rows ?? []).filter((p) => p.clientId === c.id && p.id);
  const myPlan =
    versions.find((p) => p.state === "Draft") ??
    versions.find((p) => !["Superseded", "Discontinued", "Completed"].includes(p.state)) ??
    versions[0];
  const need = (plans.data?.rows ?? []).find((p) => p.clientId === c.id);
  const plan = useResource<{ plan: { id: string; state: string; goals: Goal[] } }>(
    myPlan?.id ? `/api/care/plans/${myPlan.id}` : null,
  );
  const myAssess = (assess.data?.rows ?? []).filter((a) => a.clientId === c.id);
  const next = ctx.data?.upcoming.find((v) => v.clientId === c.id);
  const visits = [
    ...(ctx.data?.upcoming ?? []),
    ...(ctx.data?.recent ?? []),
    ...(ctx.data?.notesToWrite ?? []),
  ].filter((v, i, l) => v.clientId === c.id && l.findIndex((x) => x.id === v.id) === i);
  const done = visits.filter((v) => v.status === "completed").length;
  const refresh = () => {
    setInner(null);
    plans.reload();
    plan.reload();
    assess.reload();
    record.reload();
  };

  const round = (label: string, icon: IconName, onClick: () => void) => (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-13 flex-none cursor-pointer items-center justify-center rounded-full bg-accent-tint text-accent active:scale-[0.98]"
    >
      <Glyph icon={icon} size={22} />
    </button>
  );
  const views = [
    { id: "history" as const, label: "History" },
    { id: "goals" as const, label: "Goals" },
    { id: "assess" as const, label: "Assess" },
    ...(ai ? [{ id: "ai" as const, label: "AI" }] : []),
  ];
  const nextDay = next ? shortDate(next.start).split(" ").slice(1).join(" ") : null;

  return (
    <>
      <AppScreen
        title={c.name}
        alwaysTitle
        header={<span className="block h-1" />}
        onClose={onClose}
      >
        <ScreenBody>
          <PersonBlock name={c.name}>
            <p className="text-body text-ink-500">
              {c.discipline} · {c.suburb} · {c.frequency}
            </p>
          </PersonBlock>
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              className="h-13! flex-1 rounded-full!"
              disabled={!next}
              onClick={() => next && ctx.open(<VisitScreen visit={next} ctx={ctx} />)}
            >
              <Glyph icon="confirmed" size={18} /> {next ? "Next visit" : "No visit booked"}
            </Button>
            {c.conversationId &&
              round(`Message ${c.name}`, "messages", () => {
                if (c.conversationId) ctx.onChat(c.conversationId);
              })}
            {round("Full patient file", "folder", () =>
              setInner(
                <AppWebView
                  title={c.name}
                  href={`/therapist/patients/${c.id}`}
                  onClose={() => setInner(null)}
                />,
              ),
            )}
          </div>
          <div className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_20rem] @3xl:items-start">
            <div className="@3xl:sticky @3xl:top-4 @3xl:col-start-2 @3xl:row-start-1">
              <TodayTiles
                rail
                tiles={[
                  {
                    key: "done",
                    icon: "done",
                    value: done,
                    label: "Visits done",
                    aria: `${done} visits done`,
                  },
                  {
                    key: "goals",
                    icon: "goal",
                    value: plan.data?.plan.goals.length ?? "–",
                    label: "Goals",
                    aria: `${plan.data?.plan.goals.length ?? "No"} goals`,
                  },
                  {
                    key: "next",
                    icon: "visit",
                    value: nextDay ?? "–",
                    label: "Next visit",
                    aria: nextDay ? `Next visit ${nextDay}` : "No next visit",
                  },
                ]}
              />
            </div>
            <div className="flex flex-col gap-4 @3xl:col-start-1 @3xl:row-start-1">
              <AppSegmented label="Patient" value={view} onChange={setView} items={views} />

              {view === "history" &&
                (!record.data ? (
                  <div aria-hidden="true" className="flex flex-col gap-4">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="flex gap-3">
                        <div className={cn("size-8 flex-none rounded-full", bone)} />
                        <div className="flex flex-1 flex-col gap-2 pt-1">
                          <div className={cn("h-4 w-2/3 rounded-tag", bone)} />
                          <div className={cn("h-3 w-1/2 rounded-tag", bone)} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <ol className="ml-4 flex flex-col gap-4 border-l-2 border-border pl-6">
                    {record.data.record.timeline.slice(0, 25).map((e) => (
                      <li key={e.id} className="relative">
                        {/* Centred on the rule: 24px padding, half the 2px rule, half the 32px badge. */}
                        <span className="absolute top-0 -left-[41px] rounded-full ring-4 ring-page">
                          <IconBadge
                            icon={kindIcon[e.kind] ?? "done"}
                            tone={eventTone[e.kind] ?? "blue"}
                            size={32}
                          />
                        </span>
                        <p className="label-caps text-ink-500">
                          {e.kind} · {shortDate(e.at)}
                        </p>
                        <p className="mt-0.5 text-app-body font-bold text-ink-900">{e.title}</p>
                        {e.detail && !e.restricted && (
                          <p className="mt-0.5 line-clamp-2 text-small text-ink-700">{e.detail}</p>
                        )}
                        {e.by && <p className="mt-0.5 text-caption text-ink-500">by {e.by}</p>}
                      </li>
                    ))}
                  </ol>
                ))}

              {view === "goals" &&
                (!plans.data ? (
                  <Skeleton className="h-60 rounded-card" />
                ) : !myPlan?.id ? (
                  <AppEmpty
                    icon="goal"
                    title="No treatment plan yet"
                    compact
                    action={
                      <Button
                        size="sm"
                        variant="primary"
                        className="h-11! rounded-full!"
                        onClick={async () => {
                          if (!need) return;
                          try {
                            await api("/api/care/plans", {
                              body: { clientId: c.id, needId: need.needId },
                            });
                            toast("Plan started", { tone: "success" });
                            plans.reload();
                          } catch (e) {
                            toast("Couldn't start the plan", {
                              tone: "error",
                              detail: e instanceof Error ? e.message : "",
                            });
                          }
                        }}
                      >
                        Start a treatment plan
                      </Button>
                    }
                  />
                ) : !plan.data ? (
                  <Skeleton className="h-60 rounded-card" />
                ) : (
                  <div className="flex flex-col gap-3">
                    {plan.data.plan.goals.map((g) => (
                      <GoalCard
                        key={g.id}
                        g={g}
                        onRecord={() =>
                          setInner(
                            <MeasureSheet
                              planId={plan.data?.plan.id ?? ""}
                              g={g}
                              onClose={() => setInner(null)}
                              onDone={refresh}
                            />,
                          )
                        }
                      />
                    ))}
                    <Button
                      variant="secondary"
                      className={footerPrimary}
                      onClick={() =>
                        setInner(
                          <GoalSheet
                            planId={plan.data?.plan.id ?? ""}
                            signed={["Active", "Under Review", "Paused"].includes(
                              plan.data?.plan.state ?? "",
                            )}
                            onClose={() => setInner(null)}
                            onDone={refresh}
                          />,
                        )
                      }
                    >
                      <Glyph icon="goal" size={18} /> Add a goal
                    </Button>
                    <Button
                      variant="ghost"
                      className="w-full rounded-full!"
                      onClick={() =>
                        setInner(
                          <AppWebView
                            title="Treatment plan"
                            href={`/therapist/plans/${plan.data?.plan.id ?? ""}`}
                            onClose={() => setInner(null)}
                          />,
                        )
                      }
                    >
                      Open the full plan: interventions, budget, sharing
                    </Button>
                  </div>
                ))}

              {ai && view === "ai" && <PatientAiTab clientId={c.id} />}

              {view === "assess" &&
                (!assess.data ? (
                  <Skeleton className="h-40 rounded-card" />
                ) : (
                  <div className="flex flex-col gap-3">
                    {myAssess.length === 0 && (
                      <AppEmpty icon="task" title="No assessments yet" compact />
                    )}
                    {myAssess.map((a) => (
                      <div key={a.id} className={cn(cardSurface, "flex flex-col gap-3 p-4")}>
                        <div className="flex items-center gap-3">
                          <IconBadge icon="task" tone="violet" size={40} />
                          <div className="min-w-0 flex-1">
                            <p className="type-app-row text-ink-900">{a.purpose} assessment</p>
                            <p className="text-small text-ink-500">
                              {a.support} · <span className="font-mono">{a.ref}</span>
                            </p>
                          </div>
                          <Tag
                            tone={
                              a.status === "Signed" || a.status === "Completed"
                                ? "healthy"
                                : "available"
                            }
                          >
                            {a.status}
                          </Tag>
                        </div>
                        <div>
                          <AppProgress value={a.progress} label="Assessment" showLabel={false} />
                          <p className="mt-1 text-caption text-ink-500">
                            {a.progress}% complete · updated {shortDate(a.updatedAt)}
                          </p>
                        </div>
                        <Button
                          variant="secondary"
                          className="w-full rounded-full!"
                          onClick={() =>
                            setInner(
                              <AssessmentAppScreen
                                id={a.id}
                                onClose={() => setInner(null)}
                                onDone={() => assess.reload()}
                              />,
                            )
                          }
                        >
                          <Glyph icon="task" size={18} />
                          Visits, report and signing
                        </Button>
                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            variant="secondary"
                            className="rounded-full!"
                            onClick={() =>
                              setInner(
                                <ObserveSheet
                                  id={a.id}
                                  title={`${a.purpose} · ${a.ref}`}
                                  onClose={() => setInner(null)}
                                  onDone={refresh}
                                />,
                              )
                            }
                          >
                            Record observation
                          </Button>
                          <Button
                            variant="secondary"
                            className="rounded-full!"
                            onClick={() =>
                              setInner(
                                <AppWebView
                                  title={`${a.purpose} assessment`}
                                  href={`/therapist/assessments/${a.id}`}
                                  onClose={() => setInner(null)}
                                />,
                              )
                            }
                          >
                            Open full assessment
                          </Button>
                        </div>
                      </div>
                    ))}
                    {need && (
                      <Button
                        variant="primary"
                        className={footerPrimary}
                        onClick={async () => {
                          try {
                            const r = await api<{ id: string }>("/api/care/assessments", {
                              body: { clientId: c.id, needId: need.needId, kind: "Initial" },
                            });
                            toast("Initial assessment ready", { tone: "success" });
                            assess.reload();
                            setInner(
                              <ObserveSheet
                                id={r.id}
                                title="Initial assessment"
                                onClose={() => setInner(null)}
                                onDone={refresh}
                              />,
                            );
                          } catch (e) {
                            toast("Couldn't start", {
                              tone: "error",
                              detail: e instanceof Error ? e.message : "",
                            });
                          }
                        }}
                      >
                        <Glyph icon="task" size={18} /> Start initial assessment
                      </Button>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </ScreenBody>
      </AppScreen>
      {inner}
    </>
  );
}

function GoalCard({ g, onRecord }: { g: Goal; onRecord: () => void }) {
  const base = Number.parseFloat(g.baseline);
  const target = Number.parseFloat(g.target);
  const current = Number.parseFloat(g.current || g.baseline);
  const numeric = [base, target, current].every((n) => Number.isFinite(n)) && target !== base;
  const pct = numeric
    ? Math.max(0, Math.min(100, ((current - base) / (target - base)) * 100))
    : null;
  return (
    <div className={cn(cardSurface, "flex flex-col gap-3 p-4")}>
      <div className="flex items-start gap-3">
        {pct !== null ? (
          <Ring percent={pct} size={56} stroke={5} label={`${Math.round(pct)}% towards target`}>
            <span className="text-caption font-extrabold text-ink-900">{Math.round(pct)}%</span>
          </Ring>
        ) : (
          <IconBadge icon="goal" tone={kindTone.plan} size={56} />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="type-app-row text-ink-900">{g.title}</p>
            <Tag
              tone={
                g.state === "Achieved" ? "healthy" : g.state === "On Hold" ? "watch" : "available"
              }
            >
              {g.state}
            </Tag>
          </div>
          <p className="mt-1 line-clamp-2 text-small text-ink-700">{g.description}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 divide-x divide-border rounded-control bg-sunken">
        {[
          ["Started", g.baseline],
          ["Now", g.current || g.baseline],
          ["Target", g.target],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0 px-3 py-2">
            <p className="text-caption text-ink-500">{k}</p>
            {/* Baselines are often words ("Supervision"), so they wrap rather than cut off. */}
            <p className="line-clamp-2 text-small font-bold break-words text-ink-900">
              {v || "–"} {v && g.unit}
            </p>
          </div>
        ))}
      </div>
      {g.points.length > 0 && (
        <p className="text-caption text-ink-500">
          Last recorded {g.points[g.points.length - 1]?.value} {g.unit} on{" "}
          {shortDate(g.points[g.points.length - 1]?.date ?? "")}
        </p>
      )}
      {/* Small in weight, but still a 44px target. */}
      <Button variant="soft" size="sm" className="h-11! w-full rounded-full!" onClick={onRecord}>
        Record progress
      </Button>
    </div>
  );
}

const measureSources = [
  "Direct observation",
  "Participant report",
  "Carer report",
  "Validated instrument",
] as const;

function MeasureSheet({
  planId,
  g,
  onClose,
  onDone,
}: {
  planId: string;
  g: Goal;
  onClose: () => void;
  onDone: () => void;
}) {
  const [value, setValue] = useState("");
  const [source, setSource] = useState<(typeof measureSources)[number]>("Direct observation");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <AppSheet
      title="Record progress"
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          className={footerPrimary}
          loading={busy}
          disabled={!value.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/api/care/plans/${planId}`, {
                body: {
                  type: "measure",
                  goalId: g.id,
                  value,
                  source,
                  context: "",
                  interpretation: note,
                },
              });
              toast("Progress recorded", { tone: "success" });
              onDone();
            } catch (e) {
              toast("Couldn't save", {
                tone: "error",
                detail: e instanceof Error ? e.message : "",
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          Save measurement
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="type-app-row text-ink-900">{g.title}</p>
        <Text
          label={`Today's value${g.unit ? ` (${g.unit})` : ""}`}
          value={value}
          onChange={setValue}
          placeholder={`Target ${g.target} ${g.unit}`}
        />
        <Choices
          label="How was it measured?"
          value={source}
          onChange={setSource}
          options={measureSources.map((x) => [x, x] as [typeof x, string])}
        />
        <Area label="What it means (optional)" value={note} onChange={setNote} />
      </div>
    </AppSheet>
  );
}

const goalKinds = ["Self-care", "Mobility", "Communication", "Participation"] as const;

function GoalSheet({
  planId,
  signed,
  onClose,
  onDone,
}: {
  planId: string;
  /** A signed plan changes through a new version, never in place. */
  signed: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<(typeof goalKinds)[number]>("Self-care");
  const [unit, setUnit] = useState("");
  const [baseline, setBaseline] = useState("");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const numeric = Boolean(unit.trim());
  return (
    <AppSheet
      title="Add a goal"
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          className={footerPrimary}
          loading={busy}
          disabled={
            title.trim().length < 3 ||
            description.trim().length < 10 ||
            (signed && reason.trim().length < 5)
          }
          onClick={async () => {
            setBusy(true);
            try {
              let into = planId;
              if (signed) {
                const r = await api<{ id: string }>(`/api/care/plans/${planId}`, {
                  body: { type: "revise", reason },
                });
                into = r.id;
              }
              await api(`/api/care/plans/${into}`, {
                body: {
                  type: "goal",
                  goal: {
                    title,
                    description,
                    category,
                    ownership: "Shared decision",
                    priority: "Medium",
                    horizon: "Short-term",
                    horizonReason: "",
                    type: numeric ? "Numeric" : "Observation",
                    direction: numeric ? "Increase" : "Descriptive",
                    baseline,
                    target,
                    unit,
                    instrument: "",
                    context: "",
                    reviewFrequency: "Every 4 sessions",
                    targetDate: "",
                    baselineAlternative: "",
                  },
                },
              });
              toast(signed ? "New plan version with the goal" : "Goal added", {
                tone: "success",
                detail: signed ? "The revision is a draft until you sign it." : undefined,
              });
              onDone();
            } catch (e) {
              toast("Couldn't add the goal", {
                tone: "error",
                detail: e instanceof Error ? e.message : "",
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          Add goal
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {signed && (
          <div className="rounded-card bg-watch-bg p-4 text-watch">
            <p className="text-app-body font-bold">This plan is signed</p>
            <p className="mt-0.5 text-small text-ink-700">
              Adding a goal creates a new version for you to sign. The signed version stays on
              record.
            </p>
          </div>
        )}
        {signed && (
          <Text
            label="Why revise the plan?"
            value={reason}
            onChange={setReason}
            placeholder="For example, new goal agreed at review"
          />
        )}
        <Text
          label="Goal"
          value={title}
          onChange={setTitle}
          placeholder="For example, walk to the letterbox"
        />
        <Area label="What success looks like" value={description} onChange={setDescription} />
        <Choices
          label="Area"
          value={category}
          onChange={setCategory}
          options={goalKinds.map((x) => [x, x] as [typeof x, string])}
        />
        <div className="grid grid-cols-3 gap-2">
          <Text label="Unit" value={unit} onChange={setUnit} placeholder="metres" />
          <Text label="Now" value={baseline} onChange={setBaseline} />
          <Text label="Target" value={target} onChange={setTarget} />
        </div>
        <p className="text-caption text-ink-500">
          Leave the unit empty for a goal you describe rather than count.
        </p>
      </div>
    </AppSheet>
  );
}

const perf = [
  "Independent",
  "Modified independent",
  "Supervision",
  "Verbal prompting",
  "Partial physical assistance",
] as const;

function ObserveSheet({
  id,
  title,
  onClose,
  onDone,
}: {
  id: string;
  title: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const detail = useResource<{
    assessment: { domains: Domain[]; observations: { item: string }[] };
  }>(`/api/care/assessments/${id}`);
  const domains = detail.data?.assessment.domains ?? [];
  const [domain, setDomain] = useState("");
  const [item, setItem] = useState("");
  const [level, setLevel] = useState<(typeof perf)[number]>("Supervision");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const d = domains.find((x) => x.key === domain) ?? domains[0];
  return (
    <AppSheet
      title={title}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          className={footerPrimary}
          loading={busy}
          disabled={!d || !(item || d.items[0])}
          onClick={async () => {
            if (!d) return;
            setBusy(true);
            try {
              await api(`/api/care/assessments/${id}`, {
                body: {
                  type: "observe",
                  domain: d.key,
                  item: item || d.items[0] || d.title,
                  source: "Direct observation",
                  performance: level,
                  context: "Home",
                  frequency: "Often",
                  result:
                    level === "Independent" ? "Completed safely" : "Completed with difficulty",
                  quality: "Observed",
                  notes,
                  reason: "",
                },
              });
              toast("Observation saved", { tone: "success" });
              onDone();
            } catch (e) {
              toast("Couldn't save", {
                tone: "error",
                detail: e instanceof Error ? e.message : "",
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          Save observation
        </Button>
      }
    >
      {!detail.data ? (
        <Skeleton className="h-40 rounded-card" />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-small text-ink-700">
            {detail.data.assessment.observations.length} observations so far. Record what you see as
            you go; the full form is on the web.
          </p>
          <Choices
            label="Area"
            value={d?.key ?? ""}
            onChange={(v) => {
              setDomain(v);
              setItem("");
            }}
            options={domains.slice(0, 6).map((x) => [x.key, x.title] as [string, string])}
          />
          {d && d.items.length > 0 && (
            <Choices
              label="Task observed"
              value={item || d.items[0] || ""}
              onChange={setItem}
              options={d.items.slice(0, 6).map((x) => [x, x] as [string, string])}
            />
          )}
          <Choices
            label="How did they do?"
            value={level}
            onChange={setLevel}
            options={perf.map((x) => [x, x] as [typeof x, string])}
          />
          <Area label="What you saw" value={notes} onChange={setNotes} />
        </div>
      )}
    </AppSheet>
  );
}

/* ------------------------------------------------------------------ clinical hub */

const hub: {
  group: string;
  items: {
    title: string;
    detail: string;
    href: string;
    icon: IconName;
    tone: BadgeTone;
    /** A photo for the tile, from public/images/tiles; without one the icon fills the banner. */
    image?: string;
  }[];
}[] = [
  {
    group: "Clinical work",
    items: [
      {
        title: "Assessments",
        detail: "Initial and reviews, domains, evidence, sign",
        href: "/therapist/assessments",
        image: "/images/tiles/assessments.jpg",
        icon: "task",
        tone: "violet",
      },
      {
        title: "Treatment plans",
        detail: "Goals, interventions, budgets, sharing",
        href: "/therapist/plans",
        image: "/images/tiles/treatment-plans.jpg",
        icon: "goal",
        tone: "teal",
      },
      {
        title: "Sessions",
        detail: "Session records, goals worked on, outcomes",
        href: "/therapist/sessions",
        image: "/images/tiles/sessions.jpg",
        icon: "confirmed",
        tone: "blue",
      },
      {
        title: "Documentation",
        detail: "Notes, AI drafts, signing, amendments",
        href: "/therapist/documentation",
        image: "/images/tiles/documentation.jpg",
        icon: "note",
        tone: "orange",
      },
      {
        title: "Progress and reports",
        detail: "Outcome trends, progress reports, release",
        href: "/therapist/progress",
        image: "/images/tiles/progress-reports.jpg",
        icon: "trend",
        tone: "green",
      },
      {
        title: "Clinical records",
        detail: "History, risks, medications, documents",
        href: "/therapist/records",
        image: "/images/tiles/clinical-records.jpg",
        icon: "folder",
        tone: "indigo",
      },
    ],
  },
  {
    group: "My practice",
    items: [
      {
        title: "New patients",
        detail: "Requests to accept or decline",
        href: "/therapist",
        image: "/images/tiles/new-patients.jpg",
        icon: "newPatient",
        tone: "red",
      },
      {
        title: "My workspace",
        detail: "Workload, briefs and what's next",
        href: "/therapist/workspace",
        image: "/images/tiles/my-workspace.jpg",
        icon: "briefcase",
        tone: "ink",
      },
      {
        title: "Schedule and billing",
        detail: "Calendar, availability, billable visits",
        href: "/therapist/schedule",
        image: "/images/tiles/schedule-billing.jpg",
        icon: "visits",
        tone: "blue",
      },
      {
        title: "Care coordination",
        detail: "Shared tasks, handovers, the care team",
        href: "/therapist/coordination",
        image: "/images/tiles/care-coordination.jpg",
        icon: "flow",
        tone: "teal",
      },
      {
        title: "Work tasks",
        detail: "Tasks routed to me by rules",
        href: "/therapist/tasks",
        image: "/images/tiles/work-tasks.jpg",
        icon: "task",
        tone: "amber",
      },
      {
        title: "My reports",
        detail: "My activity and outcomes",
        href: "/therapist/reports",
        image: "/images/tiles/my-reports.jpg",
        icon: "chart",
        tone: "violet",
      },
      {
        title: "Video recordings",
        detail: "Telehealth recordings and consent",
        href: "/telehealth/recordings",
        image: "/images/tiles/video-recordings.jpg",
        icon: "video",
        tone: "red",
      },
      {
        title: "Profile and availability",
        detail: "Hours, time off, credentials",
        href: "/profile",
        image: "/images/tiles/profile-availability.jpg",
        icon: "me",
        tone: "indigo",
      },
    ],
  },
];

function ClinicalTab({ ctx, rows }: { ctx: Ctx; rows: TaskRow[] | null }) {
  const open = (rows ?? []).filter((t) => t.mine && !["Completed", "Cancelled"].includes(t.status));
  const late = open.filter((t) => t.overdue).length;
  const counts: Record<string, number | undefined> = {
    "New patients": ctx.data?.requests.length,
    Documentation: ctx.data?.notesToWrite.length,
  };
  return (
    <>
      <AppLargeTitle title="Clinical" />
      <AppPage>
        <AppList>
          <AppRow
            icon="task"
            tone={kindTone.task}
            title="My tasks"
            subtitle={`${open.length} open${late ? ` · ${late} overdue` : ""}`}
            onClick={() => ctx.onTab("tasks")}
          />
        </AppList>
        <div className="grid gap-8 @3xl:grid-cols-2 @3xl:items-start">
          {hub.map((g) => (
            <AppSection key={g.group} title={g.group}>
              <AppList>
                {g.items.map((it) => {
                  const n = counts[it.title];
                  return (
                    <AppRow
                      key={it.title}
                      icon={it.icon}
                      tone={it.tone}
                      title={it.title}
                      subtitle={it.detail}
                      subtitleLines={2}
                      status={n ? <Tag tone="over">{n}</Tag> : undefined}
                      onClick={() =>
                        ctx.open(<AppWebView title={it.title} href={it.href} onClose={ctx.close} />)
                      }
                    />
                  );
                })}
              </AppList>
            </AppSection>
          ))}
        </div>
      </AppPage>
    </>
  );
}

/* ------------------------------------------------------------------ small parts */

/** The app's 52px field, shared by inputs and text areas. */
const field =
  "min-h-13 w-full rounded-field border border-border-strong bg-surface px-4 text-app-body text-ink-900 placeholder:text-ink-400 focus:outline-2 focus:outline-accent";

function Text({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-small font-bold text-ink-700">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={field}
      />
    </label>
  );
}

function Area({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-small font-bold text-ink-700">{label}</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={3}
        className={cn(field, "min-h-24 py-3")}
      />
      {wantsAssist(label) && <NoteAssist label={label} value={value} onChange={onChange} />}
    </label>
  );
}

function Choices<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: [T, string][];
}) {
  return (
    <div>
      <p className="mb-2 text-small font-bold text-ink-700">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            className={cn(
              "min-h-11 cursor-pointer rounded-full border px-4 text-small font-bold transition-colors duration-(--duration-base) active:scale-[0.98]",
              value === id
                ? "border-accent-fill bg-accent-fill text-on-accent"
                : "border-border-strong bg-surface text-ink-700",
            )}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
