"use client";

import { confirmSignOut } from "@/components/shell/sign-out-confirm";

import { PatientAiHome, PatientAskSheet, PatientCaregiverNotice } from "./enhance-patient";
import { useAiEnabled } from "@/components/ai/ai-switch";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/premium";
import { BrandMark, PhoneFrame } from "@/features/mobile/phone-frame";
import {
  AppCard,
  AppEmpty,
  AppLargeTitle,
  AppList,
  AppPage,
  AppRow,
  AppSheet,
  Glyph,
  MessageBanner,
  SkeletonHero,
  SkeletonList,
  type AppTab,
} from "@/features/mobile/ui";
import { api, useLiveEvents, useResource, useSession } from "@/lib/live/client";
import type {
  AppointmentDto,
  ClientHomeDto,
  MessageDto,
  PublicReferralDto,
  SessionUser,
  DemoAccount,
} from "@/lib/live/types";
import { PendingReferral, ReferralOverlay, SentCard, type SentReferral } from "./app-referral";
import { ErrorNote } from "./bits";
import { CancelVisitPanel } from "./cancel-visit";
import { ChatOverlay } from "./chat-overlay";
import { PatientDetailsCard, PatientSignInCard, RateVisitPanel } from "./patient-panels";
import { ConversationList, useConversations, useUnreadMessages } from "./conversations";
import { PatientHome } from "./patient-home";
import { PatientWelcome } from "./patient-welcome";
import { PatientProgress } from "./patient-progress";
import {
  type MeView,
  PortalCare,
  PortalForYou,
  PortalMe,
  PortalTiles,
  PortalVisits,
} from "./patient-portal";
import { SignInForm } from "./sign-in-form";
import { AppStarter } from "./app-starter";
import type { OpenRequest } from "./care-requests";
import { RegisterForm } from "./register-form";
import { QuickSignIn } from "@/features/mobile/quick-sign-in";

const tabs: AppTab[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "visits", label: "Visits", icon: "visits" },
  { id: "care", label: "My Care", icon: "care" },
  { id: "messages", label: "Messages", icon: "messages" },
];
// "Me" isn't a tab: the profile picture at the top of Home opens it, which leaves two tabs either
// side of the AI button in the middle.

const frame = {
  name: "Patient app",
  description:
    "For patients and families: what needs their attention, every visit, the plan their clinician shared, and their own details, documents and payments.",
  features: [
    "Sign in with your email: a password or a code",
    "Confirm, change or request visits",
    "Read your plan, log home activities, check in weekly",
    "Keep your details current; corrections go to staff",
    "Documents, uploads, invoices and referrals in one place",
  ],
};

