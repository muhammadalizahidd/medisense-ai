"use client";

import NextImage from "next/image";
import { PatientAiHome } from "./enhance-patient";
import {
  CalendarDays,
  ClipboardPlus,
  HeartPulse,
  House,
  LogOut,
  MessageCircle,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import {
  AppCard,
  AppEmpty,
  AppHeader,
  AppSection,
  AppSheet,
  BrandMark,
  IconBadge,
  PhoneFrame,
} from "@/features/mobile/phone-frame";
import { api, signOut, useLiveEvents, useResource, useSession } from "@/lib/live/client";
import type {
  AppointmentDto,
  ClientHomeDto,
  MessageDto,
  PublicReferralDto,
  SessionUser,
  DemoAccount,
} from "@/lib/live/types";
import { PendingReferral, ReferralOverlay, SentCard, type SentReferral } from "./app-referral";
import { ErrorNote, Skeleton } from "./bits";
import { CancelVisitPanel } from "./cancel-visit";
import { ChatOverlay } from "./chat-overlay";
import { PatientDetailsCard, PatientSignInCard, RateVisitPanel } from "./patient-panels";
import { ConversationList, useConversations, useUnreadMessages } from "./conversations";
import { PatientHome } from "./patient-home";
import { PatientProgress } from "./patient-progress";
import { type MeView, PortalCare, PortalHomeCards, PortalMe, PortalVisits } from "./patient-portal";
import { SignInForm } from "./sign-in-form";
import { QuickSignIn } from "@/features/mobile/quick-sign-in";

const tabs = [
  { id: "home", label: "Home", icon: House },
  { id: "visits", label: "Visits", icon: CalendarDays },
  { id: "care", label: "My care", icon: HeartPulse },
  { id: "messages", label: "Messages", icon: MessageCircle },
  { id: "me", label: "Me", icon: UserRound },
];

const frame = {
  name: "Patient app",
  description:
    "For patients and families: what needs their attention, every visit, the plan their clinician shared, and their own details, documents and payments.",
  features: [
    "Sign in with your MRN from the care team",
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
  const [referring, setReferring] = useState(false);
  const [sent, setSent] = useState<SentReferral | null>(null);
  const [pending, setPending] = useState<{
    referral: PublicReferralDto;
    email: string;
    code: string;
  } | null>(null);
  const [formKey, setFormKey] = useState(0);
  const signedIn = user?.role === "client";
  const referralOverlay = referring ? (
    <ReferralOverlay
      signedIn={signedIn}
      onClose={() => setReferring(false)}
      onSent={(s) => {
        setSent(s);
        setReferring(false);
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
      <PhoneFrame {...frame} tabs={tabs} active={tab} onTab={setTab}>
        <div className="p-4">
          <Skeleton className="h-40" />
        </div>
      </PhoneFrame>
    );
  }

  if (!signedIn) {
    return (
      <PhoneFrame
        {...frame}
        tabs={tabs}
        active="home"
        onTab={() => undefined}
        overlay={referralOverlay}
      >
        <AppHeader
          eyebrow={pending ? "Referral progress" : "Medisense"}
          title={pending ? "Your referral" : "Welcome"}
          aside={<BrandMark className="mt-1" />}
        />
        <div className="p-4">
          {user && (
            <p className="mb-3 rounded-control bg-watch-bg px-3 py-2 text-small text-watch">
              You&apos;re signed in as staff. Sign in with a patient account to use this app.
            </p>
          )}
          {pending ? (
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
          ) : (
            <>
              <WelcomeHero />
              {sent ? (
                <SentCard sent={sent} onUseCode={() => setFormKey((k) => k + 1)} />
              ) : (
                <button
                  type="button"
                  onClick={() => setReferring(true)}
                  className="relative mb-3 flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-card bg-accent-fill p-4 text-left text-on-accent shadow-lift active:scale-99"
                >
                  <ClipboardPlus
                    className="pointer-events-none absolute -top-2 right-3 size-20 opacity-10"
                    aria-hidden="true"
                  />
                  <ClipboardPlus className="size-6 flex-none" aria-hidden="true" />
                  <span className="relative">
                    <span className="block type-app-card">New to Medisense?</span>
                    <span className="block text-small text-on-accent/85">
                      Make a referral. No account needed.
                    </span>
                  </span>
                </button>
              )}
              <AppCard>
                <SignInForm
                  key={formKey}
                  initialMode="activate"
                  initialEmail={sent?.appEmail ?? ""}
                  initialCode={sent?.appCode ?? ""}
                  onSignedIn={() => reload()}
                  onPending={(referral, c) => setPending({ referral, ...c })}
                />
              </AppCard>
              <QuickSignIn accounts={demoAccounts} onSignedIn={() => setTab("home")} />
            </>
          )}
        </div>
      </PhoneFrame>
    );
  }

  return (
    <PhoneFrame
      {...frame}
      tabs={tabsWithBadges}
      active={tab}
      onTab={(id) => {
        go(id);
        setChat(null);
        setCancelling(null);
        setRating(null);
      }}
      overlay={
        referralOverlay ??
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
          <AppSheet title="How was your visit?" onClose={() => setRating(null)}>
            <RateVisitPanel
              visit={rating}
              onClose={() => setRating(null)}
              onDone={() => undefined}
            />
          </AppSheet>
        ) : cancelling ? (
          <AppSheet title="Cancel or change" onClose={() => setCancelling(null)}>
            <CancelVisitPanel
              visit={cancelling}
              staff={false}
              onClose={() => setCancelling(null)}
              onChanged={() => undefined}
            />
          </AppSheet>
        ) : undefined)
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
        onRefer={() => setReferring(true)}
        onTab={go}
        meView={meView}
        sent={sent}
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
  sent,
}: {
  tab: string;
  user: SessionUser;
  onChat: (id: string) => void;
  onCancel: (visit: AppointmentDto) => void;
  onRate: (visit: AppointmentDto) => void;
  onOpenVisits: () => void;
  onSignedOut: () => void;
  onRefer: () => void;
  onTab: (tab: string) => void;
  meView?: MeView;
  sent: SentReferral | null;
}) {
  const home = useResource<ClientHomeDto>(
    "/api/care/me",
    (e) => e.type === "care" || e.type === "notification",
  );
  const chats = useConversations();
  const first = user.name.split(" ")[0];

  if (home.error && !home.data)
    return (
      <div className="p-4 pt-12">
        <ErrorNote message={home.error} onRetry={home.reload} />
      </div>
    );
  const data = home.data;

  if (tab === "visits") return <PortalVisits />;
  if (tab === "care") return <PortalCare progress={<PatientProgress data={data ?? null} bare />} />;

  if (tab === "messages") {
    return (
      <>
        <AppHeader eyebrow="Messages" title="Your care team" />
        <div className="px-4 pb-4">
          {data && data.team.length > 0 && (
            <ul className="no-scrollbar -mx-4 mb-4 flex gap-3 overflow-x-auto px-4">
              {data.team.map((t) => (
                <li
                  key={t.therapistName}
                  className="flex w-40 flex-none flex-col items-center rounded-card border border-border bg-surface px-3 pt-4 pb-3 text-center"
                >
                  <Avatar name={t.therapistName} size={56} />
                  <p className="mt-2 w-full truncate text-small font-semibold">{t.therapistName}</p>
                  <p className="text-caption text-ink-500">{t.discipline}</p>
                  <button
                    type="button"
                    disabled={!t.conversationId}
                    onClick={() => t.conversationId && onChat(t.conversationId)}
                    className="mt-3 flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-accent-tint text-small font-semibold text-accent active:scale-95 disabled:opacity-50"
                  >
                    <MessageCircle className="size-3.5" aria-hidden="true" /> Message
                  </button>
                </li>
              ))}
            </ul>
          )}
          <AppSection title="Conversations" />
          {chats.data && chats.data.conversations.length === 0 ? (
            <AppEmpty icon={MessageCircle} title="No messages yet">
              You can message your therapist here as soon as they accept. We&apos;ll let you know.
            </AppEmpty>
          ) : (
            <AppCard className="overflow-hidden p-0!">
              <ConversationList
                conversations={chats.data?.conversations}
                error={chats.error}
                loading={chats.loading}
                onRetry={chats.reload}
                selected={null}
                onSelect={onChat}
                emptyText="You can message your therapist once they accept."
              />
            </AppCard>
          )}
        </div>
      </>
    );
  }

  if (tab === "me") {
    return (
      <PortalMe
        initialView={meView}
        footer={
          <>
            <AppSection title="More" />
            {data && (
              <PatientDetailsCard
                key={JSON.stringify([data.phone, data.emergencyContact])}
                home={data}
                onSaved={home.reload}
              />
            )}
            <PatientSignInCard />
            <AppCard title="Need another service?">
              <p className="mb-3 text-small text-ink-700">
                {sent
                  ? `Referral ${sent.reference} sent. The care team will be in touch.`
                  : "Ask for another therapy or assessment, for you or someone you care for."}
              </p>
              <Button className="w-full" onClick={onRefer}>
                <ClipboardPlus className="size-4" aria-hidden="true" />
                Request another service
              </Button>
            </AppCard>
            <Button
              variant="danger"
              className="w-full"
              onClick={async () => {
                await signOut();
                onSignedOut();
              }}
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
          </>
        }
      />
    );
  }

  return (
    <PatientHome
      top={
        <>
          <PatientAiHome onTab={onTab} />
          <PortalHomeCards onTab={onTab} />
        </>
      }
      first={first ?? ""}
      data={data ?? null}
      conversations={chats.data?.conversations ?? []}
      onChat={onChat}
      onChange={onCancel}
      onRate={onRate}
      onOpenVisits={onOpenVisits}
      onTab={onTab}
    />
  );
}

/** A new message slides in at the top of the phone; tap to open the conversation. */
function MessageBanner({
  message,
  onOpen,
  onDismiss,
}: {
  message: MessageDto;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="banner-in absolute inset-x-2.5 top-12 z-40" role="status">
      <div className="flex items-center gap-3 rounded-card bg-surface p-3 shadow-overlay ring-1 ring-border">
        <button
          type="button"
          onClick={onOpen}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
        >
          <Avatar name={message.senderName || "Therapist"} size={38} />
          <span className="min-w-0 flex-1">
            <span className="block text-caption font-semibold">{message.senderName}</span>
            <span className="block truncate text-small text-ink-700">{message.body}</span>
          </span>
        </button>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="flex size-7 flex-none cursor-pointer items-center justify-center rounded-full text-ink-500 hover:bg-canvas"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** The top of the patient sign-in screen: a warm photo, the Medisense mark and what the app does. */
function WelcomeHero() {
  const features = [
    { icon: CalendarDays, label: "Your visits" },
    { icon: MessageCircle, label: "Message your team" },
    { icon: HeartPulse, label: "Your progress" },
  ];
  return (
    <section className="mb-3 overflow-hidden rounded-card border border-border bg-surface">
      <div className="relative h-40 sm:h-48">
        <NextImage
          src="/images/tiles/new-patients.jpg"
          alt=""
          fill
          priority
          sizes="(min-width: 48rem) 720px, 100vw"
          className="object-cover"
        />
      </div>
      <div className="flex flex-col gap-3 p-4">
        <div>
          <h2 className="type-app-title text-ink-900">Your care, all in one place</h2>
          <p className="mt-0.5 text-small text-ink-700">
            See your visits, message your care team and follow your progress, from your phone.
          </p>
        </div>
        <ul className="grid grid-cols-3 gap-2">
          {features.map(({ icon: Icon, label }) => (
            <li key={label} className="flex flex-col items-center gap-1.5 text-center">
              <IconBadge icon={Icon} tone="accent" size={44} />
              <span className="text-caption font-semibold text-ink-900">{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
