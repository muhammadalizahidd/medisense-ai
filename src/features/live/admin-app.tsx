"use client";

import { useAiEnabled } from "@/components/ai/ai-switch";
import { pageAccessFor } from "@/lib/permissions/pages";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { resolveQuestion } from "@/components/shell/assistant-panel";
import { Avatar, Ring } from "@/components/ui/premium";
import { Tag, type TagTone } from "@/components/ui/tag";
import { PhoneFrame } from "@/features/mobile/phone-frame";
import {
  AppButton,
  AppCard,
  AppEmpty,
  AppFacts,
  AppHeroCard,
  AppLandingHeader,
  AppLargeTitle,
  AppList,
  AppPage,
  AppRow,
  AppSection,
  AppSegmented,
  AppSheet,
  AppStatTiles,
  AppWebView,
  CountPill,
  Glyph,
  HeroPillButton,
  IconBadge,
  kindTone,
  ProfileButton,
  SkeletonHero,
  SkeletonList,
  SkeletonTiles,
  type AppTab,
  type BadgeTone,
  type IconRef,
} from "@/features/mobile/ui";
import { cn } from "@/lib/cn";
import type { Answer } from "@/lib/knowledge/state";
import type { AdminAgentDto, AgentReply } from "@/lib/live/agent";
import { signOut, useNow, useResource, useSession } from "@/lib/live/client";
import type { TaskDto } from "@/lib/live/operations";
import type { ScheduleBoardDto, ScheduleEventDto } from "@/lib/live/scheduling";
import { timeOfDay } from "@/lib/live/time";
import type { ConversationDto, LiveOverviewDto, SessionUser, DemoAccount } from "@/lib/live/types";
import { navigationFor } from "@/lib/navigation";
import { AgentAnswer, agentCall } from "./agent-ui";
import { BookingAgent } from "./booking-agent";
import { ChatOverlay } from "./chat-overlay";
import { ConversationList, useConversations, useUnreadMessages } from "./conversations";
import { PeoplePicker } from "./new-chat";
import { BookVisitPanel } from "./quick-book";
import { AdminWelcome } from "./admin-welcome";
import { QuickSignIn } from "@/features/mobile/quick-sign-in";

const tabs: AppTab[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "schedule", label: "Schedule", icon: "visits" },
  { id: "ask", label: "Ask AI", icon: "ask" },
  { id: "messages", label: "Chat", icon: "messages" },
  { id: "work", label: "Work", icon: "work" },
  { id: "me", label: "Me", icon: "me" },
];

const frame = {
  name: "Admin app",
  description:
    "For the people who run the practice: today's briefing, the whole team's schedule, booking a caller in seconds, and the AI agents that answer from live records.",
  features: [
    "Today's operations briefing and your tasks",
    "Every clinician's visits, day by day",
    "Book someone new from a name and phone",
    "Ask Medisense, the work agent and the booking agent",
    "Message anyone in the practice: staff, clinicians or patients",
    "Every portal section your role can open",
  ],
};