export function ClientApp({ demoAccounts = [] }: { demoAccounts?: DemoAccount[] }) {
  const { user, loading, reload } = useSession();
  const [tab, setTab] = useState("home");
  /** The part of the Me tab a home shortcut asked for. */
  const [meView, setMeView] = useState<MeView>();
  /** "me/referrals" opens the Me tab on that part. */
  const go = (to: string) => {
    const [id = "home", view] = to.split("/");
    setMeView(view as MeView | undefined);
    setTab(id);
  };
  const [chat, setChat] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<AppointmentDto | null>(null);
  const [rating, setRating] = useState<AppointmentDto | null>(null);
  /** The referral form for a visitor, or a request from a signed-in account. */
  const [referring, setReferring] = useState<OpenRequest | "visitor" | null>(null);
  const [registering, setRegistering] = useState(false);
  // Ask Medisense, opened from the AI button in the middle of the tab bar while AI is on.
  const [asking, setAsking] = useState(false);
  const ai = useAiEnabled();
  const [sent, setSent] = useState<SentReferral | null>(null);
  const [pending, setPending] = useState<{
    referral: PublicReferralDto;
    email: string;
    code: string;
  } | null>(null);
  const [formKey, setFormKey] = useState(0);
  /** The sign-in sheet on the welcome screen, and which way in it opens on. */
  const [signingIn, setSigningIn] = useState<"sign-in" | "activate" | "email-code" | null>(null);
  const signedIn = user?.role === "client";
  const referralOverlay = referring ? (
    <ReferralOverlay
      ask={referring === "visitor" ? null : referring}
      onClose={() => setReferring(null)}
      onSent={(s) => {
        if (s) setSent(s);
        setReferring(null);
        setFormKey((k) => k + 1);
      }}
    />
  ) : undefined;
  const unread = useUnreadMessages(signedIn);
  const [banner, setBanner] = useState<MessageDto | null>(null);
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // A message from someone else, while that chat isn't open, slides in from the top.
  useLiveEvents((event) => {
    if (!signedIn || event.type !== "message") return;
    const m = event.payload.message;
    if (m.senderId === user.id || m.conversationId === chat) return;
    setBanner(m);
    clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 4_500);
  }, signedIn);
  useEffect(() => () => clearTimeout(bannerTimer.current), []);
  const tabsWithBadges = tabs.map((t) => (t.id === "messages" ? { ...t, badge: unread } : t));

  if (loading) {
    return (
      <PhoneFrame {...frame} kind="patient" tabs={tabs} active={tab} onTab={setTab}>
        <AppPage className="gap-3!">
          <SkeletonHero />
          <SkeletonList rows={3} />
        </AppPage>
      </PhoneFrame>
    );
  }

  if (!signedIn) {
    const signInSheet = signingIn ? (
      <AppSheet title="Welcome Back" onClose={() => setSigningIn(null)}>
        <SignInForm
          key={`${formKey}-${signingIn}`}
          initialMode={signingIn}
          initialEmail={sent?.appEmail ?? ""}
          initialCode={sent?.appCode ?? ""}
          onSignedIn={() => {
            setSigningIn(null);
            reload();
          }}
          onPending={(referral, c) => {
            setSigningIn(null);
            setPending({ referral, ...c });
          }}
        />
      </AppSheet>
    ) : undefined;
    return (
      <PhoneFrame
        {...frame}
        kind="patient"
        tabs={tabs}
        active="home"
        onTab={() => undefined}
        hideTabs
        overlay={
          referralOverlay ??
          (registering ? (
            <AppSheet title="Create an Account" onClose={() => setRegistering(false)}>
              <RegisterForm
                onDone={() => {
                  setRegistering(false);
                  setTab("home");
                  reload();
                }}
              />
            </AppSheet>
          ) : (
            signInSheet
          ))
        }
      >
        {pending ? (
          <>
            <p className="flex items-center gap-2 px-4 pt-3 text-app-brand font-bold tracking-tight text-ink-900">
              <BrandMark />
              Medisense
            </p>
            <AppLargeTitle eyebrow="Referral progress" title="Your Referral" />
            <AppPage className="gap-4! pt-4">
              {user && (
                <p className="rounded-control bg-watch-bg px-3 py-2 text-body text-watch">
                  You&apos;re signed in as staff. Sign in with a patient account to use this app.
                </p>
              )}
              <PendingReferral
                referral={pending.referral}
                onBack={() => setPending(null)}
                onRefresh={async () => {
                  const r = await api<{ pending?: boolean; referral?: PublicReferralDto }>(
                    "/api/auth/activate",
                    { body: { email: pending.email, code: pending.code } },
                  ).catch(() => null);
                  if (r?.referral) setPending({ ...pending, referral: r.referral });
                  else setPending(null);
                }}
              />
            </AppPage>
          </>
        ) : (
          <PatientWelcome
            staff={Boolean(user)}
            sent={
              sent && (
                <SentCard
                  sent={sent}
                  onUseCode={() => {
                    setFormKey((k) => k + 1);
                    setSigningIn("activate");
                  }}
                />
              )
            }
            quick={<QuickSignIn accounts={demoAccounts} onSignedIn={() => setTab("home")} />}
            onSignIn={() => setSigningIn("sign-in")}
            onEmailCode={() => setSigningIn("email-code")}
            onRegister={() => setRegistering(true)}
            onRefer={sent ? undefined : () => setReferring("visitor")}
          />
        )}
      </PhoneFrame>
    );
  }

  if (user.notPatient)
    return (
      <PhoneFrame
        {...frame}
        kind="patient"
        tabs={tabs}
        active="home"
        onTab={() => undefined}
        hideTabs
        overlay={referralOverlay}
      >
        <AppStarter user={user} onOpen={setReferring} onAccepted={reload} onSignedOut={reload} />
      </PhoneFrame>
    );

  return (
    <PhoneFrame
      {...frame}
      kind="patient"
      tabs={tabsWithBadges}
      active={tab}
      profile={{ name: user.name, kind: "patient" }}
      center={
        ai ? { label: "Ask Medisense", text: "Ask AI", onClick: () => setAsking(true) } : undefined
      }
      onTab={(id) => {
        go(id);
        setChat(null);
        setCancelling(null);
        setRating(null);
      }}
      overlay={
        <>
          {asking && !referralOverlay && (
            <PatientAskSheet
              onClose={() => setAsking(false)}
              onTab={(t) => {
                setAsking(false);
                go(t);
              }}
            />
          )}
          {referralOverlay ??
            (banner && !chat ? (
              <MessageBanner
                message={banner}
                onOpen={() => {
                  setChat(banner.conversationId);
                  setBanner(null);
                }}
                onDismiss={() => setBanner(null)}
              />
            ) : chat ? (
              <ChatOverlay conversationId={chat} myId={user.id} onBack={() => setChat(null)} />
            ) : rating ? (
              <AppSheet size="large" title="How was your visit?" onClose={() => setRating(null)}>
                <RateVisitPanel
                  visit={rating}
                  onClose={() => setRating(null)}
                  onDone={() => undefined}
                />
              </AppSheet>
            ) : cancelling ? (
              <AppSheet size="large" title="Cancel or Change" onClose={() => setCancelling(null)}>
                <CancelVisitPanel
                  visit={cancelling}
                  staff={false}
                  onClose={() => setCancelling(null)}
                  onChanged={() => undefined}
                />
              </AppSheet>
            ) : undefined)}
        </>
      }
    >
      <ClientTabs
        tab={tab}
        user={user}
        onChat={setChat}
        onCancel={setCancelling}
        onRate={setRating}
        onOpenVisits={() => setTab("visits")}
        onSignedOut={reload}
        onRefer={setReferring}
        onTab={go}
        meView={meView}
      />
    </PhoneFrame>
  );
}

