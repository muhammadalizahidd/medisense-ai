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
import { BrandMark, PhoneFrame } from "@/features/mobile/phone-frame";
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
  AppRecordHeader,
  AppRow,
  AppScreen,
  AppSearchField,
  AppSection,
  AppSegmented,
  AppSheet,
  AppStatTiles,
  AppWebView,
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
  SkeletonTiles,
  type AppTab,
  type BadgeTone,
} from "@/features/mobile/ui";
import { cn } from "@/lib/cn";
import { declineReasons } from "@/lib/live/catalogue";
import { api, signOut, useNow, useResource, useSession } from "@/lib/live/client";
import type { TaskRow } from "@/lib/live/coord";
import { shortDate, timeOfDay } from "@/lib/live/time";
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
        <AppPage className="gap-3!">
          <SkeletonHero />
          <SkeletonList rows={3} />
        </AppPage>
      </PhoneFrame>
    );
  }

  if (!signedIn) {
    return (
      <PhoneFrame {...frame} kind="therapist" tabs={tabs} active="today" onTab={() => undefined}>
        <p className="flex items-center gap-2 px-4 pt-3 text-app-brand font-bold tracking-tight text-ink-900">
          <BrandMark />
          Medisense
        </p>
        <AppLargeTitle title="Therapist sign-in" />
        <AppPage className="gap-4!">
          {user && (
            <p className="rounded-control bg-watch-bg px-3 py-2 text-body text-watch">
              You&apos;re signed in as {user.role === "client" ? "a patient" : "staff"}. Sign in
              with a therapist account to use this app.
            </p>
          )}
          <AppCard>
            <SignInForm staffOnly onSignedIn={() => reload()} />
          </AppCard>
          <QuickSignIn accounts={demoAccounts} onSignedIn={() => setTab("today")} />
        </AppPage>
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
            node: (
              <AppRow
                icon="inbox"
                tone={kindTone.alert}
                title="Patient updates to review"
                titleLines={2}
                subtitle={inbox.summary}
                status={<Tag tone="over">{inbox.total}</Tag>}
                trailing={false}
                onClick={inbox.open}
              />
            ),
          },
        ]
      : []),
    ...notes.map((v) => ({
      key: `note-${v.id}`,
      node: (
        <AppRow
          leading={<Avatar name={v.clientName} size={40} kind="patient" />}
          title={v.clientName}
          subtitle={shortDate(v.start)}
          status={<Tag tone="over">Note due</Tag>}
          trailing={false}
          onClick={() => ctx.open(<NoteScreen visit={v} ctx={ctx} />)}
        />
      ),
    })),
    ...(d?.toRecord ?? []).map((v) => ({
      key: `record-${v.id}`,
      node: (
        <AppRow
          leading={<Avatar name={v.clientName} size={40} kind="patient" />}
          title={v.clientName}
          subtitle={shortDate(v.start)}
          status={<Tag tone="watch">Did it happen?</Tag>}
          trailing={false}
          onClick={() => ctx.open(<VisitScreen visit={v} ctx={ctx} />)}
        />
      ),
    })),
    ...(d?.requests ?? []).map((r) => ({
      key: `request-${r.id}`,
      node: (
        <AppRow
          leading={<Avatar name={r.clientName} size={40} kind="patient" />}
          title={r.clientName}
          subtitle={`${r.support} · ${r.suburb}`}
          status={<Tag tone="outline">Reply</Tag>}
          trailing={false}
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
        {rowsOf(waiting)}
      </AppScreen>,
    );
  const book = () =>
    ctx.open(
      <AppSheet size="large" title="Booking agent" onClose={ctx.close}>
        <BookingAgent compact />
      </AppSheet>,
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
          <div className="flex flex-col gap-3">
            <SkeletonHero />
            <SkeletonTiles />
            <SkeletonList rows={3} />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3">
              {next ? (
                <NextVisitHero visit={next} now={now} ctx={ctx} />
              ) : (
                <AppCard>
                  <p className="flex items-center gap-3 text-app-body font-semibold text-ink-900">
                    <IconBadge icon="done" tone="green" size={40} />
                    {todays.length ? "All of today's visits are done" : "No visits today"}
                  </p>
                </AppCard>
              )}
              <AppStatTiles
                tiles={[
                  {
                    label: "Visits done",
                    value: `${doneToday}/${todays.length}`,
                    icon: "confirmed",
                    tone: kindTone.visit,
                    onClick: () => onTab("schedule"),
                  },
                  {
                    label: "Notes to write",
                    value: notes.length,
                    icon: "note",
                    tone: kindTone.referral,
                    onClick: notes.length ? seeWaiting : undefined,
                  },
                  {
                    label: overdue ? `Tasks, ${overdue} late` : "Open tasks",
                    value: myTasks.length,
                    icon: "task",
                    tone: overdue ? "amber" : kindTone.task,
                    onClick: () => onTab("tasks"),
                  },
                ]}
              />
            </div>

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

            <AppSection title="Today" action={<SeeAll onClick={() => onTab("schedule")} />}>
              {todays.length === 0 ? (
                <AppEmpty icon="confirmed" title="No visits today" compact>
                  Your next visits are on your schedule.
                </AppEmpty>
              ) : (
                <VisitList visits={todays} ctx={ctx} />
              )}
            </AppSection>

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
          </>
        )}
      </AppPage>
    </>
  );
}

