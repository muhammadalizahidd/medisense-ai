"use client";

import { confirmSignOut } from "@/components/shell/sign-out-confirm";

import { useAiEnabled, useAiText } from "@/components/ai/ai-switch";
import { NoteAssist, wantsAssist } from "@/components/ai/note-assist";
import { isAiOnlyRoute } from "@/lib/ai/routes";
import { PatientAiTab, useTherapistInbox, VisitCheckin } from "./enhance-therapist";
import { AskMedisenseScreen } from "./ask-medisense";
import { AssessmentAppScreen } from "./app-assessment";
import { AddPatientForm } from "./intake/add-patient-form";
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
  AppStatTiles,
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
import { api, useNow, useResource, useSession } from "@/lib/live/client";
import type { TaskRow } from "@/lib/live/coord";
import { brisbaneDay, greetingAt, shortDate, slotLabel, timeOfDay } from "@/lib/live/time";
import type { AppointmentDto, SessionUser, TherapistHomeDto, DemoAccount } from "@/lib/live/types";
import { ErrorNote, Skeleton } from "./bits";
import { ChatOverlay } from "./chat-overlay";
import { noteParts, partIcon } from "./therapist-home";
import { ConversationList, useConversations, useUnreadMessages } from "./conversations";
import { MyEarnings } from "./my-earnings";
import { SignInForm } from "./sign-in-form";
import { QuickSignIn } from "@/features/mobile/quick-sign-in";
import { PrecautionRead, usePrecaution } from "./precaution-read";

/* ------------------------------------------------------------------ frame */