function ClientTabs({
  tab,
  user,
  onChat,
  onCancel,
  onRate,
  onOpenVisits,
  onSignedOut,
  onRefer,
  onTab,
  meView,
}: {
  tab: string;
  user: SessionUser;
  onChat: (id: string) => void;
  onCancel: (visit: AppointmentDto) => void;
  onRate: (visit: AppointmentDto) => void;
  onOpenVisits: () => void;
  onSignedOut: () => void;
  onRefer: (ask: OpenRequest) => void;
  onTab: (tab: string) => void;
  meView?: MeView;
}) {
  const home = useResource<ClientHomeDto>(
    "/api/care/me",
    (e) => e.type === "care" || e.type === "notification",
  );
  const chats = useConversations();
  const [who, setWho] = useState("all");
  const first = user.name.split(" ")[0];

  if (home.error && !home.data)
    return (
      <div className="p-4">
        <ErrorNote message={home.error} onRetry={home.reload} />
      </div>
    );
  const data = home.data;

  if (tab === "visits") return <PortalVisits />;
  if (tab === "care") return <PortalCare progress={<PatientProgress data={data ?? null} bare />} />;

  if (tab === "messages") {
    const open = new Set(chats.data?.conversations.map((c) => c.id));
    // Care team members whose conversation isn't in the list yet.
    const others = data?.team.filter((t) => !t.conversationId || !open.has(t.conversationId)) ?? [];
    const none = chats.data?.conversations.length === 0;
    // A family account sees every linked patient's chats; the pills narrow to one person.
    const all = chats.data?.conversations;
    const people = [...new Set(all?.flatMap((c) => (c.patientName ? [c.patientName] : [])))];
    const shown = who === "all" ? all : all?.filter((c) => c.patientName === who);
    return (
      <>
        <header className="px-4 pt-3 pb-4">
          <h2 className="type-app-large text-ink-900">Messages</h2>
          <p className="mt-1 text-body text-ink-700">
            {people.length > 1 ? "Your family's care team" : "Your care team"}
          </p>
        </header>
        <AppPage className="gap-3!">
          {people.length > 1 && (
            <div
              role="group"
              aria-label="Show chats for"
              className="-mx-1 flex [scrollbar-width:none] gap-2 overflow-x-auto px-1 pb-1"
            >
              {["all", ...people].map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={who === p}
                  onClick={() => setWho(p)}
                  className={cn(
                    "h-11 flex-none cursor-pointer rounded-full border px-4 text-small font-semibold whitespace-nowrap active:scale-[0.98]",
                    who === p
                      ? "border-accent-fill bg-accent-fill text-on-accent"
                      : "border-border-strong bg-surface text-ink-700",
                  )}
                >
                  {p === "all" ? "All Family" : (p.split(" ")[0] ?? p)}
                </button>
              ))}
            </div>
          )}
          {none && others.length === 0 ? (
            <AppEmpty icon="messages" title="No messages yet">
              You can message your therapist here as soon as they accept. We&apos;ll let you know.
            </AppEmpty>
          ) : (
            !none && (
              <AppCard className="overflow-hidden p-0!">
                <ConversationList
                  conversations={shown}
                  error={chats.error}
                  loading={chats.loading}
                  onRetry={chats.reload}
                  selected={null}
                  onSelect={onChat}
                  emptyText="You can message your therapist once they accept."
                />
              </AppCard>
            )
          )}
          {others.length > 0 && (
            <AppList label="Your care team">
              {others.map((t) => (
                <AppRow
                  key={t.therapistName}
                  leading={<Avatar name={t.therapistName} size={48} />}
                  title={t.therapistName}
                  subtitle={
                    t.conversationId ? "Start a conversation" : "Messaging opens once they accept"
                  }
                  disabled={!t.conversationId}
                  onClick={() => t.conversationId && onChat(t.conversationId)}
                />
              ))}
            </AppList>
          )}
        </AppPage>
      </>
    );
  }

  if (tab === "me") {
    return (
      <PortalMe
        initialView={meView}
        onRequest={onRefer}
        footer={
          <>
            {data && (
              <PatientDetailsCard
                key={JSON.stringify([data.phone, data.emergencyContact])}
                home={data}
                onSaved={home.reload}
              />
            )}
            <PatientSignInCard />
            <button
              type="button"
              onClick={() => confirmSignOut(onSignedOut)}
              className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-app-body font-semibold text-over hover:bg-over-bg active:scale-[0.98]"
            >
              <Glyph icon="signOut" />
              Sign out
            </button>
          </>
        }
      />
    );
  }

  return (
    <PatientHome
      notice={<PatientCaregiverNotice />}
      assistant={<PatientAiHome onTab={onTab} />}
      tiles={<PortalTiles onTab={onTab} />}
      forYou={<PortalForYou onTab={onTab} toRate={data?.toRate ?? []} onRate={onRate} />}
      first={first ?? ""}
      data={data ?? null}
      conversations={chats.data?.conversations ?? []}
      onChat={onChat}
      onChange={onCancel}
      onOpenVisits={onOpenVisits}
      onTab={onTab}
    />
  );
}