type Waiting = { key: string; node: ReactNode };

const NEEDS_SHOWN = 5;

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
          <HeroPillButton onClick={() => ctx.open(<VisitScreen visit={visit} ctx={ctx} />)}>
            {visit.checkIn ? "Continue" : "Briefing"}
          </HeroPillButton>
        </>
      }
    >
      <div className="flex items-center gap-3">
        <Avatar
          name={visit.clientName}
          size={56}
          kind="patient"
          className="ring-2 ring-on-accent/30"
        />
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
                <span className="block text-body font-semibold whitespace-nowrap text-ink-900">
                  {timeOfDay(v.start)}
                </span>
                <span className="block text-small whitespace-nowrap text-ink-500">
                  {timeOfDay(v.end)}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={cn("w-1 flex-none rounded-full", statusBar[tag.tone] ?? "bg-accent")}
              />
              <Avatar name={v.clientName} size={40} kind="patient" className="self-center" />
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
          className="w-full"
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
      <div className="flex flex-col gap-2">
        <Button variant="primary" className="w-full" onClick={() => setStep("checkin")}>
          <Glyph icon="location" size={18} /> I&apos;ve arrived: check in
        </Button>
        {past && (
          <Button
            variant="danger"
            className="w-full"
            loading={busy}
            onClick={() =>
              run("Recorded as did not attend", `/api/visits/${visit.id}/outcome`, {
                outcome: "no-show",
              })
            }
          >
            They didn&apos;t attend
          </Button>
        )}
      </div>
    ) : (
      <Button
        variant="primary"
        className="w-full"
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

  return (
    <AppScreen
      title={visit.clientName}
      onClose={ctx.close}
      footer={footer}
      header={
        <AppRecordHeader
          avatar={<Avatar name={visit.clientName} size={64} kind="patient" />}
          name={visit.clientName}
          meta={`${visit.discipline} · ${shortDate(visit.start)}, ${timeOfDay(visit.start)} to ${timeOfDay(visit.end)}`}
          status={<Tag tone={visitTag(visit).tone}>{visitTag(visit).label}</Tag>}
        />
      }
    >
      {visit.checkIn && visit.status === "booked" && (
        <p className="rounded-control bg-available-bg px-3 py-2 text-app-body text-available">
          Checked in at {timeOfDay(visit.checkIn.at)} with {visit.checkIn.attendees}.
        </p>
      )}
      {step === "checkin" && !visit.checkIn ? (
        <div className="flex flex-col gap-3">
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
          <label className="flex items-start gap-2.5 rounded-control border border-border p-3 text-app-body">
            <input
              type="checkbox"
              checked={safe}
              onChange={(e) => setSafe(e.target.checked)}
              className="mt-0.5 size-4 accent-(--color-accent-fill)"
            />
            <span>
              <span className="block font-semibold text-ink-900">It&apos;s safe to start</span>
              <span className="text-ink-500">
                If not, don&apos;t check in: leave and call the office.
              </span>
            </span>
          </label>
          <Text label="Anything to note on arrival (optional)" value={notes} onChange={setNotes} />
        </div>
      ) : !b ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="flex flex-col gap-3">
          {b.precautions && (
            <div className="rounded-control border border-over bg-over-bg p-4 text-app-body text-over">
              <p className="flex items-center gap-1.5 font-semibold">
                <Glyph icon="alert" size={18} /> Precaution
              </p>
              <p className="mt-1 text-ink-900">{b.precautions}</p>
            </div>
          )}
          {visit.status === "booked" && (
            <VisitCheckin clientId={visit.clientId} appointmentId={visit.id} />
          )}
          {visit.modality === "Telehealth" && visit.status === "booked" && (
            <button
              type="button"
              onClick={() =>
                ctx.open(
                  <AppWebView
                    title={`Video call · ${visit.clientName}`}
                    href={`/telehealth/room/${visit.id}`}
                    onClose={ctx.close}
                  />,
                )
              }
              className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent-fill text-app-body font-semibold text-on-accent"
            >
              <Glyph icon="video" size={18} /> Start video call
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <a
              href={b.phone ? `tel:${b.phone.replace(/\s/g, "")}` : undefined}
              className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-border-strong bg-surface text-app-body font-semibold text-ink-900 hover:bg-sunken hover:no-underline"
            >
              <Glyph icon="phone" size={18} /> Call
            </a>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.suburb} QLD`)}`}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-border-strong bg-surface text-app-body font-semibold text-ink-900 hover:bg-sunken hover:no-underline"
            >
              <Glyph icon="location" size={18} /> Directions
            </a>
          </div>
          <AppFacts
            rows={[
              ["Where", `${b.location} · ${b.suburb}`],
              ["Service", b.service],
              ["Consent", b.consent ? "Recorded" : "Not yet recorded"],
            ]}
          />
          {b.lastVisit && (
            <div className="rounded-card bg-sunken p-4 text-app-body">
              <p className="text-small text-ink-500">Last visit · {shortDate(b.lastVisit.at)}</p>
              <p className="mt-1 text-ink-900">
                {b.lastVisit.plan || b.lastVisit.summary || "No plan recorded."}
              </p>
            </div>
          )}
          {b.plan && b.plan.goals.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-2 type-app-row text-ink-900">
                <Glyph icon="goal" size={18} className="text-accent" /> Goals ({b.plan.status})
              </p>
              <ul className="flex flex-col gap-1.5">
                {b.plan.goals.slice(0, 3).map((g) => (
                  <li
                    key={g.id}
                    className="rounded-control border border-border bg-surface p-3 text-app-body"
                  >
                    <p className="text-ink-900">{g.description}</p>
                    <p className="text-small text-ink-500">
                      Now {g.current || "not measured"} · target {g.target}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {visit.status === "completed" && !visit.note?.signedAt && (
            <Button
              className="w-full"
              onClick={() => ctx.open(<NoteScreen visit={visit} ctx={ctx} />)}
            >
              <Glyph icon="note" size={18} /> Write the note
            </Button>
          )}
        </div>
      )}
    </AppScreen>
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
              className="w-full"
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
            className="w-full"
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
            className="w-full"
            loading={busy === "draft"}
            disabled={rough.trim().length < 15}
            onClick={makeDraft}
          >
            <AiIcon className="size-4" /> Draft the note with AI
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3">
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
          <p aria-hidden="true" className="text-small font-semibold text-ink-700">
            {listening ? "Stop" : "Dictate"}
          </p>
        </div>
        <label className="flex flex-col gap-2">
          <span className="text-small font-semibold text-ink-700">Your rough notes</span>
          <textarea
            data-no-assist=""
            value={rough}
            onChange={(e) => setRough(e.target.value)}
            rows={draft ? 2 : 6}
            placeholder="What happened, what you saw, what's next. AI turns it into a SOAP draft; you check and sign."
            className="w-full rounded-control border border-border-strong bg-surface px-3 py-3 text-app-body"
          />
        </label>
      </div>
      {busy === "draft" && (
        <div
          role="status"
          aria-label="Drafting"
          className="flex flex-col gap-2 rounded-card p-3 surface-draft"
        >
          <span className="ai-shimmer h-3 w-11/12 rounded-tag" />
          <span className="ai-shimmer h-3 w-8/12 rounded-tag" />
          <span className="ai-shimmer h-3 w-10/12 rounded-tag" />
        </div>
      )}
      {draft && (
        <div className="flex flex-col gap-3 rounded-card p-4 surface-draft">
          <div className="flex items-center justify-between">
            <AiChip>AI draft, needs your approval</AiChip>
            <button
              data-ai-only
              type="button"
              onClick={makeDraft}
              className="min-h-11 cursor-pointer text-small font-semibold text-accent"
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
            <div data-ai-only className="rounded-control bg-watch-bg p-2.5 text-caption text-watch">
              <p className="font-semibold">Not in your notes</p>
              <ul className="mt-1 list-disc pl-4 text-ink-700">
                {missing.slice(0, 4).map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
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
          <Button
            variant="danger"
            className="w-full"
            loading={busy}
            onClick={() =>
              reply({ decision: "decline", reason }, "Declined; the team will find someone else")
            }
          >
            Decline request
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => setDeclining(true)}>Decline</Button>
            <Button
              variant="primary"
              loading={busy}
              onClick={() =>
                reply({ decision: "accept" }, `${r.clientName} added to your caseload`)
              }
            >
              Accept
            </Button>
          </div>
        )
      }
    >
      <div className="mb-3 flex items-center gap-3">
        <Avatar name={r.clientName} size={48} kind="patient" />
        <div>
          <p className="text-body font-semibold text-ink-900">{r.clientName}</p>
          <p className="text-small text-ink-500">{r.suburb}</p>
        </div>
      </div>
      <AppFacts
        rows={[
          ["Service", r.support],
          ["How often", r.frequency],
          ["Where", r.location],
        ]}
      />
      {declining && (
        <div className="mt-3">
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
  return (
    <>
      <AppLargeTitle eyebrow={`${active.length} on your caseload`} title="Patients" />
      <AppPage className="gap-3!">
        <AppSearchField label="Search patients" value={q} onChange={setQ} />
        {!ctx.data ? (
          <SkeletonList rows={6} />
        ) : list.length === 0 ? (
          <AppEmpty icon="patients" title="No patients found" compact>
            Try a name, suburb or service.
          </AppEmpty>
        ) : (
          <AppList>
            {list.map((c) => {
              const next = nextOf(c.id);
              return (
                <AppRow
                  key={c.id}
                  leading={<Avatar name={c.name} size={40} kind="patient" />}
                  title={c.name}
                  subtitle={`${c.suburb} · ${c.discipline}`}
                  meta={next && shortDate(next.start).split(" ").slice(1).join(" ")}
                  onClick={() => ctx.open(<PatientScreen c={c} ctx={ctx} onClose={ctx.close} />)}
                />
              );
            })}
          </AppList>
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
      <AppPage className="gap-3!">
        <AppSegmented
          label="Tasks"
          value={view}
          onChange={setView}
          items={[
            { id: "open", label: "Open", count: open.length },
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
            className="w-full"
            loading={busy}
            disabled={outcome.trim().length < 5}
            onClick={() => move("Completed", "Task completed")}
          >
            <Glyph icon="done" size={18} /> Complete task
          </Button>
        ) : (
          <Button
            variant="primary"
            className="w-full"
            loading={busy}
            onClick={() => move("In Progress", "Started")}
          >
            Start task
          </Button>
        )
      }
    >
      <p className="text-body font-semibold text-ink-900">{t.title}</p>
      <div className="mt-2 mb-3 flex flex-wrap gap-1.5">
        <Tag tone={priorityTone[t.priority] ?? "neutral"}>{t.priority}</Tag>
        <Tag tone="outline">{t.status}</Tag>
        <Tag tone="outline">{t.category}</Tag>
      </div>
      <AppFacts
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
        <div className="mt-3">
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
      <AppPage className="gap-3!">
        <AppCard className="overflow-hidden p-0!">
          <ConversationList
            conversations={chats.data?.conversations}
            error={chats.error}
            loading={chats.loading}
            onRetry={chats.reload}
            selected={null}
            onSelect={onChat}
            emptyText="Conversations start when you accept a patient."
          />
        </AppCard>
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
      <div className="flex flex-col items-center px-4 pt-3 pb-6 text-center">
        <Avatar name={user.name} size={72} kind="staff" className="ring-4 ring-accent-tint" />
        <h2 className="mt-3 type-app-large text-ink-900">{user.name}</h2>
        <p className="text-body text-ink-500">
          {t?.discipline ?? "Therapist"}
          {t?.region ? ` · ${t.region}` : ""}
        </p>
      </div>
      <AppPage className="gap-4! pt-0">
        {t && (
          <section
            aria-label="Caseload"
            className="flex items-center gap-4 rounded-card border border-border/60 bg-surface p-4 shadow-lift"
          >
            <Ring percent={pct} size={78} stroke={7} label={`Caseload ${pct}%`}>
              <span className="text-section font-semibold text-ink-900">{pct}%</span>
            </Ring>
            <div className="min-w-0 flex-1">
              <p className="text-small font-semibold text-ink-500">Caseload</p>
              <p className="text-h2 leading-tight font-semibold text-ink-900">
                {t.activeClients}
                <span className="text-body font-normal text-ink-500"> of {t.capacity}</span>
              </p>
              <div className="mt-1">
                <Tag tone={statusTone}>{t.status}</Tag>
              </div>
            </div>
          </section>
        )}
        <section
          aria-label="My working week"
          className="rounded-card border border-border/60 bg-surface p-4 shadow-lift"
        >
          <div className="flex items-baseline justify-between">
            <p className="text-section font-semibold text-ink-900">My working week</p>
            <p className="text-caption text-ink-500">{hours} h</p>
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
            <p className="mt-2 text-caption text-ink-700">
              Usually {hhmm(avail.data.weekly[0].start)} to {hhmm(avail.data.weekly[0].end)}
            </p>
          )}
          {avail.data && avail.data.timeOff.length > 0 && (
            <div className="mt-3 border-t border-border pt-3">
              <p className="text-caption font-semibold text-ink-700">Approved leave</p>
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
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-small font-semibold">
            <a href="/profile?tab=availability">Change hours</a>
            <a href="/profile?tab=leave">Request leave</a>
            <a href="/profile?tab=timesheet">My timesheet</a>
          </p>
        </section>
        <AppList>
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
        </AppList>
        <button
          type="button"
          onClick={async () => {
            await signOut();
            onSignedOut();
          }}
          className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-app-body font-semibold text-over hover:bg-over-bg active:scale-[0.98]"
        >
          <Glyph icon="signOut" />
          Sign out
        </button>
      </AppPage>
    </>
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
        <AppPage className="gap-3!">
          <SkeletonList rows={5} />
        </AppPage>
      </>
    );
  const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const list = visits.filter((v) => brisbaneDate(v.start) === day);
  const arrow = (label: string, icon: IconName, by: number) => (
    <button
      type="button"
      aria-label={label}
      onClick={() => setPicked(addDays(day, by))}
      className="flex size-11 cursor-pointer items-center justify-center rounded-full text-ink-700 active:scale-[0.98]"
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
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="min-h-11 cursor-pointer rounded-full bg-accent-tint px-4 text-small font-semibold text-accent active:scale-[0.98]"
          >
            Today
          </button>
        }
      />
      <AppPage className="gap-4!">
        <div>
          <ol className="grid grid-cols-7 gap-1">
            {week.map((d) => {
              const on = d === day;
              const count = visits.filter((v) => brisbaneDate(v.start) === d).length;
              return (
                <li key={d}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={`${dayText(d, { weekday: "long", day: "numeric", month: "long" })}, ${count} visits`}
                    onClick={() => setPicked(d)}
                    className={cn(
                      "flex h-16 w-full cursor-pointer flex-col items-center justify-center rounded-control",
                      on ? "bg-accent-fill text-on-accent" : "bg-surface text-ink-900",
                    )}
                  >
                    <span className={cn("text-caption", !on && "text-ink-500")}>
                      {dayText(d, { weekday: "narrow" })}
                    </span>
                    <span className="type-app-row">{dayText(d, { day: "numeric" })}</span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1 size-1.5 rounded-full",
                        d === today
                          ? on
                            ? "bg-on-accent"
                            : "bg-accent"
                          : count
                            ? on
                              ? "bg-on-accent/60"
                              : "bg-ink-400"
                            : "bg-transparent",
                      )}
                    />
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="flex justify-between">
            {arrow("Previous week", "back", -7)}
            {arrow("Next week", "next", 7)}
          </div>
        </div>
        <AppSection
          title={dayText(day, { weekday: "long", day: "numeric", month: "short" })}
          subtitle={`${list.length} visit${list.length === 1 ? "" : "s"}`}
        >
          {list.length === 0 ? (
            <AppEmpty icon="confirmed" title="No visits on this day" compact />
          ) : (
            <VisitList visits={list} ctx={ctx} />
          )}
        </AppSection>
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
      className="flex size-12 flex-none cursor-pointer items-center justify-center rounded-full bg-accent-tint text-accent active:scale-[0.98]"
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

  return (
    <>
      <AppScreen
        title={c.name}
        onClose={onClose}
        header={
          <AppRecordHeader
            avatar={<Avatar name={c.name} size={64} kind="patient" />}
            name={c.name}
            meta={`${c.discipline} · ${c.suburb} · ${c.frequency}`}
            actions={
              <>
                <Button
                  variant="primary"
                  className="min-h-12 flex-1 rounded-full!"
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
              </>
            }
          />
        }
      >
        <div className="flex flex-col gap-3">
          <AppStatTiles
            tiles={[
              { label: "Visits done", value: done, icon: "done", tone: "green" },
              {
                label: "Goals",
                value: plan.data?.plan.goals.length ?? "–",
                icon: "goal",
                tone: kindTone.plan,
              },
              {
                label: "Next visit",
                value: next ? shortDate(next.start).split(" ").slice(1).join(" ") : "–",
                icon: "visit",
                tone: kindTone.visit,
              },
            ]}
          />
          <AppSegmented label="Patient" value={view} onChange={setView} items={views} />

          {view === "history" &&
            (!record.data ? (
              <Skeleton className="h-60" />
            ) : (
              <ol className="relative ml-1 border-l border-border-strong pl-4">
                {record.data.record.timeline.slice(0, 25).map((e) => {
                  const Icon = kindIcon[e.kind] ?? "done";
                  return (
                    <li key={e.id} className="relative mb-3">
                      <span className="absolute top-2 -left-[25px] flex size-4 items-center justify-center rounded-full bg-page">
                        <span className="size-2.5 rounded-full bg-accent" />
                      </span>
                      <div className="rounded-card border border-border bg-surface p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-caption font-semibold text-ink-700">
                            <IconBadge icon={Icon} tone={eventTone[e.kind] ?? "blue"} size={24} />
                            {e.kind}
                          </span>
                          <span className="text-caption text-ink-500">{shortDate(e.at)}</span>
                        </div>
                        <p className="mt-1 text-small font-semibold text-ink-900">{e.title}</p>
                        {e.detail && !e.restricted && (
                          <p className="mt-0.5 line-clamp-2 text-caption text-ink-700">
                            {e.detail}
                          </p>
                        )}
                        {e.by && <p className="mt-1 text-caption text-ink-500">{e.by}</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            ))}

          {view === "goals" &&
            (!plans.data ? (
              <Skeleton className="h-60" />
            ) : !myPlan?.id ? (
              <AppEmpty icon="goal" title="No treatment plan yet" compact>
                <Button
                  size="sm"
                  variant="primary"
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
              </AppEmpty>
            ) : !plan.data ? (
              <Skeleton className="h-60" />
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
                  className="w-full"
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
                  className="w-full"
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
              <Skeleton className="h-60" />
            ) : (
              <div className="flex flex-col gap-3">
                {myAssess.length === 0 && (
                  <AppEmpty icon="task" title="No assessments yet" compact />
                )}
                {myAssess.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-card border border-border/60 bg-surface p-4 shadow-lift"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-small font-semibold text-ink-900">
                          {a.purpose} assessment
                        </p>
                        <p className="text-caption text-ink-500">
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
                    <div className="mt-3">
                      <AppProgress value={a.progress} label="Assessment" showLabel={false} />
                    </div>
                    <p className="mt-1 text-caption text-ink-500">
                      {a.progress}% complete · updated {shortDate(a.updatedAt)}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setInner(
                          <AssessmentAppScreen
                            id={a.id}
                            onClose={() => setInner(null)}
                            onDone={() => assess.reload()}
                          />,
                        )
                      }
                      className="mt-3 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent-fill text-small font-semibold text-on-accent"
                    >
                      <Glyph icon="task" size={18} />
                      Visits, report and signing
                    </button>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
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
                        className="min-h-11 cursor-pointer rounded-full bg-accent-tint text-small font-semibold text-accent"
                      >
                        Record observation
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setInner(
                            <AppWebView
                              title={`${a.purpose} assessment`}
                              href={`/therapist/assessments/${a.id}`}
                              onClose={() => setInner(null)}
                            />,
                          )
                        }
                        className="min-h-11 cursor-pointer rounded-full bg-accent-fill text-small font-semibold text-on-accent"
                      >
                        Open full assessment
                      </button>
                    </div>
                  </div>
                ))}
                {need && (
                  <Button
                    variant="primary"
                    className="w-full"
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
    <div className="rounded-card border border-border/60 bg-surface p-4 shadow-lift">
      <div className="flex items-start gap-3">
        {pct !== null ? (
          <Ring percent={pct} size={52} stroke={5} label={`${Math.round(pct)}% towards target`}>
            <span className="text-caption font-semibold text-ink-900">{Math.round(pct)}%</span>
          </Ring>
        ) : (
          <span className="flex size-[52px] flex-none items-center justify-center rounded-full bg-accent-tint text-accent">
            <Glyph icon="goal" size={22} />
          </span>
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
          <p className="mt-1 line-clamp-2 text-body text-ink-700">{g.description}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
        {[
          ["Started", g.baseline],
          ["Now", g.current || g.baseline],
          ["Target", g.target],
        ].map(([k, v]) => (
          <div key={k} className="rounded-control bg-sunken px-1 py-1.5">
            <p className="text-caption text-ink-500">{k}</p>
            <p className="truncate text-caption font-semibold text-ink-900">
              {v || "–"} {v && g.unit}
            </p>
          </div>
        ))}
      </div>
      {g.points.length > 0 && (
        <p className="mt-2 text-caption text-ink-500">
          Last recorded {g.points[g.points.length - 1]?.value} {g.unit} on{" "}
          {shortDate(g.points[g.points.length - 1]?.date ?? "")}
        </p>
      )}
      <button
        type="button"
        onClick={onRecord}
        className="mt-3 min-h-11 w-full cursor-pointer rounded-full bg-accent-tint text-small font-semibold text-accent"
      >
        Record progress
      </button>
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
          className="w-full"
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
      <p className="mb-3 text-small font-semibold text-ink-900">{g.title}</p>
      <div className="flex flex-col gap-3">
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
          className="w-full"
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
      <div className="flex flex-col gap-3">
        {signed && (
          <div className="rounded-control bg-watch-bg p-3 text-caption text-watch">
            <p className="font-semibold">This plan is signed</p>
            <p className="mt-0.5 text-ink-700">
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
          className="w-full"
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
        <Skeleton className="h-40" />
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-caption text-ink-500">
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
      </AppPage>
    </>
  );
}

/* ------------------------------------------------------------------ small parts */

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
    <label className="flex flex-col gap-1">
      <span className="text-small font-semibold text-ink-700">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="rounded-control border border-border-strong bg-surface px-3 py-3 text-app-body"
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
    <label className="flex flex-col gap-1">
      <span className="text-small font-semibold text-ink-700">{label}</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={3}
        className="rounded-control border border-border-strong bg-surface px-3 py-3 text-app-body"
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
      <p className="mb-1.5 text-caption font-semibold text-ink-700">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            className={cn(
              "min-h-11 cursor-pointer rounded-full border px-4 text-small font-semibold",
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