const tabs: AppTab[] = [
  { id: "today", label: "Today", icon: "home" },
  { id: "schedule", label: "Schedule", icon: "visits" },
  { id: "patients", label: "Patients", icon: "patients" },
  { id: "clinical", label: "Clinical", icon: "clinical" },
  { id: "messages", label: "Messages", icon: "messages", top: true },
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

/** Starting questions for Ask Medisense, about a clinician's own day and caseload. */
const THERAPIST_QUESTIONS = [
  "Which of my notes are still to write?",
  "What does my week look like?",
  "Which of my patients need a follow-up?",
];

/* ------------------------------------------------------------------ app */

export function TherapistApp({ demoAccounts = [] }: { demoAccounts?: DemoAccount[] }) {
  const { user, loading, reload } = useSession();
  const [tab, setTab] = useState("today");
  const [chat, setChat] = useState<string | null>(null);
  const [sheet, setSheet] = useState<ReactNode>(null);
  const ai = useAiEnabled();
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
      profile={{ name: user.name, kind: "staff" }}
      onTab={setTab}
      // Ask Medisense, the same assistant as the website's top bar, from the AI button.
      center={
        ai
          ? {
              label: "Ask Medisense",
              text: "Ask AI",
              onClick: () =>
                setSheet(
                  <AskMedisenseScreen
                    suggestions={THERAPIST_QUESTIONS}
                    placeholder="Ask about your patients, visits, notes…"
                    onClose={close}
                  />,
                ),
            }
          : undefined
      }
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
  const aiText = useAiText();
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const startX = useRef<number | null>(null);
  // Each line restates a feature the side panel already lists; only the headlines are new.
  const slides = [
    {
      title: ["Your day,", "ready to go"],
      text: "Today's visits, briefings and precautions.",
      art: <ArtRoute />,
    },
    {
      title: ["Check in,", "check out"],
      text: "Check in and out; the actual time is recorded.",
      art: <ArtCheckin />,
    },
    {
      title: ["Notes, done", "on the road"],
      text: aiText(
        "Dictate rough notes; AI drafts, you edit and sign.",
        "Dictate rough notes, then edit and sign.",
      ),
      art: <ArtNotes />,
    },
  ];

  // The slides move on by themselves until someone touches them or starts typing; never under
  // reduced motion.
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setSlide((s) => (s + 1) % 3), 6000);
    return () => clearInterval(timer);
  }, [paused]);

  const go = (n: number) => {
    setPaused(true);
    setSlide((n + slides.length) % slides.length);
  };

  return (
    <div
      data-t-welcome
      className="relative -mt-2 min-h-full overflow-hidden pb-8"
      onFocusCapture={() => setPaused(true)}
    >
      <svg
        viewBox="0 0 410 260"
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 right-0 w-75 fill-(--color-art-blob)"
      >
        <path d="M410 0v220c-60 10-110-20-130-70S220 40 260 0Z" />
      </svg>
      <div className="relative flex items-center justify-center gap-3 pt-4">
        <BrandMark className="h-11 w-12" />
        <div>
          <p className="text-app-hero leading-none font-extrabold tracking-tight text-ink-900">
            Medisense
          </p>
          <p className="mt-1 text-caption font-bold tracking-[0.32em] text-ink-500">THERAPY CARE</p>
        </div>
      </div>
      {/* On a tablet the slides sit left and the form right; on a phone they stack. */}
      <div className="mx-auto flex w-full max-w-4xl flex-col @3xl:grid @3xl:grid-cols-2 @3xl:items-center @3xl:gap-x-10 @3xl:pt-8">
        {user && (
          <p className="relative mx-6 mt-4 rounded-card bg-watch-bg px-4 py-3 text-body text-watch @3xl:col-start-2 @3xl:row-start-1 @3xl:mx-4 @3xl:mt-0 @3xl:mb-4">
            You&apos;re signed in as {user.role === "client" ? "a patient" : "staff"}. Sign in with
            a therapist account to use this app.
          </p>
        )}
        <div className="min-w-0 @3xl:col-start-1 @3xl:row-span-2 @3xl:row-start-1">
          <p className="relative mt-5 px-7.5 label-caps text-accent">Therapist sign-in</p>
          <div
            className="relative overflow-hidden"
            aria-roledescription="carousel"
            aria-label="About the app"
            onPointerDown={(e) => {
              startX.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (startX.current === null) return;
              const dx = e.clientX - startX.current;
              startX.current = null;
              if (Math.abs(dx) > 40) go(slide + (dx < 0 ? 1 : -1));
              else setPaused(true);
            }}
          >
            <div
              className="flex transition-transform duration-(--duration-sheet) ease-out motion-reduce:transition-none"
              style={{ transform: `translateX(-${slide * 100}%)` }}
            >
              {slides.map((s, i) => (
                <div
                  key={s.title.join(" ")}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${i + 1} of ${slides.length}`}
                  aria-hidden={i !== slide}
                  className="w-full flex-none px-7.5"
                >
                  <h2 className="mt-1 text-app-page leading-tight font-extrabold tracking-tight text-ink-900">
                    {s.title[0]}
                    <br />
                    {s.title[1]}
                  </h2>
                  <p className="mt-2 min-h-12 text-app-body text-ink-700">{s.text}</p>
                  <div className="mt-1">{s.art}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="relative mt-1 mb-4 flex justify-center gap-2">
            {slides.map((s, i) => (
              <button
                key={s.title.join(" ")}
                type="button"
                aria-label={`Slide ${i + 1} of ${slides.length}`}
                aria-current={i === slide}
                onClick={() => go(i)}
                className={cn(
                  "h-2 cursor-pointer rounded-full transition-all duration-(--duration-base)",
                  i === slide ? "w-6 bg-accent-fill" : "w-2 bg-border-strong",
                )}
              />
            ))}
          </div>
        </div>
        <div
          className={cn(
            "min-w-0 @3xl:col-start-2",
            user ? "@3xl:row-start-2 @3xl:self-start" : "@3xl:row-span-2 @3xl:row-start-1",
          )}
        >
          <div className="relative px-4">
            <AppCard>
              <SignInForm staffOnly onSignedIn={onSignedIn} />
            </AppCard>
          </div>
          <div data-quick-link className="relative mt-3 flex justify-center">
            {quick}
          </div>
        </div>
      </div>
    </div>
  );
}

/*
 * The sign-in scenes. Flat and drawn only with theme tokens, so they follow the app theme. No AI
 * symbol appears in any of them.
 */
const scene = "h-40 w-full @3xl:h-56";

function SceneGround() {
  return (
    <>
      <path
        d="M18 160c-12-52 26-110 100-118 44-5 62 18 108 12 54-7 92 30 88 78-3 32-26 52-62 56H66c-28-3-44-12-48-28Z"
        fill="var(--color-art-blob)"
      />
      <path d="M30 176c40-16 100-14 146-6s104 6 136-6v14H30Z" fill="var(--color-art-blob-2)" />
    </>
  );
}

/** A road to a patient's house, a car on it and a map pin. */
function ArtRoute() {
  const road = "M34 186C70 150 112 146 160 146s92-12 110-46";
  return (
    <svg viewBox="0 0 340 200" aria-hidden="true" className={scene}>
      <SceneGround />
      <rect x="40" y="52" width="46" height="14" rx="7" fill="var(--color-surface)" />
      <rect x="54" y="42" width="24" height="16" rx="8" fill="var(--color-surface)" />
      <path
        d={road}
        fill="none"
        stroke="var(--color-ink-700)"
        strokeOpacity=".8"
        strokeWidth="20"
        strokeLinecap="round"
      />
      <path
        d={road}
        fill="none"
        stroke="var(--color-surface)"
        strokeWidth="3"
        strokeDasharray="7 9"
      />
      <path d="M246 116V82l24-20 24 20v34Z" fill="var(--color-app-2-tint)" />
      <path
        d="M238 86l32-28 32 28"
        fill="none"
        stroke="var(--color-app-2-ink)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="250" y="88" width="10" height="10" rx="2" fill="var(--color-surface)" />
      <rect x="263" y="94" width="14" height="22" rx="3" fill="var(--color-app-2)" />
      <path
        d="M314 18c-10 0-18 8-18 18 0 13 18 30 18 30s18-17 18-30c0-10-8-18-18-18Z"
        fill="var(--color-app-3)"
      />
      <circle cx="314" cy="36" r="6.5" fill="var(--color-surface)" />
      <path d="M90 124l8-13h24l9 13Z" fill="var(--color-accent-fill)" />
      <rect x="78" y="124" width="60" height="22" rx="9" fill="var(--color-accent-fill)" />
      <path d="M96 123l5-8h7v8Z M112 123v-8h8l5 8Z" fill="var(--color-surface)" opacity=".9" />
      <rect x="132" y="130" width="6" height="5" rx="2" fill="var(--color-app-3-tint)" />
      <circle cx="92" cy="148" r="8" fill="var(--color-ink-700)" />
      <circle cx="92" cy="148" r="3" fill="var(--color-surface)" />
      <circle cx="124" cy="148" r="8" fill="var(--color-ink-700)" />
      <circle cx="124" cy="148" r="3" fill="var(--color-surface)" />
      <path d="M318 176c6-30-2-54-18-66 0 24 6 46 12 66Z" fill="var(--color-art-leaf)" />
      <path d="M324 176c10-14 14-30 10-44-8 12-12 26-14 44Z" fill="var(--color-art-leaf-2)" />
    </svg>
  );
}

/** A phone checking in at the pin, a tick, and a clock: the arrival time is recorded. */
function ArtCheckin() {
  return (
    <svg viewBox="0 0 340 200" aria-hidden="true" className={scene}>
      <SceneGround />
      <circle cx="92" cy="74" r="26" fill="var(--color-surface)" />
      <circle cx="92" cy="74" r="20" fill="var(--color-app-3-tint)" />
      <path
        d="M92 62v13l9 6"
        fill="none"
        stroke="var(--color-app-3-ink)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect x="128" y="20" width="92" height="160" rx="18" fill="var(--color-ink-700)" />
      <rect x="135" y="30" width="78" height="140" rx="12" fill="var(--color-surface)" />
      <rect x="142" y="38" width="64" height="50" rx="8" fill="var(--color-app-2-tint)" />
      <path
        d="M148 80c10-10 20-2 30-12s14-12 18-18"
        fill="none"
        stroke="var(--color-app-2)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="1 7"
      />
      <path
        d="M196 40c-6 0-10 4-10 10 0 7 10 15 10 15s10-8 10-15c0-6-4-10-10-10Z"
        fill="var(--color-app-3)"
      />
      <circle cx="196" cy="50" r="3.5" fill="var(--color-surface)" />
      <rect x="142" y="100" width="48" height="8" rx="4" fill="var(--color-sunken)" />
      <rect x="142" y="114" width="34" height="8" rx="4" fill="var(--color-sunken)" />
      <rect x="142" y="140" width="64" height="20" rx="10" fill="var(--color-accent-fill)" />
      <circle cx="222" cy="128" r="26" fill="var(--color-surface)" />
      <circle cx="222" cy="128" r="20" fill="var(--color-app-2)" />
      <path
        d="M212 128l7 7 13-14"
        fill="none"
        stroke="var(--color-surface)"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M44 176c-4-28 4-52 20-64-2 24-8 44-14 64Z" fill="var(--color-art-leaf)" />
      <path d="M52 176c6-24 22-40 40-42-10 16-22 30-32 42Z" fill="var(--color-art-leaf-2)" />
      <path d="M300 176c6-30-2-54-18-66 0 24 6 46 12 66Z" fill="var(--color-art-leaf)" />
      <path d="M306 176c12-16 20-34 16-50-9 14-14 30-20 50Z" fill="var(--color-art-leaf-2)" />
    </svg>
  );
}

/** A microphone beside a clipboard of S, O, A, P rows. The hollow A is the clinician's own. */
function ArtNotes() {
  return (
    <svg viewBox="0 0 340 200" aria-hidden="true" className={scene}>
      <SceneGround />
      <rect x="58" y="70" width="30" height="52" rx="15" fill="var(--color-accent-fill)" />
      <path
        d="M48 104c0 16 11 28 25 28s25-12 25-28"
        fill="none"
        stroke="var(--color-ink-700)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M73 132v18M60 152h26"
        fill="none"
        stroke="var(--color-ink-700)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M102 84c7 8 7 22 0 30"
        fill="none"
        stroke="var(--color-app-2)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M112 76c11 12 11 34 0 46"
        fill="none"
        stroke="var(--color-app-2)"
        strokeWidth="4"
        strokeLinecap="round"
        opacity=".6"
      />
      <rect x="130" y="30" width="120" height="146" rx="14" fill="var(--color-surface)" />
      <rect x="164" y="20" width="52" height="20" rx="8" fill="var(--color-ink-700)" />
      <rect x="144" y="54" width="20" height="20" rx="6" fill="var(--color-accent-fill)" />
      <rect x="144" y="82" width="20" height="20" rx="6" fill="var(--color-app-2)" />
      <rect
        x="145"
        y="111"
        width="18"
        height="18"
        rx="5"
        fill="var(--color-surface)"
        stroke="var(--color-ink-700)"
        strokeWidth="2"
      />
      <rect x="144" y="138" width="20" height="20" rx="6" fill="var(--color-app-3)" />
      <rect x="172" y="60" width="62" height="8" rx="4" fill="var(--color-sunken)" />
      <rect x="172" y="88" width="50" height="8" rx="4" fill="var(--color-sunken)" />
      <rect x="172" y="116" width="58" height="8" rx="4" fill="var(--color-sunken)" />
      <rect x="172" y="144" width="44" height="8" rx="4" fill="var(--color-sunken)" />
      <path d="M244 160l40-40 10 10-40 40-14 4Z" fill="var(--color-app-3)" />
      <path d="M312 176c6-28-2-50-16-62 0 22 6 42 10 62Z" fill="var(--color-art-leaf)" />
    </svg>
  );
}

const bone = "animate-pulse bg-sunken motion-reduce:animate-none";

/** The three home tiles while they load, at the tiles' real height. */
function TileSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-3 gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className={cn("h-31 rounded-card", bone)} />
      ))}
    </div>
  );
}

/** Today while it loads. `full` adds the greeting header, for before the session is known. */
function TodaySkeleton({ full = false }: { full?: boolean }) {
  const body = (
    <div className="grid gap-8 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @3xl:items-start">
      <div className="flex flex-col gap-4 @3xl:gap-6">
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
  const greeting = now ? greetingAt(now) : "Welcome";
  const inbox = useTherapistInbox();
  const notes = d?.notesToWrite ?? [];
  const waiting: Waiting[] = [
    ...(inbox.total
      ? [
          {
            key: "inbox",
            group: "Patient Updates" as const,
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
      group: "Notes to Write" as const,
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
      group: "Did It Happen?" as const,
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
      group: "New Patients" as const,
      node: (
        <AppRow
          leading={<SquarePhoto name={r.clientName} size={48} />}
          title={r.clientName}
          subtitle={`${r.kind === "visit" ? "Visit request" : r.support} · ${r.suburb}`}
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
      <AppScreen title="Needs You" onClose={ctx.close}>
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
      <AppSheet size="large" title="Book a visit" onClose={ctx.close}>
        <AddPatientForm mode="book" scope="therapist" />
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
          // On a tablet the hero, tiles and shortcuts sit left, what's waiting and today's list right.
          <div className="grid gap-8 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @3xl:items-start">
            <div className="flex flex-col gap-4 @3xl:gap-6">
              {next ? (
                <NextVisitHero visit={next} now={now} ctx={ctx} />
              ) : (
                <RestHero
                  title={todays.length ? "All of today's visits are done" : "No visits today"}
                  notes={notes}
                  inboxTotal={inbox.total}
                  inboxSummary={inbox.summary}
                  onInbox={inbox.open}
                  onNote={() => notes[0] && ctx.open(<NoteScreen visit={notes[0]} ctx={ctx} />)}
                  onSchedule={() => onTab("schedule")}
                />
              )}
              <AppStatTiles
                tiles={[
                  {
                    icon: "confirmed",
                    tone: kindTone.visit,
                    value: `${doneToday}/${todays.length}`,
                    label: "Visits done",
                    onClick: () => onTab("schedule"),
                  },
                  {
                    icon: "note",
                    tone: kindTone.referral,
                    value: notes.length,
                    label: "Notes to write",
                    onClick: notes.length ? seeWaiting : undefined,
                  },
                  {
                    icon: "task",
                    tone: overdue ? "amber" : kindTone.task,
                    value: myTasks.length,
                    label: overdue ? `Tasks, ${overdue} late` : "Open tasks",
                    onClick: () => onTab("tasks"),
                  },
                ]}
              />
              <div className="hidden @3xl:block">{quick}</div>
            </div>

            <div className="flex flex-col gap-8">
              <AppSection
                title="Needs You"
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
                  <div className="flex flex-col gap-4">
                    {waitingGroups.map((g) => {
                      const shown = waiting.slice(0, NEEDS_SHOWN).filter((w) => w.group === g);
                      if (!shown.length) return null;
                      // The figure is the whole group, so it stays true when only some rows show.
                      const all = waiting.filter((w) => w.group === g).length;
                      return (
                        <div key={g} className="flex flex-col gap-2">
                          <p className="label-caps text-ink-500">
                            {g} · {all}
                          </p>
                          {rowsOf(shown)}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <AppEmpty icon="done" title="Nothing is waiting on you." compact />
                )}
                {inbox.sheet}
              </AppSection>

              {todays.length > 0 && (
                <AppSection
                  title="Today"
                  subtitle={`${todays.length} ${todays.length === 1 ? "visit" : "visits"}`}
                  action={<SeeAll onClick={() => onTab("schedule")} />}
                >
                  <VisitList visits={todays} ctx={ctx} />
                </AppSection>
              )}
            </div>

            <div className="@3xl:hidden">{quick}</div>
          </div>
        )}
      </AppPage>
    </>
  );
}

const waitingGroups = [
  "Patient Updates",
  "Notes to Write",
  "Did It Happen?",
  "New Patients",
] as const;

type Waiting = { key: string; group: (typeof waitingGroups)[number]; node: ReactNode };

const NEEDS_SHOWN = 5;

/** The next visit, shaped like the Patient app's: the time leads, the person sits in the footer. */
function NextVisitHero({ visit, now, ctx }: { visit: Visit; now: number | null; ctx: Ctx }) {
  const chat = ctx.data?.clients.find((c) => c.id === visit.clientId)?.conversationId;
  return (
    <AppHeroCard
      label="Next Visit"
      icon="visit"
      chip={now ? untilLabel(visit.start, now) : timeOfDay(visit.start)}
      watermark="visit"
      footer={
        <>
          <span className="rounded-card ring-2 ring-on-accent/30">
            <SquarePhoto name={visit.clientName} size={48} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-small font-semibold">{visit.clientName}</span>
            {visit.modality === "Telehealth" && (
              <span className="block text-caption opacity-85">Video call</span>
            )}
          </span>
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
      <p className="flex items-center gap-2 text-app-figure font-bold">
        <Glyph icon="time" size={22} />
        {timeOfDay(visit.start)}
      </p>
      <p className="pl-8 text-small opacity-85">to {timeOfDay(visit.end)}</p>
      <p className="mt-2 flex items-center gap-2 text-app-body">
        <Glyph icon="discipline" size={22} />
        <span className="min-w-0 truncate">{visit.discipline}</span>
      </p>
      {visit.series && (
        <p className="mt-1 pl-8 text-caption opacity-85">
          Visit {visit.series.index} of {visit.series.total}
        </p>
      )}
    </AppHeroCard>
  );
}

const heroPill =
  "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-accent-fill px-4 text-small font-semibold text-on-accent hover:bg-accent-fill-hover active:scale-[0.98]";

/**
 * Today with nothing booked next: a calm surface card, not the accent card (that one means a visit
 * is next), with the first useful thing Today already offers: the note, then updates, then the
 * schedule.
 */
function RestHero({
  title,
  notes,
  inboxTotal,
  inboxSummary,
  onInbox,
  onNote,
  onSchedule,
}: {
  title: string;
  notes: Visit[];
  inboxTotal: number;
  inboxSummary: string;
  onInbox: () => void;
  onNote: () => void;
  onSchedule: () => void;
}) {
  const action: { line: string; icon: IconName; label: string; onClick: () => void } | null =
    notes[0]
      ? {
          line: `${notes.length} ${notes.length === 1 ? "note" : "notes"} to write. Next: ${notes[0].clientName}.`,
          icon: "note",
          label: "Write the note",
          onClick: onNote,
        }
      : inboxTotal > 0
        ? { line: inboxSummary, icon: "inbox", label: "Patient updates", onClick: onInbox }
        : null;
  return (
    <section aria-label="Today" className={cn(cardSurface, "relative overflow-hidden p-5")}>
      <svg
        viewBox="0 0 128 104"
        aria-hidden="true"
        className="pointer-events-none absolute top-4 right-3 h-20 w-25"
      >
        <circle cx="72" cy="56" r="44" fill="var(--color-art-blob)" />
        <rect x="34" y="24" width="64" height="58" rx="10" fill="var(--color-surface)" />
        <rect x="34" y="24" width="64" height="16" rx="8" fill="var(--color-accent-fill)" />
        <rect x="34" y="32" width="64" height="8" fill="var(--color-accent-fill)" />
        <rect x="46" y="16" width="6" height="14" rx="3" fill="var(--color-ink-700)" />
        <rect x="80" y="16" width="6" height="14" rx="3" fill="var(--color-ink-700)" />
        <rect x="44" y="48" width="14" height="10" rx="3" fill="var(--color-sunken)" />
        <rect x="62" y="48" width="14" height="10" rx="3" fill="var(--color-sunken)" />
        <rect x="44" y="64" width="14" height="10" rx="3" fill="var(--color-sunken)" />
        <circle cx="98" cy="74" r="16" fill="var(--color-app-2)" />
        <path
          d="M91 74l5 5 9-10"
          fill="none"
          stroke="var(--color-surface)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {/* The art sits beside the words only, so the buttons below always have the full width. */}
      <div className="relative min-h-20 pr-26">
        <h3 className="type-app-title text-ink-900">{title}</h3>
        <p className="mt-1 text-app-body text-ink-700">Your next visits are on your schedule.</p>
        {action && <p className="mt-1 text-small text-ink-500">{action.line}</p>}
      </div>
      <div className="relative mt-4 flex flex-wrap items-center gap-4">
        {action ? (
          <>
            <button type="button" onClick={action.onClick} className={heroPill}>
              <Glyph icon={action.icon} size={18} />
              {action.label}
            </button>
            <SeeAll label="My schedule" onClick={onSchedule} />
          </>
        ) : (
          <button type="button" onClick={onSchedule} className={heroPill}>
            <Glyph icon="visits" size={18} />
            My schedule
          </button>
        )}
      </div>
    </section>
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
  const precaution = usePrecaution(visit.checkIn ? null : visit.id);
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
        disabled={attendees.trim().length < 2 || !safe || precaution.blocking}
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
          <p className="text-body text-ink-500">
            {visit.discipline} · {shortDate(visit.start)}, {timeOfDay(visit.start)} to{" "}
            {timeOfDay(visit.end)}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Tag tone={tag.tone}>{tag.label}</Tag>
            {visit.modality === "Telehealth" && <Tag tone="outline">Video call</Tag>}
          </div>
        </PersonBlock>
        {step === "checkin" && !visit.checkIn ? (
          <div className="flex flex-col gap-5">
            <PrecautionRead
              visitId={visit.id}
              state={precaution.data ?? undefined}
              onRead={precaution.reload}
            />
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
            <label className={cn(cardSurface, "flex cursor-pointer items-start gap-3 p-4")}>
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
          // Laid out like the loaded briefing, so nothing jumps when it arrives.
          <div className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_20rem] @3xl:items-start">
            <div className="flex flex-col gap-4 @3xl:col-start-1">
              {banner}
              <Skeleton className="h-24 rounded-card" />
            </div>
            <Skeleton className="h-40 rounded-card @3xl:col-start-2 @3xl:row-start-1" />
          </div>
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
                  <h3 className="type-app-section text-ink-900">Goals ({b.plan.status})</h3>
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
      onresult: (e: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>>;
      }) => void;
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
      // Only the phrases that finished in this event: earlier ones were added already, so taking
      // every result again repeated the whole dictation each time.
      const text = Array.from(e.results)
        .slice(e.resultIndex)
        .filter((x) => x.isFinal)
        .map((x) => x[0]?.transcript.trim() ?? "")
        .filter(Boolean)
        .join(" ");
      if (text) setRough((t) => `${t} ${text}`.trim());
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
            "flex gap-3 p-4",
            // Once a draft is being read, the dictation card shrinks to one row on a phone.
            draft ? "flex-row items-start @3xl:flex-col @3xl:items-stretch" : "flex-col",
            twoUp && "@3xl:sticky @3xl:top-4 @3xl:col-start-2 @3xl:row-start-1",
          )}
        >
          <div className="flex flex-none flex-col items-center gap-2">
            <button
              type="button"
              onClick={dictate}
              aria-pressed={listening}
              aria-label={listening ? "Stop dictating" : "Dictate"}
              data-tip={listening ? "Stop dictating" : "Dictate"}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-full shadow-lift active:scale-[0.98]",
                draft ? "size-11 @3xl:size-16" : "size-16",
                listening ? "bg-over-bg text-over" : "bg-accent-fill text-on-accent",
              )}
            >
              <Glyph icon={listening ? "micOff" : "mic"} size={draft ? 22 : 28} />
            </button>
            <p aria-hidden="true" className="text-small font-bold text-ink-700">
              {listening ? "Stop" : "Dictate"}
            </p>
          </div>
          <label className="flex min-w-0 flex-1 flex-col gap-2">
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
                {/* The gaps are read before the fields. */}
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
                <Area label="Subjective" value={draft.subjective} onChange={set("subjective")} />
                <Area label="Objective" value={draft.objective} onChange={set("objective")} />
                {/* Solid, not dashed: the assessment is the clinician's own judgement, never AI's. */}
                <div className="rounded-card border border-border-strong bg-surface p-3">
                  <Area
                    label="Assessment (your clinical judgement)"
                    value={draft.assessment}
                    onChange={set("assessment")}
                    placeholder="AI doesn't write the assessment. Add yours to sign."
                  />
                </div>
                <Area label="Plan" value={draft.plan} onChange={set("plan")} />
                <Area
                  label="Summary the patient sees"
                  value={draft.forPatient}
                  onChange={set("forPatient")}
                />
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
      title="New Patient Request"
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
      <div className="flex flex-col items-center rounded-card bg-accent-tint px-4 py-5 text-center">
        <Avatar name={r.clientName} kind="patient" size={72} />
        <p className="mt-3 text-app-title font-bold text-ink-900">{r.clientName}</p>
        <p className="text-app-body text-ink-700">
          {r.age ? `${r.age} · ` : ""}
          {r.suburb}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Tag tone="available">{r.support}</Tag>
          <Tag tone="healthy">{r.funding}</Tag>
          {r.precautions && <Tag tone="over">Precaution</Tag>}
        </div>
      </div>
      <AppFacts
        className="mt-4"
        rows={[
          [r.kind === "visit" ? "Visit" : "First visit", slotLabel(r.firstVisit)],
          ["How often", r.frequency],
          ["Where", r.location === "Home" ? `Home visit · ${r.suburb}` : r.location],
          ["Funding", r.funding],
        ]}
      />
      {r.precautions && (
        <p className="mt-4 rounded-card border border-over bg-over-bg px-4 py-3 text-app-body text-ink-900">
          <strong className="font-bold text-over">Precaution: </strong>
          {r.precautions}
        </p>
      )}
      {(r.details || r.notes) && (
        <div className="mt-4 flex flex-col gap-3">
          {[
            ...(r.details ? [{ label: "About the service", text: r.details }] : []),
            ...noteParts(r.notes),
          ].map((x, i) => {
            const Icon = partIcon(x.label);
            return (
              <div
                key={`${x.label}${i}`}
                className={cn(
                  "rounded-card p-4",
                  /diagnos/i.test(x.label) ? "bg-accent-tint" : "bg-surface shadow-lift",
                )}
              >
                <p className="flex items-center gap-1.5 label-caps text-ink-500">
                  <Icon className="size-3.5 text-accent" aria-hidden="true" />
                  {x.label || "Note"}
                </p>
                <p className="mt-1.5 text-app-body text-ink-900">{x.text}</p>
              </div>
            );
          })}
        </div>
      )}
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
                <AppSheet size="large" title="My Earnings" onClose={ctx.close}>
                  <MyEarnings compact />
                </AppSheet>,
              )
            }
          />
          <AppRow
            icon="time"
            tone="teal"
            title="Change hours"
            onClick={() =>
              ctx.open(
                <AppWebView
                  title="Change hours"
                  href="/profile?tab=availability"
                  onClose={ctx.close}
                />,
              )
            }
          />
          <AppRow
            icon="visits"
            tone="blue"
            title="Request leave"
            onClick={() =>
              ctx.open(
                <AppWebView title="Request leave" href="/profile?tab=leave" onClose={ctx.close} />,
              )
            }
          />
          <AppRow
            icon="document"
            tone="ink"
            title="My timesheet"
            onClick={() =>
              ctx.open(
                <AppWebView
                  title="My timesheet"
                  href="/profile?tab=timesheet"
                  onClose={ctx.close}
                />,
              )
            }
          />
        </AppList>
        <button
          type="button"
          onClick={() => confirmSignOut(onSignedOut)}
          className="flex min-h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-app-body font-bold text-over hover:bg-over-bg active:scale-[0.98]"
        >
          <Glyph icon="signOut" size={20} />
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
        <AppLargeTitle title="My Schedule" />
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
      data-tip={label}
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
        title="My Schedule"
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

  // The record's actions: equal, centred, each a round icon with its name under it.
  const action = (
    label: string,
    caption: string,
    icon: IconName,
    onClick: () => void,
    primary = false,
    disabled = false,
  ) => (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      disabled={disabled}
      onClick={onClick}
      className="group flex min-w-0 cursor-pointer flex-col items-center gap-1.5 disabled:cursor-default"
    >
      <span
        className={cn(
          "flex size-12 items-center justify-center rounded-full transition-transform duration-140 group-enabled:group-active:scale-95",
          disabled
            ? "bg-sunken text-ink-400"
            : primary
              ? "bg-accent-fill text-on-accent shadow-lift group-hover:bg-accent-fill-hover"
              : "bg-accent-tint text-accent",
        )}
      >
        <Glyph icon={icon} size={22} />
      </span>
      <span
        className={cn(
          "max-w-full truncate text-caption font-semibold",
          disabled ? "text-ink-500" : "text-ink-900",
        )}
      >
        {caption}
      </span>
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
          <div
            className={cn(
              "mx-auto grid w-full max-w-sm justify-items-center gap-2",
              c.conversationId ? "grid-cols-3" : "grid-cols-2",
            )}
          >
            {action(
              next ? "Open the next visit" : "No visit booked",
              next ? "Next visit" : "No visit",
              "confirmed",
              () => next && ctx.open(<VisitScreen visit={next} ctx={ctx} />),
              true,
              !next,
            )}
            {c.conversationId &&
              action(`Message ${c.name}`, "Message", "messages", () => {
                if (c.conversationId) ctx.onChat(c.conversationId);
              })}
            {action("Open the patient's profile", "Profile", "me", () =>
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
              <AppStatTiles
                className="@3xl:grid-cols-1"
                tiles={[
                  { icon: "done", tone: "green", value: done, label: "Visits done" },
                  {
                    icon: "goal",
                    tone: "teal",
                    value: plan.data?.plan.goals.length ?? "–",
                    label: "Goals",
                  },
                  {
                    icon: "visit",
                    tone: kindTone.visit,
                    value: nextDay ?? "–",
                    label: "Next visit",
                  },
                ]}
              />
            </div>
            <div className="flex flex-col gap-4 @3xl:col-start-1 @3xl:row-start-1">
              {/* Held under the nav bar (h-13) while the history scrolls. */}
              <div className="sticky top-13 z-10 -mx-4 bg-page px-4 py-2">
                <AppSegmented label="Patient" value={view} onChange={setView} items={views} />
              </div>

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
                            variant="ghost"
                            size="sm"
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
                            variant="ghost"
                            size="sm"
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
      title="Record Progress"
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
      title="Add a Goal"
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
    group: "Clinical Work",
    items: [
      {
        title: "Assessments",
        detail: "Initial and reviews, domains, evidence, sign",
        href: "/therapist/assessments",
        image: "/images/tiles/assessments.jpg",
        icon: "clinical",
        tone: "violet",
      },
      {
        title: "Treatment Plans",
        detail: "Goals, interventions, budgets, sharing",
        href: "/therapist/plans",
        image: "/images/tiles/treatment-plans.jpg",
        icon: "plan",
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
        title: "Progress and Reports",
        detail: "Outcome trends, progress reports, release",
        href: "/therapist/progress",
        image: "/images/tiles/progress-reports.jpg",
        icon: "trend",
        tone: "green",
      },
      {
        title: "Clinical Records",
        detail: "History, risks, medications, documents",
        href: "/therapist/records",
        image: "/images/tiles/clinical-records.jpg",
        icon: "folder",
        tone: "indigo",
      },
      {
        title: "AI Assistants",
        detail: "Check-ins, home coach, goal insights, copilot",
        href: "/therapist/ai",
        icon: "ask",
        tone: "blue",
      },
    ],
  },
  {
    group: "My Practice",
    items: [
      {
        title: "New Patients",
        detail: "Requests to accept or decline",
        href: "/therapist",
        image: "/images/tiles/new-patients.jpg",
        icon: "newPatient",
        tone: "red",
      },
      {
        title: "My Workspace",
        detail: "Workload, briefs and what's next",
        href: "/therapist/workspace",
        image: "/images/tiles/my-workspace.jpg",
        icon: "briefcase",
        tone: "ink",
      },
      {
        title: "Schedule and Billing",
        detail: "Calendar, availability, billable visits",
        href: "/therapist/schedule",
        image: "/images/tiles/schedule-billing.jpg",
        icon: "visits",
        tone: "blue",
      },
      {
        title: "Care Coordination",
        detail: "Shared tasks, handovers, the care team",
        href: "/therapist/coordination",
        image: "/images/tiles/care-coordination.jpg",
        icon: "careTeam",
        tone: "teal",
      },
      {
        title: "Work Tasks",
        detail: "Tasks routed to me by rules",
        href: "/therapist/tasks",
        image: "/images/tiles/work-tasks.jpg",
        icon: "inbox",
        tone: "amber",
      },
      {
        title: "My Reports",
        detail: "My activity and outcomes",
        href: "/therapist/reports",
        image: "/images/tiles/my-reports.jpg",
        icon: "chart",
        tone: "violet",
      },
      {
        title: "Video Recordings",
        detail: "Telehealth recordings and consent",
        href: "/telehealth/recordings",
        image: "/images/tiles/video-recordings.jpg",
        icon: "video",
        tone: "red",
      },
      {
        title: "Profile and Availability",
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
  const ai = useAiEnabled();
  const open = (rows ?? []).filter((t) => t.mine && !["Completed", "Cancelled"].includes(t.status));
  const late = open.filter((t) => t.overdue).length;
  const counts: Record<string, number | undefined> = {
    "New Patients": ctx.data?.requests.length,
    Documentation: ctx.data?.notesToWrite.length,
  };
  return (
    <>
      <AppLargeTitle title="Clinical" />
      <AppPage>
        {hub.map((g) => (
          <AppSection key={g.group} title={g.group}>
            {/* Two per row on a phone, four on a tablet. */}
            <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
              {/* My tasks leads the first group, so every row holds two tiles. */}
              {g.group === "Clinical Work" && (
                <ClinicalTile
                  icon="task"
                  tone={kindTone.task}
                  title="My Tasks"
                  detail={`${open.length} open${late ? ` · ${late} overdue` : ""}`}
                  count={late || undefined}
                  onClick={() => ctx.onTab("tasks")}
                />
              )}
              {g.items
                .filter((it) => ai || !isAiOnlyRoute(it.href))
                .map((it) => (
                  <ClinicalTile
                    key={it.title}
                    icon={it.icon}
                    tone={it.tone}
                    title={it.title}
                    detail={it.detail}
                    count={counts[it.title] || undefined}
                    onClick={() =>
                      ctx.open(<AppWebView title={it.title} href={it.href} onClose={ctx.close} />)
                    }
                  />
                ))}
            </div>
          </AppSection>
        ))}
      </AppPage>
    </>
  );
}

/** One square-ish tile in the Clinical grid: icon, name and a short line, with a count when due. */
function ClinicalTile({
  icon,
  tone,
  title,
  detail,
  count,
  onClick,
}: {
  icon: IconName;
  tone: BadgeTone;
  title: string;
  detail: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        cardSurface,
        "relative flex min-h-32 cursor-pointer flex-col items-start gap-3 p-3.5 text-left transition-transform duration-140 hover:shadow-overlay active:scale-[0.98]",
      )}
    >
      <IconBadge icon={icon} tone={tone} size={40} />
      {count ? (
        <span className="absolute top-3 right-3">
          <Tag tone="over">{count}</Tag>
        </span>
      ) : null}
      <span className="min-w-0">
        <span className="block type-app-row text-ink-900">{title}</span>
        <span className="mt-0.5 line-clamp-2 block text-caption text-ink-500">{detail}</span>
      </span>
    </button>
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