const DAY = 86_400_000;
const brisbane = (iso: string | number, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", ...o }).format(new Date(iso));
const dayKey = (iso: string | number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(new Date(iso));

type Ctx = {
  user: SessionUser;
  open: (node: ReactNode) => void;
  close: () => void;
  web: (title: string, href: string) => void;
  onTab: (id: string) => void;
  setAskMode: (m: AskMode) => void;
  chat: (conversationId: string) => void;
};

type AskMode = "ask" | "ops" | "booking";

/* ------------------------------------------------------------------ app */

export function AdminApp({ demoAccounts = [] }: { demoAccounts?: DemoAccount[] }) {
  const { user, loading, reload } = useSession();
  const ai = useAiEnabled();
  const [tab, setTab] = useState("home");
  const [sheet, setSheet] = useState<ReactNode>(null);
  const [askMode, setAskMode] = useState<AskMode>("ask");
  const [chat, setChat] = useState<string | null>(null);
  const signedIn = user?.role === "admin";
  const unread = useUnreadMessages(signedIn);
  // With AI on, Ask AI opens from the floating AI bubble instead of the tab bar. With AI off the
  // same screen is plain Booking, so it keeps its tab.
  const named = ai
    ? tabs.filter((t) => t.id !== "ask")
    : tabs.map((t) => (t.id === "ask" ? { ...t, label: "Booking", icon: "book" as const } : t));
  const withBadges = named.map((t) => (t.id === "messages" ? { ...t, badge: unread } : t));

  if (loading) {
    return (
      <PhoneFrame {...frame} kind="admin" tabs={named} active={tab} onTab={setTab}>
        {/* The top padding leaves room for where the greeting header sits. */}
        <AppPage className="gap-3! pt-24!">
          <SkeletonHero />
          <SkeletonList rows={4} />
          <SkeletonList rows={3} />
        </AppPage>
      </PhoneFrame>
    );
  }

  if (!signedIn || !user) {
    return (
      <PhoneFrame
        {...frame}
        kind="admin"
        tabs={tabs}
        active="home"
        onTab={() => undefined}
        hideTabs
      >
        <AdminWelcome
          wrongRole={user ? (user.role === "client" ? "a patient" : "a therapist") : null}
          onSignedIn={() => reload()}
          quick={<QuickSignIn accounts={demoAccounts} onSignedIn={() => setTab("home")} />}
        />
      </PhoneFrame>
    );
  }

  const close = () => setSheet(null);
  const ctx: Ctx = {
    user,
    open: setSheet,
    close,
    web: (title, href) => setSheet(<AppWebView title={title} href={href} onClose={close} />),
    onTab: setTab,
    setAskMode: (m) => {
      setAskMode(m);
      setTab("ask");
    },
    chat: (id) => {
      setSheet(null);
      setChat(id);
    },
  };

  return (
    <PhoneFrame
      {...frame}
      kind="admin"
      tabs={withBadges}
      active={tab}
      onTab={setTab}
      overlay={
        <>
          {ai && tab !== "ask" && <AiBubble onOpen={() => setTab("ask")} />}
          {chat ? (
            <ChatOverlay conversationId={chat} myId={user.id} onBack={() => setChat(null)} />
          ) : (
            sheet
          )}
        </>
      }
    >
      {tab === "schedule" ? (
        <ScheduleTab ctx={ctx} />
      ) : tab === "ask" ? (
        <AskTab mode={askMode} onMode={setAskMode} ctx={ctx} />
      ) : tab === "messages" ? (
        <MessagesTab ctx={ctx} />
      ) : tab === "work" ? (
        <WorkTab ctx={ctx} />
      ) : tab === "me" ? (
        <MeTab ctx={ctx} onSignedOut={reload} />
      ) : (
        <HomeTab ctx={ctx} />
      )}
    </PhoneFrame>
  );
}

/**
 * The way into Ask AI: a small bubble on the screen that can be dragged anywhere on the device.
 * It starts bottom left, above the tab bar, and is drawn in the theme's accent (pink in Medisense,
 * green in Green). Sheets and chats cover it.
 */
function AiBubble({ onOpen }: { onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  // Where it was dropped, in the device's own pixels; null until it is first moved.
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{
    px: number;
    py: number;
    x: number;
    y: number;
    scale: number;
    moved: boolean;
  } | null>(null);
  const dragged = useRef(false);

  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    const el = e.currentTarget;
    const box = el.offsetParent;
    if (!(box instanceof HTMLElement)) return;
    el.setPointerCapture(e.pointerId);
    // The device may be zoomed to fit the window, so pointer moves are scaled back to its pixels.
    const scale = box.getBoundingClientRect().width / box.offsetWidth || 1;
    drag.current = {
      px: e.clientX,
      py: e.clientY,
      x: el.offsetLeft,
      y: el.offsetTop,
      scale,
      moved: false,
    };
    dragged.current = false;
  }

  function onPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    const el = ref.current;
    const box = el?.offsetParent;
    if (!d || !el || !(box instanceof HTMLElement)) return;
    const dx = (e.clientX - d.px) / d.scale;
    const dy = (e.clientY - d.py) / d.scale;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    const edge = 8;
    setPos({
      x: Math.min(Math.max(d.x + dx, edge), box.clientWidth - el.offsetWidth - edge),
      y: Math.min(Math.max(d.y + dy, edge + 36), box.clientHeight - el.offsetHeight - edge),
    });
  }

  function onPointerUp() {
    dragged.current = drag.current?.moved ?? false;
    drag.current = null;
  }

  return (
    <button
      ref={ref}
      type="button"
      data-ai-only
      data-admin-ai-bubble
      aria-label="Ask AI. Drag to move."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={() => {
        // A drag ends with a click; only a tap opens Ask AI.
        if (dragged.current) {
          dragged.current = false;
          return;
        }
        onOpen();
      }}
      style={pos ? { left: pos.x, top: pos.y } : undefined}
      className={cn(
        "absolute z-20 flex size-14 cursor-grab touch-none items-center justify-center rounded-full bg-accent-fill text-app-body font-extrabold tracking-tight text-on-accent shadow-overlay ring-4 ring-surface select-none hover:bg-accent-fill-hover active:cursor-grabbing",
        !pos && "bottom-28 left-4",
      )}
    >
      AI
    </button>
  );
}

function quickBook(ctx: Ctx) {
  ctx.open(
    <AppSheet size="large" title="Book a visit" onClose={ctx.close}>
      <div data-admin-book>
        <BookVisitPanel initial="new" />
      </div>
    </AppSheet>,
  );
}

/** One person's photo as a rounded square, as the Patient app shows a person in a list or record. */
function SquarePhoto({
  name,
  kind,
  size,
}: {
  name: string;
  kind: "staff" | "patient";
  size: 48 | 56 | 80;
}) {
  return (
    <span
      className={cn(
        "block flex-none overflow-hidden rounded-card",
        size === 48 ? "size-12" : size === 56 ? "size-14" : "size-20",
      )}
    >
      <Avatar name={name} kind={kind} size={size} className="rounded-none ring-0" />
    </span>
  );
}

/** The floating pill in the phone's corner, above the tab bar, for a screen's main action. */
function CornerAction({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: IconRef;
  onClick: () => void;
}) {
  return (
    <div data-admin-fab className="pointer-events-none absolute right-5 bottom-27 z-20">
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className="pointer-events-auto flex h-12.5 cursor-pointer items-center gap-2 rounded-full bg-accent-fill px-5.5 text-small font-bold text-on-accent shadow-overlay active:scale-[0.98]"
      >
        <Glyph icon={icon} size={20} weight="bold" />
        {label}
      </button>
    </div>
  );
}

const bone = "animate-pulse motion-reduce:animate-none";

/* ------------------------------------------------------------------ home */

type Figure = AdminAgentDto["briefing"][number];

/** One icon per briefing figure, keyed by the server's labels in src/server/agent.ts. */
const briefIcon: Record<string, IconRef> = {
  "Safety escalations open": "alert",
  "Patients waiting for a therapist": "newPatient",
  "Open referrals": "referral",
  "Unsigned agreements": "document",
  "Overdue tasks": "task",
  "Services ready to invoice": "invoice",
};

/** The figure's state in words, so its colour only repeats what the text already says. */
function stateWord(b: Figure) {
  if (b.value > 0 && b.tone === "over") return "Urgent";
  if (b.value > 0 && b.tone === "watch") return "Needs attention";
  return "Nothing urgent";
}

function HomeTab({ ctx }: { ctx: Ctx }) {
  const agent = useResource<AdminAgentDto>("/api/agent", (e) => e.type === "care");
  const overview = useResource<LiveOverviewDto>("/api/care/overview", (e) => e.type === "care");
  const tasks = useResource<{ tasks: TaskDto[] }>("/api/care/operations/mine");
  const first = ctx.user.name.split(" ")[0];
  const now = useNow() ?? 0;
  const hour = now ? Number(brisbane(now, { hour: "numeric", hourCycle: "h23" })) : 9;
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const o = overview.data;
  const open = (tasks.data?.tasks ?? []).filter(
    (t) => !["Completed", "Cancelled"].includes(t.status),
  );
  const week = o?.visits.week ?? [];
  const peak = Math.max(1, ...week.map((d) => d.booked));
  const todayKey = now ? dayKey(now) : "";
  const briefing = agent.data?.briefing.slice(0, 6) ?? [];
  const needs = briefing.filter((b) => b.tone !== "neutral" && b.value > 0).length;
  const capacity = o ? Math.round((o.team.activeClients / Math.max(1, o.team.capacity)) * 100) : 0;
  const ai = useAiEnabled();
  // The hero names the one figure to deal with first: anything urgent, then anything to watch.
  const focus =
    briefing.find((b) => b.tone === "over" && b.value > 0) ??
    briefing.find((b) => b.tone === "watch" && b.value > 0);
  const headline = !agent.data
    ? "Reading today's records…"
    : needs === 0
      ? "All clear this morning"
      : `${needs} ${needs === 1 ? "thing needs" : "things need"} you today`;

  return (
    <>
      <AppLandingHeader
        eyebrow={now ? brisbane(now, { weekday: "long", day: "numeric", month: "long" }) : "Today"}
        title={greet}
        name={first}
        onBell={() => ctx.onTab("messages")}
        aside={<ProfileButton name={ctx.user.name} kind="staff" onClick={() => ctx.onTab("me")} />}
      >
        <p className="mt-2 text-body text-ink-500">
          {(ctx.user.staffRoles.length ? ctx.user.staffRoles : ["Administration"]).join(" · ")}
        </p>
      </AppLandingHeader>
      {/* On a phone both columns dissolve (contents) and `order` sets the reading order; on a
          tablet each is a column of its own. */}
      <AppPage className="gap-6! pt-0! @3xl:grid @3xl:grid-cols-[1.1fr_1fr] @3xl:items-start">
        <div className="contents @3xl:flex @3xl:min-w-0 @3xl:flex-col @3xl:gap-6">
          <AppHeroCard
            className="order-1"
            label="Today's briefing"
            icon="briefing"
            chip={
              <>
                <span className="size-1.5 animate-pulse rounded-full bg-on-accent motion-reduce:animate-none" />
                Live
              </>
            }
            footer={
              !agent.data ? (
                <div
                  aria-hidden="true"
                  className={cn("h-14 flex-1 rounded-control bg-on-accent/12", bone)}
                />
              ) : focus ? (
                <>
                  <span className="flex h-14 min-w-14 flex-none items-center justify-center rounded-control bg-surface px-2 text-app-title font-extrabold text-accent tabular-nums">
                    {focus.value}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 type-app-row">{focus.label}</span>
                    <span className="block text-caption opacity-85">{stateWord(focus)}</span>
                  </span>
                  {/* The arrow trails the word: it points onward, it doesn't label the action. */}
                  <HeroPillButton onClick={() => ctx.web(focus.label, focus.href)}>
                    Open<span className="sr-only"> {focus.label}</span>
                    <Glyph icon="next" size={16} weight="bold" className="-mr-1" />
                  </HeroPillButton>
                </>
              ) : undefined
            }
          >
            <p className="text-app-page leading-tight font-extrabold">{headline}</p>
          </AppHeroCard>

          <AppSection
            className="order-2"
            title="Today's figures"
            subtitle="Counted from live records. Tap a figure to act."
          >
            {!agent.data ? (
              <SkeletonList rows={6} />
            ) : (
              <AppList>
                {briefing.map((b) => {
                  const hot = b.value > 0 && b.tone !== "neutral";
                  return (
                    <AppRow
                      key={b.label}
                      icon={briefIcon[b.label] ?? "briefing"}
                      tone={!hot ? "ink" : b.tone === "over" ? "red" : "amber"}
                      title={b.label}
                      titleLines={2}
                      subtitle={stateWord(b)}
                      meta={
                        <span
                          className={cn(
                            "text-app-title font-extrabold tabular-nums",
                            !hot ? "text-ink-900" : b.tone === "over" ? "text-over" : "text-watch",
                          )}
                        >
                          {b.value}
                        </span>
                      }
                      onClick={() => ctx.web(b.label, b.href)}
                    />
                  );
                })}
              </AppList>
            )}
          </AppSection>

          <AppSection
            className="order-6"
            title={open.length ? `My tasks · ${open.length}` : "My tasks"}
            action={
              <CountPill onClick={() => ctx.web("Work and approvals", "/care/operations")}>
                All tasks
              </CountPill>
            }
          >
            {!tasks.data ? (
              <SkeletonList rows={2} />
            ) : open.length === 0 ? (
              <AppEmpty icon="task" title="No tasks waiting" compact>
                New tasks from rules and colleagues appear here.
              </AppEmpty>
            ) : (
              <AppList>
                {open.slice(0, 4).map((t) => {
                  const late = now > 0 && new Date(t.dueAt).getTime() < now;
                  const tone: BadgeTone = late
                    ? "red"
                    : t.priority === "Urgent" || t.priority === "High"
                      ? "amber"
                      : kindTone.task;
                  return (
                    <AppRow
                      key={t.id}
                      leading={<IconBadge icon="task" tone={tone} size={40} />}
                      title={t.title}
                      titleLines={2}
                      subtitle={`${t.participant ?? t.category} · due ${brisbane(t.dueAt, { weekday: "short", day: "numeric", month: "short" })}`}
                      trailing={late ? <Tag tone="over">Overdue</Tag> : undefined}
                      onClick={() => ctx.web(t.ref, `/care/operations/tasks/${t.id}`)}
                    />
                  );
                })}
              </AppList>
            )}
          </AppSection>
        </div>

        <div className="contents @3xl:flex @3xl:min-w-0 @3xl:flex-col @3xl:gap-6">
          <section aria-label="Quick actions" className="order-3">
            <AppList>
              <AppRow
                icon="newPatient"
                tone="accent"
                title="Book someone new"
                subtitle="A name and phone are enough"
                onClick={() => quickBook(ctx)}
              />
              <AppRow
                icon="book"
                tone={kindTone.visit}
                title="Booking agent"
                subtitle="Assign and book"
                onClick={() => ctx.setAskMode("booking")}
              />
            </AppList>
          </section>

          {ai && (
            <section data-ai-only aria-label="Medisense AI" className="order-4 flex flex-col gap-2">
              <h3 className="flex items-center gap-1.5 label-caps text-ink-500">
                <Glyph icon="ask" size={16} className="text-accent" />
                Medisense AI
              </h3>
              <AppList>
                <AppRow
                  icon="question"
                  tone="accent"
                  title="Ask Medisense"
                  subtitle="Plain English"
                  onClick={() => ctx.setAskMode("ask")}
                />
                <AppRow
                  icon="flow"
                  tone="orange"
                  title="Work agent"
                  subtitle="Proposals"
                  onClick={() => ctx.setAskMode("ops")}
                />
              </AppList>
            </section>
          )}

          <AppSection className="order-5" title="The practice today">
            {!o ? (
              <div aria-hidden="true" className={cn("h-56 rounded-card bg-sunken", bone)} />
            ) : (
              <AppCard>
                <div className="flex items-center gap-4">
                  <Ring
                    percent={capacity}
                    size={96}
                    stroke={9}
                    label={`Team capacity ${capacity}%`}
                  >
                    <span className="text-app-title font-extrabold text-ink-900">{capacity}%</span>
                    <span className="text-caption text-ink-500">capacity</span>
                  </Ring>
                  <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-3">
                    {(
                      [
                        ["Visits today", o.visits.today, "visit"],
                        ["Active", o.onboarding.active, "patients"],
                        ["To assign", o.onboarding.needsTherapist, "newPatient"],
                        ["Waiting", o.onboarding.waiting, "time"],
                      ] as const
                    ).map(([label, value, icon]) => (
                      <div key={label} className="min-w-0">
                        <p className="flex items-center gap-1 text-caption text-ink-500">
                          <Glyph icon={icon} size={14} /> {label}
                        </p>
                        <p className="text-app-title leading-tight font-extrabold text-ink-900 tabular-nums">
                          {value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-4 border-t border-border pt-4">
                  <p className="text-small font-bold text-ink-900">Visits booked this week</p>
                  <div
                    className="mt-2 grid grid-cols-5 items-end gap-2.5"
                    aria-label="Visits booked this week"
                  >
                    {week.map((d) => {
                      const today = d.day.slice(0, 10) === todayKey;
                      return (
                        <div key={d.day} className="flex flex-col items-center gap-1">
                          <span
                            className={cn(
                              "text-caption tabular-nums",
                              today ? "font-bold text-accent" : "font-semibold text-ink-700",
                            )}
                          >
                            {d.booked}
                          </span>
                          <div className="flex h-18 w-full items-end overflow-hidden rounded-control bg-sunken">
                            <div
                              className={cn(
                                "w-full rounded-control",
                                today ? "bg-accent-fill" : "bg-app-2/55",
                              )}
                              style={{ height: `${Math.max(8, (d.booked / peak) * 100)}%` }}
                            />
                          </div>
                          <span
                            className={cn(
                              "text-caption",
                              today ? "font-bold text-accent" : "text-ink-500",
                            )}
                          >
                            {brisbane(d.day, { weekday: "short", timeZone: "UTC" })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 rounded-control bg-sunken px-3 py-2.5 text-caption text-ink-700">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Glyph icon="clinical" size={14} className="text-ink-500" />
                    {o.team.therapists} clinicians · {o.team.activeClients} of {o.team.capacity}{" "}
                    places
                  </span>
                  {o.team.atRisk > 0 && <Tag tone="over">{o.team.atRisk} At Risk</Tag>}
                </div>
              </AppCard>
            )}
          </AppSection>
        </div>
      </AppPage>
    </>
  );
}

/* ------------------------------------------------------------------ schedule */

const statusTone: Partial<Record<ScheduleEventDto["status"], TagTone>> = {
  Held: "watch",
  Confirmed: "healthy",
  "In Progress": "available",
  Completed: "neutral",
  Cancelled: "over",
  "No-show": "over",
};

/** The timeline dot takes the visit's state, so the day reads at a glance. */
const statusDot: Partial<Record<ScheduleEventDto["status"], string>> = {
  Held: "bg-watch-dot",
  Confirmed: "bg-healthy-dot",
  "In Progress": "bg-available-dot",
  Completed: "bg-ink-400",
};

function ScheduleTab({ ctx }: { ctx: Ctx }) {
  const [from] = useState(() => {
    const today = dayKey(Date.now());
    return new Date(`${today}T00:00:00+10:00`).getTime();
  });
  const days = Array.from({ length: 7 }, (_, i) => from + i * DAY);
  const [day, setDay] = useState(from);
  const [who, setWho] = useState("");
  const r = useResource<{ board: ScheduleBoardDto }>(
    `/api/care/schedule?from=${new Date(from).toISOString()}&to=${new Date(from + 7 * DAY).toISOString()}`,
    (e) => e.type === "care",
  );
  const events = (r.data?.board.events ?? []).filter(
    (e) => !["Cancelled", "Rescheduled"].includes(e.status),
  );
  const clinicians = [...new Set(events.map((e) => e.therapist))].sort();
  const shown = events
    .filter((e) => dayKey(e.start) === dayKey(day))
    .filter((e) => !who || e.therapist === who)
    .sort((a, b) => a.start.localeCompare(b.start));
  const countOn = (d: number) => events.filter((e) => dayKey(e.start) === dayKey(d)).length;
  const video = shown.filter((e) => e.modality === "Telehealth").length;
  // A weekend or a quiet today opens on the next day that has visits, not an empty list.
  const firstBusy = r.data ? days.find((d) => countOn(d) > 0) : undefined;
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (moved || firstBusy === undefined) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, when the week first loads
    setMoved(true);
    if (countOn(from) === 0) setDay(firstBusy);
  }, [firstBusy, moved]); // eslint-disable-line react-hooks/exhaustive-deps
  const flagged = shown.filter((e) => e.flags.length > 0).length;

  return (
    <>
      <AppLargeTitle eyebrow="The whole team" title="Schedule">
        <div
          className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 @3xl:grid @3xl:grid-cols-7 @3xl:overflow-visible"
          role="group"
          aria-label="Choose a day"
        >
          {days.map((d) => {
            const on = day === d;
            const n = r.data ? countOn(d) : 0;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => setDay(d)}
                className={cn(
                  "flex h-19 w-13.5 flex-none cursor-pointer flex-col items-center justify-center gap-0.5 rounded-control shadow-lift transition-colors duration-140 active:scale-[0.98] @3xl:w-auto",
                  on ? "bg-accent-fill text-on-accent" : "bg-surface text-ink-900",
                )}
              >
                <span className="text-app-title leading-none font-extrabold">
                  {brisbane(d, { day: "numeric" })}
                </span>
                <span
                  className={cn("text-caption font-semibold", on ? "opacity-85" : "text-ink-500")}
                >
                  {brisbane(d, { weekday: "short" })}
                </span>
                <span
                  className={cn(
                    "mt-0.5 min-w-5 rounded-full px-1.5 text-caption leading-4 font-bold",
                    on ? "bg-on-accent/20" : n ? "bg-accent-tint text-accent" : "text-ink-400",
                  )}
                >
                  {r.data ? n : "·"}
                </span>
              </button>
            );
          })}
        </div>
      </AppLargeTitle>
      <AppPage className="gap-4! pt-0! @3xl:grid @3xl:grid-cols-[16rem_1fr] @3xl:items-start @3xl:gap-6!">
        <div className="flex min-w-0 flex-col gap-4 @3xl:sticky @3xl:top-4">
          <div
            className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 @3xl:order-last @3xl:mx-0 @3xl:flex-wrap @3xl:overflow-visible @3xl:px-0"
            role="group"
            aria-label="Clinician"
          >
            {["", ...clinicians].map((c) => (
              <button
                key={c || "all"}
                type="button"
                aria-pressed={who === c}
                onClick={() => setWho(c)}
                className={cn(
                  "flex h-11 flex-none cursor-pointer items-center gap-2 rounded-full border pr-4 text-small font-semibold transition-colors duration-140",
                  c ? "pl-1.5" : "pl-4",
                  who === c
                    ? "border-transparent bg-accent-fill text-on-accent"
                    : "border-border-strong bg-surface text-ink-700",
                )}
              >
                {c && <Avatar name={c} kind="staff" size={30} />}
                {c || "Everyone"}
              </button>
            ))}
          </div>
          {!r.data ? (
            <div className="@3xl:[&_.grid]:grid-cols-1">
              <SkeletonTiles />
            </div>
          ) : shown.length > 0 ? (
            <div className="@3xl:[&_ul]:grid-cols-1">
              <AppStatTiles
                tiles={[
                  { label: "Visits", value: shown.length, icon: "visit", tone: "blue" },
                  { label: "By video", value: video, icon: "video", tone: "violet" },
                  {
                    label: "Flagged",
                    value: flagged,
                    icon: "alert",
                    tone: flagged ? "amber" : "green",
                  },
                ]}
              />
            </div>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {!r.data ? (
            <SkeletonList rows={2} />
          ) : shown.length === 0 ? (
            <AppEmpty
              icon="visit"
              title="No visits this day"
              action={
                <AppButton size="sm" onClick={() => quickBook(ctx)}>
                  Book someone new
                </AppButton>
              }
            >
              Pick another day, or book a caller in.
            </AppEmpty>
          ) : (
            <ol className="relative flex flex-col gap-3 before:absolute before:top-4 before:bottom-4 before:left-16 before:w-0.5 before:rounded-full before:bg-border">
              {shown.map((e) => (
                <li key={e.id} className="relative flex items-stretch gap-3">
                  <span className="flex w-12 flex-none flex-col items-end pt-3.5">
                    <span className="text-small font-bold text-ink-900">
                      {timeOfDay(e.start).replace(/ (am|pm)$/, "")}
                    </span>
                    <span className="text-caption text-ink-500 uppercase">
                      {timeOfDay(e.start).slice(-2)}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative z-10 mt-5 size-3 flex-none rounded-full ring-4 ring-page",
                      statusDot[e.status] ?? "bg-ink-400",
                    )}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      ctx.open(
                        <VisitSheet
                          e={e}
                          marks={events
                            .filter((x) => x.clientId === e.clientId)
                            .map((x) => x.start)}
                          ctx={ctx}
                        />,
                      )
                    }
                    className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-card border border-border/60 bg-surface p-3 text-left shadow-lift transition-transform duration-140 active:scale-[0.98]"
                  >
                    <SquarePhoto name={e.patient} kind="patient" size={48} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate type-app-row text-ink-900">{e.patient}</span>
                      <span className="block truncate text-body text-ink-500">
                        {e.therapist} · {e.support}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <Tag tone={statusTone[e.status] ?? "neutral"}>{e.status}</Tag>
                        <span className="inline-flex items-center gap-1 text-caption font-semibold text-ink-500">
                          <Glyph icon={e.modality === "Telehealth" ? "video" : "home"} size={14} />
                          {e.modality === "Telehealth" ? "Video visit" : "Home visit"}
                        </span>
                      </span>
                      {e.flags.length > 0 && (
                        <span className="mt-1.5 flex min-w-0 items-center gap-1 text-caption font-semibold text-over">
                          <Glyph icon="alert" size={14} />
                          <span className="truncate">{e.flags[0]?.label}</span>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {/* Room for the last card to scroll clear of the corner action. */}
          <div aria-hidden="true" className="h-16" />
        </div>
      </AppPage>
      <CornerAction label="Book someone new" icon="newPatient" onClick={() => quickBook(ctx)} />
    </>
  );
}

/**
 * A picture of the days around a visit, as on the Patient visit screen. Decorative: the dots mark
 * this patient's other visits already loaded on the Schedule tab.
 */
function DayStrip({ iso, marks }: { iso: string; marks: string[] }) {
  const days = [-2, -1, 0, 1, 2, 3].map((k) => new Date(new Date(iso).getTime() + k * DAY));
  const key = (d: Date) => dayKey(d.getTime());
  const visitDays = new Set(marks.map((m) => dayKey(m)));
  return (
    <div aria-hidden="true" className="grid grid-cols-6 gap-2 pb-1">
      {days.map((d, k) => {
        const on = k === 2;
        const has = !on && visitDays.has(key(d));
        return (
          <span
            key={k}
            className={cn(
              "flex h-17 min-w-0 flex-col items-center justify-center gap-0.5 rounded-control shadow-lift",
              on ? "bg-accent-fill text-on-accent" : "bg-surface text-ink-900",
              !on && !has && "opacity-45",
            )}
          >
            <b className="text-app-title leading-none font-extrabold">
              {brisbane(d.getTime(), { day: "numeric" })}
            </b>
            <span className={cn("text-caption font-semibold", on ? "opacity-85" : "text-ink-500")}>
              {brisbane(d.getTime(), { weekday: "short" })}
            </span>
            {has && <i className="mt-0.5 size-1.5 rounded-full bg-app-2" />}
          </span>
        );
      })}
    </div>
  );
}

function VisitSheet({ e, marks, ctx }: { e: ScheduleEventDto; marks: string[]; ctx: Ctx }) {
  const rows: [string, ReactNode][] = [
    [
      "When",
      `${brisbane(e.start, { weekday: "short", day: "numeric", month: "short" })}, ${timeOfDay(e.start)} to ${timeOfDay(e.end)}`,
    ],
    ["Clinician", `${e.therapist} · ${e.discipline}`],
    ["Service", e.support],
    ["Where", e.modality === "Telehealth" ? "Video visit" : e.location],
    ["Confirmation", e.confirmation],
    [
      "Reference",
      <span key="ref" className="font-mono">
        {e.ref}
      </span>,
    ],
  ];
  return (
    <AppSheet
      size="large"
      title={e.patient}
      onClose={ctx.close}
      footer={
        <AppButton variant="primary" full onClick={() => ctx.web("Scheduling", "/care/schedule")}>
          Open in scheduling
        </AppButton>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <SquarePhoto name={e.patient} kind="patient" size={80} />
          <div className="min-w-0">
            <p className="truncate type-app-title text-ink-900">{e.patient}</p>
            <p className="text-body text-ink-500">
              {timeOfDay(e.start)} · {e.modality === "Telehealth" ? "Video visit" : "Home visit"}
            </p>
            <div className="mt-2">
              <Tag tone={statusTone[e.status] ?? "neutral"}>{e.status}</Tag>
            </div>
          </div>
        </div>
        <DayStrip iso={e.start} marks={marks} />
        <AppFacts rows={rows} />
        {e.flags.map((f) => (
          <p
            key={f.label}
            className="flex items-start gap-2 rounded-card border border-over bg-over-bg px-4 py-3 text-body text-over"
          >
            <Glyph icon="alert" size={20} className="mt-px" />
            <span className="min-w-0">{f.label}</span>
          </p>
        ))}
        <AppList>
          <AppRow
            icon="patients"
            tone="blue"
            title="Open patient record"
            onClick={() => ctx.web(e.patient, `/care/${e.clientId}`)}
          />
        </AppList>
      </div>
    </AppSheet>
  );
}

/* ------------------------------------------------------------------ ask */

const ASK_SUGGESTIONS = [
  "Which referrals need attention today?",
  "Who is at risk of being overloaded?",
  "Which visits are not confirmed this week?",
];
const OPS_SUGGESTIONS = [
  "Which referrals need attention?",
  "Who should take the next waiting patient?",
  "Which invoices are overdue?",
];

function AskTab({
  mode: picked,
  onMode,
  ctx,
}: {
  mode: AskMode;
  onMode: (m: AskMode) => void;
  ctx: Ctx;
}) {
  const ai = useAiEnabled();
  // Booking is guided steps and stays; the two question modes go with the switch.
  const mode = ai ? picked : "booking";
  return (
    <>
      {/* With AI on, the eyebrow carries the tab's one AI mark. */}
      <div className="@3xl:mx-auto @3xl:w-full @3xl:max-w-2xl">
        <AppLargeTitle
          eyebrow={
            ai ? (
              <>
                <Glyph icon="ask" size={14} className="text-accent" />
                Medisense AI
              </>
            ) : (
              "Medisense"
            )
          }
          title={ai ? "Ask AI" : "Booking"}
        >
          <div
            data-ai-only
            data-app-seg
            role="tablist"
            aria-label="Assistant"
            className="mt-4 grid h-12 grid-cols-3 rounded-full bg-sunken p-1"
          >
            {(
              [
                ["ask", "Ask", "Ask", "question"],
                ["ops", "Operations", "Work agent", "flow"],
                ["booking", "Booking", "Booking agent", "book"],
              ] as const
            ).map(([id, label, name, icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-label={name}
                aria-selected={mode === id}
                onClick={() => onMode(id)}
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-1 text-small font-semibold whitespace-nowrap transition-colors duration-140",
                  mode === id && "bg-accent-fill text-on-accent",
                )}
              >
                <Glyph icon={icon} size={16} />
                {label}
              </button>
            ))}
          </div>
        </AppLargeTitle>
      </div>
      <div
        data-admin-ask
        className="flex flex-col gap-4 px-4 pb-6 @3xl:mx-auto @3xl:w-full @3xl:max-w-2xl"
      >
        {mode === "booking" ? (
          <div data-admin-booking>
            <BookingAgent compact dock />
          </div>
        ) : mode === "ops" ? (
          <OpsChat />
        ) : (
          <AskChat ctx={ctx} />
        )}
      </div>
    </>
  );
}

/**
 * The message box, pinned to the bottom of the screen just above the tab bar, as in chat apps.
 * Starter questions sit right above it until the conversation begins.
 */
function Composer({
  busy,
  placeholder,
  onSend,
  suggestions,
}: {
  busy: boolean;
  placeholder: string;
  onSend: (q: string) => void;
  suggestions: string[];
}) {
  const [text, setText] = useState("");
  return (
    <div
      data-admin-composer
      className="absolute inset-x-0 bottom-18 z-20 bg-page px-4 pt-3 pb-2 md:bottom-21"
    >
      {suggestions.length > 0 && (
        <div className="no-scrollbar -mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4">
          {suggestions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => onSend(q)}
              className="flex-none cursor-pointer rounded-full border border-border-strong bg-surface px-3 py-1.5 text-caption font-semibold whitespace-nowrap text-ink-700 hover:border-accent-fill hover:text-accent disabled:opacity-60"
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || busy) return;
          onSend(text.trim());
          setText("");
        }}
        className="flex items-center gap-2 rounded-full bg-surface p-1.5 pl-5 shadow-lift focus-within:outline-2 focus-within:outline-accent"
      >
        <input
          aria-label="Message"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          className="h-10 min-w-0 flex-1 bg-transparent text-app-body text-ink-900 outline-none placeholder:text-ink-500 focus-visible:shadow-none"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={!text.trim() || busy}
          className="flex size-10 flex-none cursor-pointer items-center justify-center rounded-full bg-accent-fill text-on-accent transition-transform duration-140 active:scale-95 disabled:opacity-40"
        >
          <Glyph icon="send" size={18} />
        </button>
      </form>
      <p className="mt-1.5 text-center text-caption text-ink-500">
        AI can make mistakes. Check before acting.
      </p>
    </div>
  );
}

/** The welcome before a conversation: what this assistant does, and questions to start with. */
function AskIntro({
  icon,
  tone,
  title,
  text,
  suggestions,
  onPick,
}: {
  icon: IconRef;
  tone: BadgeTone;
  title: string;
  text: string;
  suggestions: string[];
  onPick: (q: string) => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <AppCard>
        <div className="flex items-start gap-3">
          <IconBadge icon={icon} tone={tone} size={44} />
          <div className="min-w-0 flex-1">
            <p className="type-app-row text-ink-900">{title}</p>
            <p className="mt-1 text-body text-ink-700">{text}</p>
          </div>
        </div>
      </AppCard>
      <AppSection title="Try asking">
        <AppList>
          {suggestions.map((q) => (
            <AppRow
              key={q}
              icon="question"
              tone="accent"
              title={q}
              titleLines={2}
              trailing={<Glyph icon="next" size={16} className="text-ink-400" />}
              onClick={() => onPick(q)}
            />
          ))}
        </AppList>
      </AppSection>
    </div>
  );
}

/** Keeps the newest message in view, as chat apps do. */
function useScrollToEnd(dep: unknown) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [dep]);
  return end;
}

function Thinking({ label }: { label: string }) {
  return (
    <div role="status" className="rounded-card border border-dashed border-draft-rule bg-draft p-4">
      <span className={cn("block h-3 w-3/5 rounded-tag bg-sunken", bone)} />
      <span className={cn("mt-2 block h-3 w-full rounded-tag bg-sunken", bone)} />
      <span className="mt-2 block text-caption text-ink-500">{label}</span>
    </div>
  );
}

const myBubble =
  "ml-10 self-end rounded-card rounded-br-sm bg-accent-fill px-4 py-2.5 text-body font-semibold text-on-accent";

function AskChat({ ctx }: { ctx: Ctx }) {
  const [turns, setTurns] = useState<{ q: string; a: Answer | null }[]>([]);
  const busy = turns.some((t) => !t.a);
  const end = useScrollToEnd(turns);
  async function send(q: string) {
    setTurns((t) => [...t, { q, a: null }]);
    const r = await resolveQuestion(q);
    setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a: r.answer } : x)));
  }
  return (
    <>
      {turns.length === 0 && (
        <AskIntro
          icon="question"
          tone="accent"
          title="Ask in your own words"
          text="Answers come from your Medisense records, with a link to where you act."
          suggestions={ASK_SUGGESTIONS}
          onPick={(q) => void send(q)}
        />
      )}
      <div aria-live="polite" className="flex flex-col gap-4">
        {turns.map((t, i) => (
          <div key={i} className="flex flex-col gap-2">
            <p className={myBubble}>{t.q}</p>
            {!t.a ? (
              <Thinking label="Reading your records…" />
            ) : (
              <article data-admin-answer className="rounded-card bg-surface p-4 shadow-lift">
                <p className="flex items-center gap-1 text-caption font-bold text-accent">
                  <Glyph icon="ask" size={14} />
                  Medisense AI
                </p>
                <h3 className="mt-1 type-app-row text-ink-900">{t.a.title}</h3>
                <p className="mt-1 text-body text-ink-700">{t.a.intro}</p>
                {t.a.items.length > 0 && (
                  <ol className="mt-2 flex flex-col gap-1">
                    {t.a.items.slice(0, 6).map((it, n) => (
                      <li key={`${n}-${it.label}`}>
                        <button
                          type="button"
                          disabled={!it.href}
                          onClick={() => it.href && ctx.web(it.label, it.href)}
                          className="flex w-full items-start gap-3 rounded-control px-1.5 py-2 text-left enabled:cursor-pointer enabled:hover:bg-sunken"
                        >
                          <span className="flex size-6 flex-none items-center justify-center rounded-full bg-accent-tint text-caption font-bold text-accent">
                            {n + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-body font-semibold text-ink-900">
                              {it.label}
                            </span>
                            {it.detail && (
                              <span className="block text-small text-ink-500">{it.detail}</span>
                            )}
                          </span>
                          {it.href && <Glyph icon="next" size={16} className="mt-1 text-accent" />}
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
                <p className="mt-3 border-t border-border pt-3 text-caption text-ink-500">
                  AI answer. Check before acting; a person makes every decision.
                </p>
              </article>
            )}
          </div>
        ))}
      </div>
      <div ref={end} aria-hidden="true" className="h-40" />
      <Composer
        busy={busy}
        placeholder="Ask about patients, the team, visits…"
        onSend={(q) => void send(q)}
        suggestions={[]}
      />
    </>
  );
}

function OpsChat() {
  const [turns, setTurns] = useState<{ q: string; reply: AgentReply | null; failed: boolean }[]>(
    [],
  );
  const busy = turns.some((t) => !t.reply && !t.failed);
  const end = useScrollToEnd(turns);
  async function send(q: string) {
    setTurns((t) => [...t, { q, reply: null, failed: false }]);
    const out = await agentCall<{ reply: AgentReply }>("/api/agent", { type: "ask", text: q });
    setTurns((t) =>
      t.map((x, i) => (i === t.length - 1 ? { ...x, reply: out?.reply ?? null, failed: !out } : x)),
    );
  }
  return (
    <>
      {turns.length === 0 && (
        <AskIntro
          icon="flow"
          tone="orange"
          title="The work agent"
          text="It reads live records and proposes changes. Nothing happens until you confirm."
          suggestions={OPS_SUGGESTIONS}
          onPick={(q) => void send(q)}
        />
      )}
      <div aria-live="polite" className="flex flex-col gap-4">
        {turns.map((t, i) => (
          <div key={i} className="flex flex-col gap-2">
            <p className={myBubble}>{t.q}</p>
            {t.reply ? (
              <AgentAnswer reply={t.reply} endpoint="/api/agent" />
            ) : t.failed ? (
              <p className="rounded-card bg-over-bg px-4 py-3 text-body text-over">
                The agent couldn&apos;t answer that. Try again.
              </p>
            ) : (
              <Thinking label="Checking live records…" />
            )}
          </div>
        ))}
      </div>
      <div ref={end} aria-hidden="true" className="h-40" />
      <Composer
        busy={busy}
        placeholder="Ask the work agent…"
        onSend={(q) => void send(q)}
        suggestions={[]}
      />
    </>
  );
}

/* ------------------------------------------------------------------ work */

/* One colour and icon per portal group. The live group names come first; the older names stay. */
const sectionTone: Record<string, BadgeTone> = {
  Home: "accent",
  Care: "blue",
  "Sessions and notes": "teal",
  "Finance and HR": "green",
  Reports: "orange",
  Settings: "indigo",
  Patients: "blue",
  Therapists: "teal",
  Scheduling: "violet",
  Finance: "green",
  "Operations and AI": "orange",
  Administration: "indigo",
  Apps: "ink",
  Account: "ink",
};

const sectionIcon: Record<string, IconRef> = {
  Home: "home",
  Care: "patients",
  "Sessions and notes": "note",
  "Finance and HR": "wallet",
  Reports: "chart",
  Settings: "shield",
  Patients: "patients",
  Therapists: "clinical",
  Scheduling: "visit",
  Finance: "wallet",
  "Operations and AI": "flow",
  Administration: "shield",
  Apps: "work",
  Account: "me",
};

/* ------------------------------------------------------------------ messages */

type Who = "all" | ConversationDto["group"];

function MessagesTab({ ctx }: { ctx: Ctx }) {
  const chats = useConversations();
  const [who, setWho] = useState<Who>("all");
  const all = chats.data?.conversations;
  const shown = all?.filter((c) => who === "all" || c.group === who);
  const unread = (all ?? []).reduce((s, c) => s + c.unread, 0);
  const newMessage = () =>
    ctx.open(
      <AppSheet size="large" title="New message" onClose={ctx.close}>
        <div data-admin-people>
          <PeoplePicker
            onOpen={(id) => {
              chats.reload();
              ctx.chat(id);
            }}
          />
        </div>
      </AppSheet>,
    );
  return (
    <>
      <AppLargeTitle eyebrow="Messages" title="Your team and patients">
        <p className="mt-2 text-body text-ink-500">
          {all ? `${all.length} conversation${all.length === 1 ? "" : "s"}` : "Loading…"}
          {unread > 0 && <span className="font-semibold text-over"> · {unread} unread</span>}
        </p>
      </AppLargeTitle>
      <AppPage className="gap-4! pt-0! @3xl:mx-auto @3xl:w-full @3xl:max-w-2xl">
        <AppSegmented
          label="Who"
          value={who}
          onChange={setWho}
          items={[
            { id: "all", label: "All" },
            { id: "Office staff", label: "Staff" },
            { id: "Clinicians", label: "Clinicians" },
            { id: "Patients", label: "Patients" },
          ]}
        />
        <AppCard className="overflow-hidden p-0!">
          <div data-admin-chats>
            <ConversationList
              conversations={shown}
              error={chats.error}
              loading={chats.loading}
              onRetry={chats.reload}
              selected={null}
              onSelect={ctx.chat}
              emptyText={
                who === "all"
                  ? "Tap the new message button to chat with anyone in the practice."
                  : "No chats with this group yet."
              }
            />
          </div>
        </AppCard>
        {/* Room for the list to scroll clear of the corner action. */}
        <div aria-hidden="true" className="h-16" />
      </AppPage>
      <CornerAction label="New message" icon="add" onClick={newMessage} />
    </>
  );
}

function WorkTab({ ctx }: { ctx: Ctx }) {
  const [query, setQuery] = useState("");
  const all = navigationFor("Admin", pageAccessFor(ctx.user)).filter(
    (g) => g.live && g.group !== "Account" && g.group !== "Apps",
  );
  const count = all.reduce((n, g) => n + g.items.length, 0);
  const q = query.trim().toLowerCase();
  const sections = all
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => !q || `${g.group} ${i.label}`.toLowerCase().includes(q)),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      <AppLargeTitle eyebrow="Everything in the portal" title="Work">
        <p className="mt-2 flex items-center gap-1.5 text-small text-ink-500">
          <Glyph icon="shield" size={16} className="text-accent" />
          {count} sections open to {ctx.user.staffRoles.join(", ") || "your role"}
        </p>
        <label className="mt-4 flex h-12 items-center gap-2 rounded-full border border-border/60 bg-surface pr-2 pl-4 shadow-lift focus-within:outline-2 focus-within:outline-accent">
          <Glyph icon="search" size={20} className="text-ink-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Find a section"
            placeholder="Find a section, like billing"
            className="h-full min-w-0 flex-1 bg-transparent text-app-body text-ink-900 outline-none placeholder:text-ink-500 focus-visible:shadow-none"
          />
        </label>
      </AppLargeTitle>
      <AppPage className="gap-6! pt-0! @3xl:grid @3xl:grid-cols-2 @3xl:items-start">
        {!q && (
          <AppList className="@3xl:col-span-2">
            <AppRow
              icon="newPatient"
              tone="accent"
              title="Book someone new"
              subtitle="A name and phone are enough"
              onClick={() => quickBook(ctx)}
            />
          </AppList>
        )}
        {sections.length === 0 && (
          <AppEmpty icon="search" title="No section matches" compact className="@3xl:col-span-2">
            Try another word, or clear the search.
          </AppEmpty>
        )}
        {sections.map((g) => (
          <AppSection
            key={g.group}
            title={g.group}
            action={<CountPill>{g.items.length}</CountPill>}
          >
            <AppList>
              {g.items.map((it) => (
                <AppRow
                  key={it.href}
                  leading={
                    <IconBadge icon={it.icon} tone={sectionTone[g.group] ?? "blue"} size={40} />
                  }
                  title={it.label}
                  onClick={() => ctx.web(it.label, it.href)}
                />
              ))}
            </AppList>
          </AppSection>
        ))}
      </AppPage>
    </>
  );
}

/* ------------------------------------------------------------------ me */

function MeTab({ ctx, onSignedOut }: { ctx: Ctx; onSignedOut: () => void }) {
  const sections = navigationFor("Admin", pageAccessFor(ctx.user)).filter(
    (g) => g.live && g.group !== "Account",
  );
  const pages = sections.reduce((n, g) => n + g.items.length, 0);
  const superAdmin = ctx.user.staffRoles.includes("Super Admin");
  return (
    // On a phone the left column dissolves (contents) so "What you can open" sits between the
    // profile and the links; on a tablet it is a sticky column of its own.
    <AppPage className="gap-5! pt-3! @3xl:grid @3xl:grid-cols-[20rem_1fr] @3xl:items-start @3xl:gap-6!">
      <div className="contents @3xl:sticky @3xl:top-4 @3xl:flex @3xl:flex-col @3xl:gap-5">
        <section className="order-1 rounded-card border border-border/60 bg-surface p-4 shadow-lift">
          <div className="flex items-center gap-4">
            <Avatar
              name={ctx.user.name}
              size={76}
              kind="staff"
              className="ring-4 ring-accent-tint"
            />
            <div className="min-w-0">
              <p className="truncate type-app-title text-ink-900">{ctx.user.name}</p>
              <p className="truncate text-body text-ink-500">{ctx.user.email}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {ctx.user.staffRoles.map((r) => (
              <span
                key={r}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-accent-tint px-3 text-small font-semibold text-accent"
              >
                {r === "Super Admin" && <Glyph icon="shield" size={14} />}
                {r}
              </span>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
            <div>
              <p className="text-app-title font-extrabold text-ink-900">{sections.length}</p>
              <p className="mt-0.5 text-small text-ink-500">Sections you can open</p>
            </div>
            <div>
              <p className="text-app-title font-extrabold text-ink-900">{pages}</p>
              <p className="mt-0.5 text-small text-ink-500">Pages in your menu</p>
            </div>
          </div>
        </section>
        <AppList className="order-3">
          <AppRow
            icon="me"
            tone="blue"
            title="My profile and appearance"
            onClick={() => ctx.web("My profile and appearance", "/profile")}
          />
          {superAdmin && (
            <AppRow
              icon="shield"
              tone="indigo"
              title="User control"
              onClick={() => ctx.web("User control", "/care/users")}
            />
          )}
        </AppList>
        <button
          type="button"
          onClick={async () => {
            await signOut();
            onSignedOut();
          }}
          className="order-4 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-app-body font-semibold text-over hover:bg-over-bg active:scale-[0.98]"
        >
          <Glyph icon="signOut" size={20} />
          Sign out
        </button>
      </div>
      <AppSection title="What you can open" className="order-2 @3xl:col-start-2 @3xl:row-start-1">
        <AppList>
          {sections.map((g) => (
            <AppRow
              key={g.group}
              leading={
                <IconBadge
                  icon={sectionIcon[g.group] ?? "work"}
                  tone={sectionTone[g.group] ?? "blue"}
                  size={40}
                />
              }
              title={g.group}
              meta={
                <span className="rounded-full bg-sunken px-2.5 py-0.5 text-caption font-bold text-ink-700">
                  {g.items.length}
                </span>
              }
            />
          ))}
        </AppList>
        <p className="text-small text-ink-500">
          Menus follow your responsibilities.{" "}
          {superAdmin
            ? "You manage everyone's in User control."
            : "A Super Admin changes them in User control."}
        </p>
      </AppSection>
    </AppPage>
  );
}
