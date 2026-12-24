"use client";

import { confirmSignOut } from "@/components/shell/sign-out-confirm";

import {
  ArrowRight,
  CalendarCheck,
  Check,
  ChevronsUpDown,
  ChevronDown,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileText,
  HeartHandshake,
  Mail,
  Phone,
  Receipt,
  Upload,
  Baby,
  Building2,
  House,
  School,
  LogOut,
  MapPin,
  MessageCircle,
  Monitor,
  ShieldCheck,
  Smartphone,
  Target,
  Flag,
  ShieldAlert,
  UserPlus,
  UserRound,
  Users,
  Video,
  type LucideIcon,
  CircleAlert,
  CircleCheck,
  Inbox,
  Landmark,
  Wallet,
  CircleX,
  CircleDashed,
  KeyRound,
  Bell,
  Hourglass,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { WelcomeHero } from "@/components/shell/welcome-hero";
import { PageGuideButton } from "@/components/shell/page-guide";
import { ThemeMenu } from "@/components/shell/theme-menu";
import { useAiEnabled } from "@/components/ai/ai-switch";
import { AiGlyph } from "@/features/mobile/ai-glyph";
import { PatientAssistant, usePatientEnhance } from "./enhance-patient";
import { PasswordForm, usePatientSignIn } from "./patient-panels";
import { usePortalLook } from "./portal-look";
import { MedisenseMark } from "@/components/ui/brand";
import { Paged } from "@/components/ui/table-pager";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tag, type TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, ApiError, useNow, useResource, useSession } from "@/lib/live/client";
import {
  linkRelationships,
  type AccessScope,
  type FamilyDto,
  type FamilyPatientDto,
} from "@/lib/live/family";
import type { PortalAppointment, PortalDto, PortalPlan } from "@/lib/live/portal";
import { relativeTime, shortDate, slotLabel, timeOfDay, birthDate } from "@/lib/live/time";
import type { ClientHomeDto } from "@/lib/live/types";
import { FamilyFlowPanel } from "@/features/admin-flow/family-flow";
import { EmptyNote, ErrorNote, Skeleton } from "./bits";
import { ChatThread } from "./chat-thread";
import { useConversations } from "./conversations";
import { MyRequests, RequestButtons, useCareRequests, type OpenRequest } from "./care-requests";
import { TextArea, TextField } from "./form-bits";
import { PatientStarter, RequestSheet } from "./patient-starter";

/* -------------------------------------------------------------------- navigation */

type View =
  | "home"
  | "family"
  | "appointments"
  | "telehealth"
  | "care"
  | "documents"
  | "messages"
  | "payments"
  | "referrals"
  | "account";

const NAV: { id: View; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Home", icon: House },
  { id: "family", label: "My family", icon: Users },
  { id: "appointments", label: "Appointments", icon: CalendarDays },
  { id: "telehealth", label: "Telehealth", icon: Video },
  { id: "care", label: "Care plan and goals", icon: Target },
  { id: "documents", label: "Documents and reports", icon: FileText },
  { id: "messages", label: "Messages", icon: MessageCircle },
  { id: "payments", label: "Funding and payments", icon: CreditCard },
  { id: "referrals", label: "Referrals", icon: ClipboardList },
  { id: "account", label: "Account and security", icon: ShieldCheck },
];

/** The module each page needs when looking at a linked patient. */
const VIEW_SCOPE: Partial<Record<View, AccessScope>> = {
  appointments: "Appointments",
  telehealth: "Telehealth",
  care: "Care plan",
  documents: "Documents",
  messages: "Messages",
  payments: "Payments",
};

const TITLES: Record<View, { title: string; line: string }> = {
  home: { title: "Home", line: "" },
  family: {
    title: "My family",
    line: "Everyone on your account, and your requests to add someone.",
  },
  appointments: {
    title: "Appointments",
    line: "Every visit: confirm, change or ask for a new one.",
  },
  telehealth: {
    title: "Telehealth",
    line: "Video visits open here a few minutes before they start.",
  },
  care: {
    title: "Care plan and goals",
    line: "The plan your therapist shared with you, and how each goal is going.",
  },
  documents: {
    title: "Documents and reports",
    line: "Letters, reports and forms shared with you, and what you've uploaded.",
  },
  messages: { title: "Messages", line: "Secure messages with your care team." },
  payments: { title: "Funding and payments", line: "Your funding, invoices and receipts." },
  referrals: { title: "Referrals", line: "Ask for care, and see what we still need." },
  account: {
    title: "Account and security",
    line: "Your details, how we contact you, and who can see your record.",
  },
};

/** The open page, kept in the address (?view=…) so refresh and back work. */
/**
 * The page in the address: /patient/home, /patient/appointments and so on. Switching pages pushes
 * the address without a reload; Next keeps usePathname in step, so links, Back and Forward work.
 */
function useView() {
  const pathname = usePathname();
  const wanted = pathname.split("/")[2] ?? "";
  const view: View = NAV.some((n) => n.id === wanted) ? (wanted as View) : "home";
  const setView = useCallback((next: View) => {
    window.history.pushState(null, "", `/patient/${next}`);
    window.scrollTo({ top: 0 });
  }, []);
  return [view, setView] as const;
}

const money = (n: number) =>
  new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(n);

async function act(body: Record<string, unknown>, reload: () => void, done?: string) {
  try {
    const r = await api<{ message: string }>("/api/patient/portal", { body });
    toast(done ?? r.message, { tone: "success" });
    reload();
    return true;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : "That didn't go through. Try again.", {
      tone: "error",
    });
    return false;
  }
}

/* -------------------------------------------------------------------- shell */

export function PatientWebPortal() {
  const { user, loading, reload: reloadUser } = useSession();
  const [view, setView] = useView();
  const [look, setLook] = usePortalLook();
  const [asking, setAsking] = useState(false);
  const isUser = user?.role === "client";
  // Someone who isn't a patient, and manages nobody yet, has no record to load.
  const signedIn = isUser && !user.notPatient;
  const home = useResource<ClientHomeDto>(signedIn ? "/api/care/me" : null, (e) =>
    ["care", "notification"].includes(e.type),
  );
  const portal = useResource<PortalDto>(
    signedIn ? "/api/patient/portal" : null,
    (e) => e.type === "care",
  );
  const chats = useConversations(signedIn);
  const family = useResource<FamilyDto>(
    signedIn ? "/api/me/patients" : null,
    (e) => e.type === "care",
  );
  const patients = family.data?.patients ?? [];
  const viewing = patients.find((x) => x.active);
  // On a linked patient, only the pages staff shared are offered (the server enforces it too).
  const allowed = (v: View) => {
    if (v === "family") return family.data?.main !== false;
    const need = VIEW_SCOPE[v];
    return !need || !viewing?.scope || viewing.scope.includes(need);
  };
  const unread = (chats.data?.conversations ?? []).reduce((n, c) => n + c.unread, 0);
  const newDocs = (portal.data?.documents ?? []).filter((d) => d.unread).length;
  const due = (portal.data?.invoices ?? []).reduce((n, i) => n + i.due, 0);

  if (loading)
    return (
      <div className="p-10">
        <Skeleton className="h-64" />
      </div>
    );
  if (isUser && !signedIn) return <PatientStarter user={user} onAccepted={reloadUser} />;
  if (!signedIn) {
    return (
      <main className="grid min-h-dvh place-items-center bg-page p-6">
        <div className="max-w-md rounded-card border border-border bg-surface p-8 text-center shadow-lift">
          <h1 className="type-display text-h2">Patient portal</h1>
          <p className="mt-2 text-small text-ink-700">
            {user
              ? "You're signed in as staff. The patient portal is for patients and their families."
              : "Sign in to see your visits, care plan, documents and messages."}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <a
              href="/login?switch=1"
              className="inline-flex h-10 items-center rounded-control bg-accent-fill px-4 text-small font-semibold text-on-accent hover:bg-accent-fill-hover hover:text-on-accent hover:no-underline"
            >
              {user ? "Switch account" : "Sign in"}
            </a>
          </div>
        </div>
      </main>
    );
  }

  const badges: Partial<Record<View, number>> = { messages: unread, documents: newDocs };
  const page = TITLES[view];
  return (
    // The patient app's palette (navy, sky teal and pink) and typeface, unless the person picked
    // another theme from Appearance; then the portal follows that theme like the rest of the site.
    <div
      data-app-kind={look === "medisense" ? "patient" : undefined}
      className="min-h-dvh bg-page font-sans lg:grid lg:grid-cols-[288px_minmax(0,1fr)]"
    >
      <aside className="border-r border-sidebar-border bg-sidebar text-sidebar-ink lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-center gap-3 px-6 pt-6 pb-5">
          <MedisenseMark className="h-9 w-10" />
          <span>
            <span className="block text-section font-extrabold tracking-tight text-sidebar-ink">
              Medisense
            </span>
            <span className="block text-caption font-semibold tracking-[0.18em] text-sidebar-muted uppercase">
              Patient portal
            </span>
          </span>
        </div>
        <PatientSwitcher
          patients={patients}
          fallbackName={home.data?.name ?? user.name}
          fallbackMrn={home.data?.mrn ?? portal.data?.profile.mrn ?? ""}
          onManage={() => setView("family")}
        />
        <nav
          aria-label="Portal"
          className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-y-auto"
        >
          {NAV.filter((n) => allowed(n.id)).map((n) => {
            const on = view === n.id;
            const count = badges[n.id] ?? 0;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => setView(n.id)}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex h-10 flex-none cursor-pointer items-center gap-3 rounded-control px-3 text-left text-small font-medium whitespace-nowrap transition-colors",
                  on
                    ? "bg-accent-fill text-on-accent shadow-lift"
                    : "text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-ink",
                )}
              >
                <n.icon className="size-4.5 flex-none" aria-hidden="true" />
                <span className="flex-1">{n.label}</span>
                {count > 0 && (
                  <span
                    className={cn(
                      "grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-caption font-semibold",
                      on ? "bg-on-accent/20 text-on-accent" : "bg-over text-on-accent",
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="hidden flex-col gap-1 border-t border-sidebar-border p-3 lg:flex">
          <button
            type="button"
            onClick={() => confirmSignOut(() => window.location.replace("/login"))}
            className="flex h-10 cursor-pointer items-center gap-3 rounded-control px-3 text-left text-small font-medium text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-ink"
          >
            <LogOut className="size-4.5" aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>

      <main className="w-full min-w-0 px-4 pt-4 pb-18 md:px-6 md:pt-5 xl:px-10">
        <PortalTopBar
          page={view === "home" ? "Home" : page.title}
          name={user.name}
          email={user.email}
          viewing={
            viewing &&
            viewing.relationship !== "Self" &&
            patients.some((x) => x.relationship === "Self")
              ? viewing.name
              : null
          }
          onAccount={() => setView("account")}
          brand={{
            active: look === "medisense",
            onChange: (on) => setLook(on ? "medisense" : "theme"),
          }}
          onAsk={() => setAsking(true)}
        />
        {asking && <PortalAssistant onClose={() => setAsking(false)} onView={setView} />}
        {view !== "home" && (
          <PageBanner
            icon={NAV.find((n) => n.id === view)?.icon ?? House}
            title={page.title}
            line={page.line}
            visits={portal.data?.appointments ?? []}
            action={view === "account" ? <PasswordAction /> : undefined}
          />
        )}
        {(home.error && !home.data) || (portal.error && !portal.data) ? (
          <ErrorNote
            message={home.error ?? portal.error ?? "Couldn't load your portal."}
            onRetry={() => {
              home.reload();
              portal.reload();
            }}
          />
        ) : !home.data || !portal.data ? (
          <div className="flex flex-col gap-6">
            <Skeleton className="h-36" />
            <div className="grid gap-6 lg:grid-cols-3">
              <Skeleton className="h-64 lg:col-span-2" />
              <Skeleton className="h-64" />
            </div>
          </div>
        ) : !allowed(view) ? (
          <EmptyNote title="Not shared with you.">
            {viewing?.name ?? "This patient"}&apos;s {TITLES[view].title.toLowerCase()} isn&apos;t
            part of the access Medisense approved for you.
          </EmptyNote>
        ) : view === "family" ? (
          <MyPatientsView family={family.data} reload={family.reload} />
        ) : view === "home" ? (
          <HomeView
            home={home.data}
            d={portal.data}
            unread={unread}
            due={due}
            go={setView}
            reload={portal.reload}
          />
        ) : view === "appointments" ? (
          <>
            <FamilyFlowPanel show="visits" />
            <AppointmentsView d={portal.data} reload={portal.reload} />
          </>
        ) : view === "telehealth" ? (
          <TelehealthView d={portal.data} />
        ) : view === "care" ? (
          <>
            <FamilyFlowPanel show="updates" />
            <CareView d={portal.data} reload={portal.reload} />
          </>
        ) : view === "documents" ? (
          <DocumentsView d={portal.data} reload={portal.reload} />
        ) : view === "messages" ? (
          <MessagesView myId={user.id} />
        ) : view === "payments" ? (
          <PaymentsView d={portal.data} />
        ) : view === "referrals" ? (
          <ReferralsView d={portal.data} reload={portal.reload} />
        ) : (
          <AccountView d={portal.data} name={user.name} />
        )}
      </main>
    </div>
  );
}

/* -------------------------------------------------------------------- top bar */

/** Breadcrumb on the left; the Guide and the person's menu in the top right, on every page. */
function PortalTopBar({
  page,
  name,
  email,
  viewing,
  onAccount,
  brand,
  onAsk,
}: {
  page: string;
  name: string;
  email: string;
  viewing: string | null;
  onAccount: () => void;
  brand: { active: boolean; onChange: (on: boolean) => void };
  onAsk: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ai = useAiEnabled();
  return (
    <div className="sticky top-0 z-30 -mx-4 -mt-4 mb-6 flex h-16 items-center justify-between gap-4 border-b-2 border-accent-fill bg-surface px-4 text-ink-900 shadow-lift md:-mx-6 md:-mt-5 md:px-6 xl:-mx-10 xl:px-10">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-small">
        <House className="size-4 flex-none text-accent" aria-hidden="true" />
        <span className="hidden text-ink-500 sm:inline">Patient portal</span>
        <ChevronRight
          className="hidden size-3.5 flex-none text-ink-400 sm:block"
          aria-hidden="true"
        />
        <span className="truncate font-semibold text-ink-900" aria-current="page">
          {page}
        </span>
        {viewing && (
          <button
            type="button"
            onClick={() => void switchTo(null)}
            title="Back to your own record"
            className="group ml-1 hidden cursor-pointer items-center gap-1.5 truncate rounded-full bg-accent-tint px-2.5 py-0.5 text-caption font-semibold text-accent transition-colors hover:bg-accent-fill hover:text-on-accent md:inline-flex"
          >
            Viewing {viewing}
            <X className="size-3" aria-hidden="true" />
            <span className="sr-only">: back to your own record</span>
          </button>
        )}
      </nav>
      <div className="flex flex-none items-center gap-1.5">
        <Link
          href="/mobile/patient"
          title="Open the mobile app"
          aria-label="Mobile app"
          className="flex h-9 items-center gap-1.5 rounded-control px-2 text-small font-medium text-ink-700 transition-colors hover:bg-sunken hover:text-ink-900 hover:no-underline"
        >
          <Smartphone className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden whitespace-nowrap xl:inline">Mobile app</span>
        </Link>
        <button
          type="button"
          onClick={onAsk}
          title={ai ? "Ask about your visits, plan and invoices" : "Book or change a visit"}
          className="flex h-9 cursor-pointer items-center gap-2 rounded-full bg-accent-fill px-3.5 text-small font-semibold text-on-accent shadow-lift transition-transform duration-140 hover:scale-[1.03] hover:bg-accent-fill-hover active:scale-[0.98]"
        >
          {ai ? (
            <AiGlyph size={16} aria-hidden="true" />
          ) : (
            <CalendarDays className="size-4" aria-hidden="true" />
          )}
          <span className="hidden whitespace-nowrap md:inline">
            {ai ? "Ask Medisense" : "Book a visit"}
          </span>
        </button>
        <ThemeMenu brand={brand} />
        <PageGuideButton />
        <span className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
        <div className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex cursor-pointer items-center gap-2.5 rounded-full border border-border bg-surface py-1 pr-3 pl-1 transition-colors hover:border-accent hover:bg-accent-tint"
          >
            <Avatar name={name} size={32} kind="patient" />
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-small font-semibold text-ink-900">{name}</span>
              <span className="block text-caption text-ink-500">Patient</span>
            </span>
            <ChevronDown className="size-4 text-ink-500" aria-hidden="true" />
          </button>
          {open && (
            <div
              role="menu"
              className="absolute top-full right-0 z-40 mt-2 w-64 rounded-card border border-border bg-raised p-1.5 shadow-overlay"
            >
              <div className="border-b border-border px-3 pt-2 pb-3">
                <p className="truncate text-small font-semibold text-ink-900">{name}</p>
                <p className="truncate text-caption text-ink-500">{email}</p>
              </div>
              {(
                [[ShieldCheck, "Account and security", onAccount]] as [
                  LucideIcon,
                  string,
                  () => void,
                ][]
              ).map(([Icon, label, go]) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    go();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-control px-3 py-2 text-left text-small text-ink-700 hover:bg-accent-tint hover:text-accent"
                >
                  <Icon className="size-4" aria-hidden="true" /> {label}
                </button>
              ))}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  confirmSignOut(() => window.location.replace("/login"));
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-control px-3 py-2 text-left text-small text-ink-700 hover:bg-over-bg hover:text-over"
              >
                <LogOut className="size-4" aria-hidden="true" /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- visit types */

type VisitKind = { label: string; icon: LucideIcon; chip: string };

/** How a visit happens, named the way patients say it, with one colour per kind. */
function visitKind(mode: string): VisitKind {
  const m = mode.toLowerCase();
  if (/tele|video/.test(m))
    return { label: "Telehealth", icon: Video, chip: "bg-kind-violet/12 text-kind-violet" };
  if (/^home/.test(m))
    return { label: "Home visit", icon: House, chip: "bg-accent-tint text-accent" };
  if (/school/.test(m))
    return { label: "School visit", icon: School, chip: "bg-kind-blue/12 text-kind-blue" };
  if (/daycare/.test(m))
    return { label: "Daycare", icon: Baby, chip: "bg-kind-orange/12 text-kind-orange" };
  if (/day program/.test(m))
    return { label: "Day Program", icon: Users, chip: "bg-kind-teal/12 text-kind-teal" };
  if (/clinic/.test(m))
    return { label: "Clinic", icon: Building2, chip: "bg-kind-blue/12 text-kind-blue" };
  return { label: "Community", icon: MapPin, chip: "bg-sunken text-ink-700" };
}

function VisitKindChip({ mode, onAccent = false }: { mode: string; onAccent?: boolean }) {
  const k = visitKind(mode);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-semibold whitespace-nowrap",
        onAccent ? "bg-on-accent/15 text-on-accent" : k.chip,
      )}
    >
      <k.icon className="size-3.5" aria-hidden="true" />
      {k.label}
    </span>
  );
}

/** Visits grouped by kind, most first: upcoming and completed counts for each. */
function visitMix(visits: PortalAppointment[]) {
  const by = new Map<string, { kind: VisitKind; upcoming: number; done: number }>();
  for (const v of visits) {
    const kind = visitKind(v.mode);
    const row = by.get(kind.label) ?? { kind, upcoming: 0, done: 0 };
    if (v.status === "Upcoming") row.upcoming += 1;
    else if (v.status === "Completed") row.done += 1;
    by.set(kind.label, row);
  }
  return [...by.values()]
    .filter((r) => r.upcoming + r.done > 0)
    .sort((a, b) => b.upcoming + b.done - (a.upcoming + a.done));
}

/**
 * The coloured banner at the top of every portal page, like Home's welcome: the page, what it is
 * for, and the person's upcoming visits by kind (home visits, telehealth and so on).
 */
function PageBanner({
  icon: Icon,
  title,
  line,
  visits,
  action,
}: {
  icon: LucideIcon;
  title: string;
  line: string;
  visits: PortalAppointment[];
  /** A page's main action, shown on the right instead of the visit types. */
  action?: ReactNode;
}) {
  const mix = action ? [] : visitMix(visits).filter((r) => r.upcoming > 0);
  return (
    <section
      aria-label={title}
      className="relative isolate mb-7 overflow-hidden rounded-card bg-accent-fill text-on-accent"
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-16 -z-10 h-[360px] w-[360px] text-on-accent opacity-[0.07]"
        viewBox="0 0 420 420"
        fill="none"
      >
        <circle cx="210" cy="210" r="200" stroke="currentColor" strokeWidth="36" />
        <circle cx="210" cy="210" r="120" stroke="currentColor" strokeWidth="24" />
        <circle cx="210" cy="210" r="48" fill="currentColor" />
      </svg>
      <div className="flex flex-col gap-4 px-6 py-5 md:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid size-13 flex-none place-items-center rounded-card bg-on-accent/15">
            <Icon className="size-6" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <h1 className="text-h2 leading-tight font-bold tracking-tight">{title}</h1>
            <p className="mt-0.5 text-small text-on-accent/85">{line}</p>
          </span>
        </div>
        {action}
        {mix.length > 0 && (
          <div className="flex flex-col gap-2 lg:items-end">
            <span className="text-caption font-semibold tracking-wide text-on-accent/75 uppercase">
              Upcoming visits by type
            </span>
            <ul className="flex flex-wrap gap-2 lg:justify-end">
              {mix.slice(0, 4).map(({ kind, upcoming }) => (
                <li
                  key={kind.label}
                  className="inline-flex items-center gap-2 rounded-full bg-surface py-1 pr-3 pl-1 text-small font-semibold text-ink-900 shadow-lift"
                >
                  <span className={cn("grid size-7 place-items-center rounded-full", kind.chip)}>
                    <kind.icon className="size-3.5" aria-hidden="true" />
                  </span>
                  {kind.label}
                  <span className="text-accent tabular-nums">{upcoming}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/** Home: every kind of visit the person has, as coloured tiles with upcoming and done counts. */
function VisitTypes({ visits, onOpen }: { visits: PortalAppointment[]; onOpen: () => void }) {
  const mix = visitMix(visits);
  if (mix.length === 0) return null;
  return (
    <section aria-labelledby="types-title">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="types-title" className="text-section font-semibold text-ink-900">
          How you&apos;re seen
        </h2>
        <button
          type="button"
          onClick={onOpen}
          className="flex cursor-pointer items-center gap-1 text-caption font-semibold text-accent"
        >
          All appointments <ChevronRight className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
        {mix.slice(0, 4).map(({ kind, upcoming, done }) => {
          const total = upcoming + done;
          const pct = total ? Math.round((done / total) * 100) : 0;
          return (
            <li
              key={kind.label}
              className="flex h-full flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-lift"
            >
              <div className="flex items-center gap-4">
                <span
                  className={cn(
                    "grid size-12 flex-none place-items-center rounded-card",
                    kind.chip,
                  )}
                >
                  <kind.icon className="size-6" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-section font-semibold text-ink-900">
                    {kind.label}
                  </span>
                  <span className="block text-caption text-ink-500">
                    {total} visit{total === 1 ? "" : "s"} in all
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <span className="rounded-control bg-sunken px-3 py-2">
                  <span className="block text-h2 leading-none font-semibold text-ink-900 tabular-nums">
                    {upcoming}
                  </span>
                  <span className="text-caption text-ink-500">upcoming</span>
                </span>
                <span className="rounded-control bg-sunken px-3 py-2">
                  <span className="block text-h2 leading-none font-semibold text-ink-900 tabular-nums">
                    {done}
                  </span>
                  <span className="text-caption text-ink-500">done</span>
                </span>
              </div>
              <div>
                <div className="h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-accent-fill"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1 text-caption text-ink-500">{pct}% of these visits done</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* -------------------------------------------------------------------- assistant */

/** Where an answer's action button leads in the portal. */
const ASSIST_VIEW: Record<string, View> = {
  care: "care",
  messages: "messages",
  invoice: "payments",
  claim: "payments",
  payments: "payments",
  documents: "documents",
  upload: "documents",
  visits: "appointments",
  appointments: "appointments",
  telehealth: "telehealth",
};

/**
 * Ask Medisense in the web portal: the same assistant as the patient app (answers from the
 * patient's own records, plus the guided booking agent), in a side panel. With AI off only the
 * booking agent is offered.
 */
function PortalAssistant({ onClose, onView }: { onClose: () => void; onView: (v: View) => void }) {
  const r = usePatientEnhance();
  const ai = useAiEnabled();
  return (
    <Sheet
      title={ai ? "Ask Medisense" : "Book or change a visit"}
      description={
        ai ? "Answers from your own Medisense records, with a link to where you act." : undefined
      }
      onClose={onClose}
      size="lg"
      fluid
    >
      <div className="-mx-1.5 flex h-[68vh] flex-col overflow-y-auto px-1.5 pt-0.5 pb-2">
        {r.data?.accessDenied ? (
          <p className="text-small text-ink-700">{r.data.accessDenied}</p>
        ) : !r.data ? (
          <div role="status" aria-label="Loading" className="flex flex-col gap-3">
            <Skeleton className="h-10 rounded-full" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : (
          <PatientAssistant
            d={r.data}
            reload={r.reload}
            onAction={(t) => {
              onClose();
              onView(ASSIST_VIEW[t] ?? "home");
            }}
          />
        )}
      </div>
    </Sheet>
  );
}

/* -------------------------------------------------------------------- family */

/** Switch the session to another patient on this account, then load everything for them. */
async function switchTo(clientId: string | null) {
  try {
    await api("/api/me/patients/active", { body: { clientId } });
    window.location.replace(window.location.pathname);
  } catch (e) {
    toast(e instanceof ApiError ? e.message : "Couldn't switch patient.", { tone: "error" });
  }
}

function PatientSwitcher({
  patients,
  fallbackName,
  fallbackMrn,
  onManage,
}: {
  patients: FamilyPatientDto[];
  fallbackName: string;
  fallbackMrn: string;
  onManage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const current = patients.find((x) => x.active);
  const many = patients.length > 1;
  return (
    <div className="relative mx-4 mb-4">
      <button
        type="button"
        onClick={() => (many ? setOpen(!open) : onManage())}
        aria-expanded={many ? open : undefined}
        className="flex w-full cursor-pointer items-center gap-3 rounded-card border border-sidebar-border bg-sidebar-hover p-3 text-left transition-colors hover:border-accent-fill"
      >
        <Avatar name={current?.name ?? fallbackName} size={44} kind="patient" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-small font-semibold text-sidebar-ink">
            {current?.name ?? fallbackName}
          </span>
          <span className="block truncate font-mono text-caption text-sidebar-muted">
            {current?.mrn ?? fallbackMrn}
          </span>
        </span>
        {many && (
          <ChevronsUpDown className="size-4 flex-none text-sidebar-muted" aria-hidden="true" />
        )}
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Choose a patient"
          className="absolute inset-x-0 top-full z-20 mt-1.5 rounded-card border border-border bg-raised p-1.5 shadow-overlay"
        >
          {patients.map((x) => (
            <li key={x.clientId}>
              <button
                type="button"
                role="option"
                aria-selected={x.active}
                onClick={() => {
                  setOpen(false);
                  if (!x.active) void switchTo(x.relationship === "Self" ? null : x.clientId);
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-control px-2.5 py-2 text-left hover:bg-accent-tint",
                  x.active && "bg-accent-tint",
                )}
              >
                <Avatar name={x.name} size={32} kind="patient" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-small font-semibold text-ink-900">
                    {x.name}
                  </span>
                  <span className="block text-caption text-ink-500">
                    {x.relationship === "Self" ? "You" : x.relationship}
                  </span>
                </span>
                {x.active && <Check className="size-4 text-accent" aria-hidden="true" />}
              </button>
            </li>
          ))}
          <li className="mt-1 border-t border-border pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onManage();
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-control px-2.5 py-2 text-left text-small font-semibold text-accent hover:bg-accent-tint"
            >
              <UserPlus className="size-4" aria-hidden="true" /> Add someone you care for
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

function MyPatientsView({
  family,
  reload,
}: {
  family: FamilyDto | null | undefined;
  reload: () => void;
}) {
  const [form, setForm] = useState({
    patientName: "",
    mrn: "",
    dob: "",
    relationship: "Parent or guardian" as (typeof linkRelationships)[number],
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [editing, setEditing] = useState<FamilyDto["requests"][number] | null>(null);
  const [withdrawing, setWithdrawing] = useState<FamilyDto["requests"][number] | null>(null);
  const requests = useCareRequests();
  const [ask, setAsk] = useState<OpenRequest | null>(null);
  if (!family) return <Skeleton className="h-64" />;
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm({ ...form, [k]: v });
  const formRef = "link-form";
  const steps: [LucideIcon, string, string][] = [
    [
      ClipboardList,
      "Send the details",
      "The patient's name, MRN and date of birth, and how you're related.",
    ],
    [ShieldCheck, "Medisense checks", "Staff confirm the record and your authority to see it."],
    [CircleCheck, "You're linked", "Switch to them from the menu, with only what was shared."],
  ];
  if (!family.main)
    return (
      <EmptyNote title="Your care is managed from a family account.">
        Family members are added and managed from there.
      </EmptyNote>
    );
  return (
    <div className="flex flex-col gap-8">
      {ask && (
        <RequestSheet
          ask={ask}
          onClose={() => setAsk(null)}
          onSent={() => {
            setAsk(null);
            requests.reload();
          }}
        />
      )}
      {editing && (
        <EditRequestSheet
          request={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {withdrawing && (
        <ConfirmDialog
          title="Withdraw this request?"
          confirmLabel="Withdraw"
          danger
          onClose={() => setWithdrawing(null)}
          onConfirm={async () => {
            try {
              const r = await api<{ message: string }>(`/api/me/patients/${withdrawing.id}`, {
                method: "DELETE",
              });
              toast(r.message, { tone: "success" });
              reload();
            } catch (err) {
              toast(err instanceof ApiError ? err.message : "Couldn't withdraw the request.", {
                tone: "error",
              });
            } finally {
              setWithdrawing(null);
            }
          }}
        >
          Medisense will stop checking your request to link {withdrawing.patientName}. You can send
          a new one at any time.
        </ConfirmDialog>
      )}
      <section aria-labelledby="account-title">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 id="account-title" className="text-section font-semibold text-ink-900">
            On your account
          </h2>
          <span className="text-caption text-ink-500">
            {family.patients.length} {family.patients.length === 1 ? "person" : "people"}
          </span>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {family.patients.map((x) => (
            <li
              key={x.clientId}
              className={cn(
                "flex h-full flex-col rounded-card border bg-surface p-5 shadow-lift",
                x.active ? "border-accent" : "border-border",
              )}
            >
              <div className="flex items-start gap-4">
                <Avatar name={x.name} size={56} kind="patient" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-section font-semibold text-ink-900">{x.name}</p>
                  <p className="font-mono text-caption text-ink-500">{x.mrn}</p>
                  <p className="mt-1.5">
                    <Tag tone={x.relationship === "Self" ? "healthy" : "available"}>
                      {x.relationship === "Self" ? "You" : x.relationship}
                    </Tag>
                  </p>
                </div>
                {x.active && <Tag tone="healthy">Viewing</Tag>}
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-control bg-canvas px-3 py-2.5">
                <span className="grid size-8 flex-none place-items-center rounded-full bg-accent-tint text-accent">
                  <CalendarDays className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 text-small">
                  {x.nextVisit ? (
                    <>
                      <span className="block font-semibold text-ink-900">
                        {slotLabel(x.nextVisit.start)}
                      </span>
                      <span className="block truncate text-caption text-ink-500">
                        {x.nextVisit.discipline}
                        {x.nextVisit.therapistName ? ` · ${x.nextVisit.therapistName}` : ""}
                      </span>
                    </>
                  ) : (
                    <span className="text-ink-500">No visit booked</span>
                  )}
                </span>
              </div>
              {x.scope && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {x.scope.map((sc) => (
                    <Tag key={sc} tone="outline">
                      {sc}
                    </Tag>
                  ))}
                </div>
              )}
              <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                <span className="text-caption text-ink-500">
                  {x.upcoming} upcoming visit{x.upcoming === 1 ? "" : "s"}
                </span>
                {!x.active && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => void switchTo(x.relationship === "Self" ? null : x.clientId)}
                  >
                    Open <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setAsk({ kind: "family" })}
              className="flex h-full min-h-48 w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed border-border-strong bg-surface/60 p-5 text-center text-ink-700 transition-colors hover:border-accent hover:text-accent hover:no-underline"
            >
              <span className="grid size-12 place-items-center rounded-full bg-accent-tint text-accent">
                <UserPlus className="size-6" aria-hidden="true" />
              </span>
              <span className="text-small font-semibold">Add a family member</span>
              <span className="max-w-56 text-caption text-ink-500">
                Someone who isn&apos;t a Medisense patient yet
              </span>
            </button>
          </li>
        </ul>
      </section>

      <section aria-labelledby="family-requests">
        <h2 id="family-requests" className="mb-3 text-section font-semibold text-ink-900">
          Family requests
        </h2>
        <MyRequests requests={requests} only="family" onOpen={setAsk} />
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-5">
        <div className="flex flex-col gap-6 xl:col-span-3">
          <Card title="How linking works">
            <ol className="grid gap-4 md:grid-cols-3">
              {steps.map(([Icon, title, body], n) => (
                <li key={title} className="rounded-control border border-border bg-canvas p-4">
                  <span className="flex items-center gap-2">
                    <span className="grid size-9 place-items-center rounded-full bg-accent-fill text-on-accent">
                      <Icon className="size-4.5" aria-hidden="true" />
                    </span>
                    <span className="text-caption font-bold text-accent">Step {n + 1}</span>
                  </span>
                  <p className="mt-3 text-small font-semibold text-ink-900">{title}</p>
                  <p className="mt-1 text-caption text-ink-500">{body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-4 flex items-center gap-2 text-caption text-ink-500">
              <ShieldCheck className="size-4 text-accent" aria-hidden="true" />
              An MRN alone never opens a record, and staff can remove access at any time.
            </p>
          </Card>
          <Card title="Your link requests">
            {family.requests.length === 0 ? (
              <div className="flex items-center gap-4 rounded-control border border-dashed border-border-strong p-4">
                <span className="grid size-10 flex-none place-items-center rounded-full bg-sunken text-ink-500">
                  <Inbox className="size-5" aria-hidden="true" />
                </span>
                <span className="text-small text-ink-500">
                  No requests yet. Requests you send appear here while Medisense checks them.
                </span>
              </div>
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {family.requests.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-start gap-3 rounded-control border border-border p-3"
                  >
                    <span className="grid size-9 flex-none place-items-center rounded-full bg-accent-tint text-accent">
                      <UserPlus className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 text-small">
                      <span className="block font-semibold text-ink-900">{r.patientName}</span>
                      <span className="block text-caption text-ink-500">
                        {r.relationship} · asked {relativeTime(r.requestedAt)}
                      </span>
                      {r.reason && (
                        <span className="mt-1 block text-caption text-ink-700">{r.reason}</span>
                      )}
                      {r.status === "Pending" && (
                        <span className="mt-2 flex gap-2">
                          <Button size="sm" onClick={() => setEditing(r)}>
                            Edit
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setWithdrawing(r)}>
                            Withdraw
                          </Button>
                        </span>
                      )}
                    </span>
                    <Tag
                      tone={
                        r.status === "Pending"
                          ? "watch"
                          : r.status === "Rejected" || r.status === "Revoked"
                            ? "over"
                            : "healthy"
                      }
                    >
                      {r.status === "Pending" ? "Being checked" : r.status}
                    </Tag>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <section
          id={formRef}
          aria-labelledby="link-title"
          className="scroll-mt-6 overflow-hidden rounded-card border border-border bg-surface shadow-lift xl:col-span-2"
        >
          <header className="flex items-center gap-3 bg-ink-900 px-5 py-4 text-on-accent">
            <span className="grid size-10 place-items-center rounded-control bg-accent-fill">
              <UserPlus className="size-5" aria-hidden="true" />
            </span>
            <span>
              <h2 id="link-title" className="text-section font-semibold">
                Link an existing patient
              </h2>
              <p className="text-caption text-on-accent/70">
                Checked by Medisense before anything is shared
              </p>
            </span>
          </header>
          <div className="p-5">
            {sent ? (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <span className="grid size-14 place-items-center rounded-full bg-healthy-bg text-healthy">
                  <CircleCheck className="size-7" aria-hidden="true" />
                </span>
                <p className="text-section font-semibold text-ink-900">Request sent</p>
                <p className="text-small text-ink-500">{sent}</p>
                <Button onClick={() => setSent(null)}>Link someone else</Button>
              </div>
            ) : (
              <form
                className="flex flex-col gap-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  try {
                    const r = await api<{ message: string }>("/api/me/patients", { body: form });
                    setSent(r.message);
                    setForm({ ...form, patientName: "", mrn: "", dob: "", note: "" });
                    reload();
                  } catch (err) {
                    toast(err instanceof ApiError ? err.message : "Couldn't send the request.", {
                      tone: "error",
                    });
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <TextField
                  label="Patient's full name"
                  required
                  value={form.patientName}
                  onChange={(v) => set("patientName", v)}
                />
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                  <TextField
                    label="Patient's MRN"
                    required
                    placeholder="MRN-12112026-0001"
                    value={form.mrn}
                    onChange={(v) => set("mrn", v.toUpperCase())}
                  />
                  <TextField
                    label="Date of birth"
                    type="date"
                    required
                    max={new Date().toISOString().slice(0, 10)}
                    value={form.dob}
                    onChange={(v) => set("dob", v)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-caption font-semibold text-ink-700">Your relationship</span>
                  <Segmented
                    label="Your relationship"
                    value={form.relationship}
                    onChange={(v) => set("relationship", v)}
                    options={linkRelationships.map((r) => ({ id: r, label: r }))}
                  />
                </div>
                <TextArea
                  label="Anything we should know"
                  rows={3}
                  assist={false}
                  value={form.note}
                  onChange={(v) => set("note", v)}
                />
                <Button type="submit" variant="primary" loading={busy}>
                  <UserPlus className="size-4" aria-hidden="true" /> Send request
                </Button>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Correct a pending link request: a mistyped MRN or date of birth, say. */
function EditRequestSheet({
  request,
  onClose,
  onSaved,
}: {
  request: FamilyDto["requests"][number];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    patientName: request.patientName,
    mrn: request.mrn,
    dob: request.dob,
    relationship: request.relationship as (typeof linkRelationships)[number],
    note: request.note,
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm({ ...form, [k]: v });
  return (
    <Sheet
      title="Edit your request"
      description="Correct the details. Medisense checks the request again with the new details."
      onClose={onClose}
      size="sm"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const r = await api<{ message: string }>(`/api/me/patients/${request.id}`, {
              method: "PATCH",
              body: form,
            });
            toast(r.message, { tone: "success" });
            onSaved();
          } catch (err) {
            toast(err instanceof ApiError ? err.message : "Couldn't update the request.", {
              tone: "error",
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <TextField
          label="Patient's full name"
          required
          value={form.patientName}
          onChange={(v) => set("patientName", v)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Patient's MRN"
            required
            value={form.mrn}
            onChange={(v) => set("mrn", v.toUpperCase())}
          />
          <TextField
            label="Date of birth"
            type="date"
            required
            max={new Date().toISOString().slice(0, 10)}
            value={form.dob}
            onChange={(v) => set("dob", v)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-ink-700">Your relationship</span>
          <Segmented
            label="Your relationship"
            value={form.relationship}
            onChange={(v) => set("relationship", v)}
            options={linkRelationships.map((r) => ({ id: r, label: r }))}
          />
        </div>
        <TextArea
          label="Anything we should know"
          rows={3}
          assist={false}
          value={form.note}
          onChange={(v) => set("note", v)}
        />
        <Button type="submit" variant="primary" loading={busy}>
          Save changes
        </Button>
      </form>
    </Sheet>
  );
}

/* -------------------------------------------------------------------- shared bits */

function Card({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col rounded-card border border-border bg-surface p-5 shadow-lift",
        className,
      )}
    >
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-section font-semibold text-ink-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function More({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1 text-caption font-semibold text-accent hover:underline"
    >
      {children} <ChevronRight className="size-3.5" aria-hidden="true" />
    </button>
  );
}

function DateBlock({ iso, tone = "light" }: { iso: string; tone?: "light" | "accent" }) {
  const d = new Date(iso);
  const part = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", ...o }).format(d);
  return (
    <span
      className={cn(
        "grid w-16 flex-none place-items-center rounded-control py-2 text-center",
        tone === "accent" ? "bg-surface text-ink-900" : "bg-accent-tint text-accent",
      )}
    >
      <span className="text-caption font-semibold uppercase">{part({ weekday: "short" })}</span>
      <span className="text-h2 leading-none font-bold">{part({ day: "numeric" })}</span>
      <span className="text-caption">{part({ month: "short" })}</span>
    </span>
  );
}

/** An icon for each kind of thing waiting for the patient. */
function actionIcon(kind: string): LucideIcon {
  const k = kind.toLowerCase();
  if (/visit|appointment|booking/.test(k)) return CalendarCheck;
  if (/plan|goal|activity/.test(k)) return Target;
  if (/invoice|payment/.test(k)) return CreditCard;
  if (/referral/.test(k)) return ClipboardList;
  if (/document|report|upload/.test(k)) return FileText;
  if (/question|check/.test(k)) return ClipboardList;
  if (/message/.test(k)) return MessageCircle;
  return ShieldCheck;
}

/** An icon for a document by its kind. */
function documentIcon(kind: string): LucideIcon {
  const k = kind.toLowerCase();
  if (/agreement/.test(k)) return ShieldCheck;
  if (/summary/.test(k)) return ClipboardList;
  return FileText;
}

function statusTone(s: string): TagTone {
  const v = s.toLowerCase();
  // "Unverified", "Unpaid" and the like contain a good word but aren't good.
  if (/^un/.test(v)) return "watch";
  if (/(paid|complete|confirmed|active|accepted|signed|verified|approved)/.test(v))
    return "healthy";
  if (/(cancel|overdue|declined|disputed|rejected)/.test(v)) return "over";
  if (/(pending|review|needs|waiting|due|requested|draft)/.test(v)) return "watch";
  return "neutral";
}

const isVideo = (a: PortalAppointment) => /tele|video/i.test(a.mode);

/* -------------------------------------------------------------------- home */

function HomeView({
  home,
  d,
  unread,
  due,
  go,
  reload,
}: {
  home: ClientHomeDto;
  d: PortalDto;
  unread: number;
  due: number;
  go: (v: View) => void;
  reload: () => void;
}) {
  const upcoming = d.appointments
    .filter((a) => a.status === "Upcoming")
    .sort((a, b) => a.start.localeCompare(b.start));
  const next = upcoming[0];
  const goals = d.plans
    .flatMap((p) => p.goals.map((g) => ({ ...g, service: p.service })))
    .slice(0, 3);
  const tabFor = (t: string, kind: string): View =>
    kind === "Referral"
      ? "referrals"
      : kind === "Invoice"
        ? "payments"
        : t === "visits"
          ? "appointments"
          : t === "care"
            ? "care"
            : "account";

  return (
    <div className="flex flex-col gap-6">
      <WelcomeHero
        name={home.name}
        line={
          next
            ? `Your next visit is ${slotLabel(next.start)} with ${next.clinician.split(" ")[0]}.`
            : "Your care, visits and messages, all in one place."
        }
        actions={[
          { href: "/patient/appointments", label: "My appointments", icon: CalendarDays },
          { href: "/patient/messages", label: "Message my team", icon: MessageCircle },
        ]}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Upcoming visits",
            value: String(upcoming.length),
            icon: CalendarDays,
            view: "appointments" as View,
          },
          {
            label: "Unread messages",
            value: String(unread),
            icon: MessageCircle,
            view: "messages" as View,
          },
          {
            label: "New documents",
            value: String(d.documents.filter((x) => x.unread).length),
            icon: FileText,
            view: "documents" as View,
          },
          { label: "To pay", value: money(due), icon: CreditCard, view: "payments" as View },
        ].map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => go(s.view)}
            className="group flex cursor-pointer items-center gap-4 rounded-card border border-border bg-surface p-5 text-left shadow-lift transition-all hover:-translate-y-0.5 hover:border-accent"
          >
            <span className="grid size-12 flex-none place-items-center rounded-control bg-accent-tint text-accent transition-colors group-hover:bg-accent-fill group-hover:text-on-accent">
              <s.icon className="size-5.5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-caption font-semibold text-ink-500">{s.label}</span>
              <span className="block text-h2 leading-tight font-semibold text-ink-900 tabular-nums">
                {s.value}
              </span>
            </span>
          </button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title="Your next visit"
          action={<More onClick={() => go("appointments")}>All appointments</More>}
          className="xl:col-span-2"
        >
          {next ? (
            <>
              <NextVisit a={next} reload={reload} />
              {upcoming.length > 1 && (
                <div className="mt-5">
                  <h3 className="mb-2 label-caps text-ink-500">Coming up</h3>
                  <ul className="divide-y divide-border rounded-control border border-border">
                    {upcoming.slice(1, 4).map((a) => (
                      <li
                        key={a.id}
                        className="flex flex-wrap items-center gap-3 px-4 py-3 text-small"
                      >
                        <span className="w-36 flex-none font-semibold text-ink-900">
                          {slotLabel(a.start)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-ink-700">
                          {a.service} · {a.clinician}
                        </span>
                        <VisitKindChip mode={a.mode} />
                        <Tag tone={a.confirmed ? "healthy" : "watch"}>
                          {a.confirmed ? "Confirmed" : "Please confirm"}
                        </Tag>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <EmptyNote title="No visits booked.">Ask your care team for your next visit.</EmptyNote>
          )}
        </Card>
        <Card title="Your care team" action={<More onClick={() => go("messages")}>Messages</More>}>
          <ul className="flex flex-col gap-3">
            {home.needs
              .filter((n) => n.status === "needs-therapist")
              .map((n) => (
                <li
                  key={n.id}
                  className="rounded-control border border-dashed border-border-strong bg-canvas p-3"
                >
                  <span className="block text-small font-semibold text-ink-900">
                    Finding your therapist
                  </span>
                  <span className="block text-caption text-ink-500">
                    {n.support}. We&apos;ll tell you once your first visit is set.
                  </span>
                </li>
              ))}
            {home.team.length === 0
              ? home.needs.length === 0 && (
                  <li className="text-small text-ink-500">
                    Your therapist appears here once assigned.
                  </li>
                )
              : home.team.map((t) => (
                  <li
                    key={t.therapistName + t.discipline}
                    className="flex items-center gap-3 rounded-control border border-border bg-canvas p-3"
                  >
                    <Avatar name={t.therapistName} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-small font-semibold text-ink-900">
                        {t.therapistName}
                      </span>
                      <span className="block text-caption text-ink-500">{t.discipline}</span>
                    </span>
                    <Button size="sm" variant="soft" onClick={() => go("messages")}>
                      <MessageCircle className="size-3.5" aria-hidden="true" /> Message
                    </Button>
                  </li>
                ))}
          </ul>
          <div className="mt-auto grid grid-cols-3 gap-2 pt-4">
            {(
              [
                [Video, "Telehealth", "telehealth"],
                [FileText, "Documents", "documents"],
                [CreditCard, "Payments", "payments"],
              ] as [LucideIcon, string, View][]
            ).map(([Icon, label, v]) => (
              <button
                key={v}
                type="button"
                onClick={() => go(v)}
                className="flex cursor-pointer flex-col items-center gap-2 rounded-control border border-border bg-canvas px-2 py-3 text-caption font-semibold text-ink-700 transition-colors hover:border-accent hover:text-accent"
              >
                <span className="grid size-9 place-items-center rounded-full bg-accent-tint text-accent">
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                {label}
              </button>
            ))}
          </div>
        </Card>
      </div>

      <VisitTypes visits={d.appointments} onOpen={() => go("appointments")} />

      <section aria-labelledby="todo-title">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="todo-title" className="text-section font-semibold text-ink-900">
            For you today
          </h2>
          {d.actions.length > 0 && <Tag tone="watch">{d.actions.length} to do</Tag>}
        </div>
        {d.actions.length === 0 ? (
          <p className="rounded-card border border-border bg-surface p-5 text-small text-ink-500">
            You&apos;re all up to date.
          </p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
            {d.actions.slice(0, 6).map((a, i) => {
              const Icon = actionIcon(a.kind);
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => {
                      go(tabFor(a.tab, a.kind));
                      // A referral that needs something opens straight on that referral.
                      if (a.kind === "Referral")
                        window.history.replaceState(
                          null,
                          "",
                          `/patient/referrals?ref=${encodeURIComponent(a.detail)}`,
                        );
                    }}
                    className="group relative flex h-full w-full cursor-pointer items-start gap-4 overflow-hidden rounded-card border border-border bg-surface p-5 pl-6 text-left shadow-lift transition-all hover:-translate-y-0.5 hover:border-accent"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-1.5 bg-accent-fill"
                    />
                    <span className="grid size-12 flex-none place-items-center rounded-card bg-accent-tint text-accent transition-colors group-hover:bg-accent-fill group-hover:text-on-accent">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="mb-1 inline-flex rounded-full bg-sunken px-2 py-0.5 label-caps text-ink-500">
                        {a.kind}
                      </span>
                      <span className="block text-small leading-snug font-semibold text-ink-900">
                        {a.title}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-caption text-ink-500">
                        {a.detail}
                      </span>
                    </span>
                    <ChevronRight
                      className="mt-1 size-4 flex-none text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="grid gap-6">
        <Card
          title="How your goals are going"
          action={<More onClick={() => go("care")}>Care plan</More>}
        >
          {goals.length === 0 ? (
            <p className="text-small text-ink-500">
              Your goals appear here once your therapist shares your plan.
            </p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-4">
              {goals.map((g, i) => {
                const c = goalColours[i % goalColours.length]!;
                const progressed = Boolean(g.current) && g.current !== g.baseline;
                return (
                  <li
                    key={g.id}
                    className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "flex size-10 flex-none items-center justify-center rounded-card text-small font-bold",
                          c.badge,
                        )}
                      >
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={cn("label-caps", c.ink)}>{g.service}</p>
                        <p className="mt-0.5 line-clamp-2 text-section font-semibold text-ink-900">
                          {g.title || g.description}
                        </p>
                      </div>
                      <Tag tone={progressed ? "healthy" : "neutral"}>
                        {progressed ? "Moving forward" : "Just started"}
                      </Tag>
                    </div>
                    <ol className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ["Start", g.baseline, Flag],
                          ["Now", g.current, MapPin],
                          ["Goal", g.target, Target],
                        ] as const
                      ).map(([k, v, I], n) => (
                        <li
                          key={k}
                          className={cn(
                            "rounded-control p-3",
                            n === 1
                              ? cn(c.soft, "ring-1 ring-border")
                              : n === 2
                                ? "border border-dashed border-border-strong"
                                : "bg-sunken",
                          )}
                        >
                          <p
                            className={cn(
                              "flex items-center gap-1 label-caps",
                              n === 1 ? c.ink : "text-ink-500",
                            )}
                          >
                            <I className="size-3" aria-hidden="true" /> {k}
                          </p>
                          <p className="mt-1 line-clamp-4 text-caption text-ink-900">
                            {v || "Not recorded yet"}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {d.activity.length > 0 && (
        <Card title="Recent activity">
          <ol className="flex flex-col gap-3">
            {d.activity.slice(0, 6).map((a, i) => (
              <li key={i} className="flex items-start gap-3 text-small">
                <span
                  className="mt-1.5 size-2 flex-none rounded-full bg-accent"
                  aria-hidden="true"
                />
                <span className="flex-1 text-ink-900">{a.text}</span>
                <span className="flex-none text-caption text-ink-500">{relativeTime(a.at)}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}

function NextVisit({ a, reload }: { a: PortalAppointment; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-5 rounded-card bg-accent-fill p-5 text-on-accent md:flex-row md:items-center">
      <DateBlock iso={a.start} tone="accent" />
      <div className="min-w-0 flex-1">
        <p className="text-h2 leading-tight font-semibold">{timeOfDay(a.start)}</p>
        <p className="mt-1 text-body">{a.service}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-on-accent/85">
          <span className="flex items-center gap-1.5">
            <Avatar name={a.clinician} size={22} /> {a.clinician}
          </span>
          <VisitKindChip mode={a.mode} onAccent />
          {a.confirmed && (
            <span className="flex items-center gap-1.5">
              <CalendarCheck className="size-4" aria-hidden="true" /> Confirmed
            </span>
          )}
        </p>
      </div>
      <div className="flex flex-none flex-wrap gap-2">
        {a.telehealthJoinOpen ? (
          <JoinButton id={a.id} />
        ) : !a.confirmed ? (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await act(
                { type: "confirm", appointmentId: a.id },
                reload,
                "Thanks, your visit is confirmed.",
              );
              setBusy(false);
            }}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-control bg-surface px-4 text-small font-semibold text-accent disabled:opacity-60"
          >
            <CalendarCheck className="size-4" aria-hidden="true" /> I&apos;ll be there
          </button>
        ) : null}
      </div>
    </div>
  );
}

function JoinButton({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="primary"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { link } = await api<{ link: string }>(`/api/visits/${id}/join-link`, {
            method: "POST",
          });
          window.open(link, "_blank", "noopener");
        } catch (e) {
          toast(e instanceof ApiError ? e.message : "The video visit isn't open yet.", {
            tone: "error",
          });
        }
        setBusy(false);
      }}
    >
      <Video className="size-4" aria-hidden="true" /> Join video visit
    </Button>
  );
}

/* -------------------------------------------------------------------- appointments */

function AppointmentsView({ d, reload }: { d: PortalDto; reload: () => void }) {
  const [tab, setTab] = useState<"Upcoming" | "Completed" | "Cancelled">("Upcoming");
  const [changing, setChanging] = useState<PortalAppointment | null>(null);
  const list = d.appointments
    .filter((a) => a.status === tab)
    .sort((a, b) =>
      tab === "Upcoming" ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start),
    );
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Appointments"
          value={tab}
          onChange={setTab}
          options={(["Upcoming", "Completed", "Cancelled"] as const).map((s) => ({
            id: s,
            label: `${s} (${d.appointments.filter((a) => a.status === s).length})`,
          }))}
        />
      </div>
      {list.length === 0 ? (
        <EmptyNote title={`No ${tab.toLowerCase()} visits.`}>
          They appear here as soon as they&apos;re booked.
        </EmptyNote>
      ) : (
        <Paged key={tab} rows={list} noun="visits">
          {(page) => (
            <div className="overflow-x-auto rounded-card border border-border bg-surface shadow-lift">
              <table className="w-full text-small">
                <thead className="bg-sunken">
                  <tr>
                    {["Date and time", "Service", "Therapist", "Where", "Status", ""].map((h) => (
                      <th
                        key={h}
                        className="px-4 py-3 text-left label-caps whitespace-nowrap text-ink-500"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {page.map((a) => (
                    <VisitRow key={a.id} a={a} reload={reload} onChange={() => setChanging(a)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Paged>
      )}
      {d.bookingRequests.length > 0 && (
        <Card title="Visits you've asked for">
          <ul className="divide-y divide-border">
            {d.bookingRequests.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 py-3 text-small">
                <span className="flex-1 font-semibold text-ink-900">{b.service}</span>
                <span className="text-ink-700">
                  {b.mode} · {b.window}
                </span>
                <Tag tone={statusTone(b.status)}>{b.status}</Tag>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {changing && <ChangeSheet a={changing} reload={reload} onClose={() => setChanging(null)} />}
    </div>
  );
}

function VisitRow({
  a,
  reload,
  onChange,
}: {
  a: PortalAppointment;
  reload: () => void;
  onChange: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const upcoming = a.status === "Upcoming";
  const pending = a.changeRequest?.status === "Pending";
  const day = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Brisbane", ...o }).format(
      new Date(a.start),
    );
  return (
    <tr className="align-middle transition-colors hover:bg-canvas">
      <td className="px-4 py-3">
        <span className="flex items-center gap-3">
          <span className="grid w-11 flex-none place-items-center rounded-control bg-accent-tint py-1 text-center text-accent">
            <span className="text-[10px] leading-none font-bold uppercase">
              {day({ weekday: "short" })}
            </span>
            <span className="text-section leading-tight font-bold">{day({ day: "numeric" })}</span>
          </span>
          <span>
            <span className="block font-semibold whitespace-nowrap text-ink-900">
              {timeOfDay(a.start)}
            </span>
            <span className="block text-caption whitespace-nowrap text-ink-500">
              {day({ month: "short", year: "numeric" })}
            </span>
          </span>
        </span>
      </td>
      <td className="px-4 py-3">
        <span className="block font-medium text-ink-900">{a.service}</span>
        <span className="font-mono text-caption text-ink-500">{a.ref}</span>
      </td>
      <td className="px-4 py-3">
        <span className="flex items-center gap-2 whitespace-nowrap">
          <Avatar name={a.clinician} size={28} />
          {a.clinician}
        </span>
      </td>
      <td className="px-4 py-3">
        <VisitKindChip mode={a.mode} />
      </td>
      <td className="px-4 py-3">
        {!upcoming ? (
          <Tag tone={statusTone(a.status)}>{a.status}</Tag>
        ) : pending ? (
          <Tag tone="watch">{a.changeRequest?.type} requested</Tag>
        ) : a.confirmed ? (
          <Tag tone="healthy">Confirmed</Tag>
        ) : (
          <Tag tone="watch">Please confirm</Tag>
        )}
      </td>
      <td className="px-4 py-3 text-right">
        {upcoming && (
          <span className="inline-flex items-center justify-end gap-2">
            {a.telehealthJoinOpen && <JoinButton id={a.id} />}
            {!a.confirmed && !a.telehealthJoinOpen && (
              <Button
                size="sm"
                variant="primary"
                loading={busy}
                onClick={async () => {
                  setBusy(true);
                  await act(
                    { type: "confirm", appointmentId: a.id },
                    reload,
                    "Thanks, your visit is confirmed.",
                  );
                  setBusy(false);
                }}
              >
                I&apos;ll be there
              </Button>
            )}
            <Button size="sm" disabled={pending} onClick={onChange}>
              Change
            </Button>
          </span>
        )}
      </td>
    </tr>
  );
}

function ChangeSheet({
  a,
  reload,
  onClose,
}: {
  a: PortalAppointment;
  reload: () => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<"Change" | "Cancel">("Change");
  const [reason, setReason] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      size="md"
      title="Change or cancel this visit"
      description={`${slotLabel(a.start)} · ${a.service} with ${a.clinician}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Not now
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={reason.trim().length < 3 || !ok}
            onClick={async () => {
              setBusy(true);
              const done = await act(
                { type: "change", appointmentId: a.id, kind, reason, acknowledge: ok },
                reload,
                "Sent. The office will be in touch.",
              );
              setBusy(false);
              if (done) onClose();
            }}
          >
            Send request
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented
          label="What would you like?"
          value={kind}
          onChange={setKind}
          options={[
            { id: "Change", label: "Change the time" },
            { id: "Cancel", label: "Cancel the visit" },
          ]}
        />
        <TextArea label="Tell us why" value={reason} onChange={setReason} required />
        <label className="flex items-start gap-2 text-small text-ink-700">
          <input
            type="checkbox"
            checked={ok}
            onChange={(e) => setOk(e.target.checked)}
            className="mt-1"
          />
          I understand changes within 48 hours may be charged under my agreement.
        </label>
      </div>
    </Sheet>
  );
}

/* -------------------------------------------------------------------- telehealth */

function TelehealthView({ d }: { d: PortalDto }) {
  const video = d.appointments.filter((a) => a.status === "Upcoming" && isVideo(a));
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Card title="Upcoming video visits" className="xl:col-span-2">
        {video.length === 0 ? (
          <p className="text-small text-ink-500">No video visits booked.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {video.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center gap-4 rounded-control border border-border p-4"
              >
                <DateBlock iso={a.start} />
                <span className="min-w-0 flex-1">
                  <span className="block text-section font-semibold text-ink-900">
                    {timeOfDay(a.start)} · {a.service}
                  </span>
                  <span className="block text-small text-ink-500">with {a.clinician}</span>
                </span>
                {a.telehealthJoinOpen ? (
                  <JoinButton id={a.id} />
                ) : (
                  <Tag tone="neutral">Opens 15 minutes before</Tag>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Before your video visit">
        <ul className="flex flex-col gap-3 text-small text-ink-700">
          {[
            [Monitor, "Use a laptop, tablet or phone with a camera and microphone."],
            [ShieldCheck, "Your link is only for you and this visit. Don't share it."],
            [Video, "Find a quiet, private space with good light."],
          ].map(([Icon, text], i) => {
            const I = Icon as LucideIcon;
            return (
              <li key={i} className="flex items-start gap-3">
                <span className="grid size-8 flex-none place-items-center rounded-control bg-accent-tint text-accent">
                  <I className="size-4" aria-hidden="true" />
                </span>
                {text as string}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------- care plan */

function CareView({ d, reload }: { d: PortalDto; reload: () => void }) {
  if (d.plans.length === 0)
    return (
      <EmptyNote title="No plan shared yet.">
        Your therapist shares your plan after your assessment.
      </EmptyNote>
    );
  return (
    <div className="flex flex-col gap-6">
      {d.plans.map((p) => (
        <PlanCard key={p.id} p={p} reload={reload} />
      ))}
    </div>
  );
}

/** "1 times a week" reads as "Once a week", "0.5 times a week" as "Every 2 weeks". */
function friendlyFrequency(f: string) {
  const m = /^([\d.]+)\s*times? a week$/i.exec(f.trim());
  if (!m) return f;
  const n = Number(m[1]);
  if (n === 1) return "Once a week";
  if (n === 2) return "Twice a week";
  if (n > 0 && n < 1) return `Every ${Math.round(1 / n)} weeks`;
  return `${n} times a week`;
}

const goalColours = [
  { badge: "bg-accent-fill text-on-accent", soft: "bg-accent-tint", ink: "text-accent" },
  { badge: "bg-kind-violet text-on-accent", soft: "bg-kind-violet/10", ink: "text-kind-violet" },
  { badge: "bg-kind-teal text-on-accent", soft: "bg-kind-teal/10", ink: "text-kind-teal" },
  { badge: "bg-kind-blue text-on-accent", soft: "bg-kind-blue/10", ink: "text-kind-blue" },
] as const;

function PlanCard({ p, reload }: { p: PortalPlan; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const now = useNow();
  const days = now ? Math.max(0, Math.round((Date.parse(p.reviewDate) - now) / 86_400_000)) : null;
  const moved = p.goals.filter((g) => g.current && g.current !== g.baseline).length;
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface shadow-lift">
      <header className="flex flex-wrap items-center gap-4 border-b border-border px-6 py-5">
        <span className="flex size-12 flex-none items-center justify-center rounded-card bg-accent-tint text-accent">
          <Target className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-h2 leading-tight font-semibold text-ink-900">
              {p.service} plan
            </span>
            <Tag tone={statusTone(p.state)}>{p.state}</Tag>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-700">
            <span className="inline-flex items-center gap-2">
              <Avatar name={p.clinician} size={22} />
              With {p.clinician}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5 text-ink-500" aria-hidden="true" />
              Next review {shortDate(p.reviewDate)}
            </span>
            <span className="text-ink-500">Version {p.version}</span>
          </p>
        </div>
        {p.acknowledged ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-healthy-bg px-3 py-1 text-caption font-semibold text-healthy">
            <CircleCheck className="size-3.5" aria-hidden="true" /> You read this{" "}
            {relativeTime(p.acknowledged)}
          </span>
        ) : (
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await act(
                { type: "acknowledge", planId: p.id, version: p.version },
                reload,
                "Thanks, we've noted you've read your plan.",
              );
              setBusy(false);
            }}
          >
            <CircleCheck className="size-4" aria-hidden="true" /> I&apos;ve read my plan
          </Button>
        )}
      </header>

      <dl className="grid grid-cols-3 divide-x divide-border border-b border-border bg-sunken/50">
        {[
          ["Goals", String(p.goals.length), `${moved} moving forward`],
          ["Home practice", String(p.activities.length), "activities to do"],
          [
            "Next review",
            days === null ? "—" : days === 0 ? "Today" : `${days} days`,
            shortDate(p.reviewDate),
          ],
        ].map(([k, v, sub]) => (
          <div key={k} className="px-6 py-4">
            <dt className="label-caps text-ink-500">{k}</dt>
            <dd className="mt-1 text-h2 leading-none font-semibold text-ink-900">{v}</dd>
            <dd className="mt-1 text-caption text-ink-500">{sub}</dd>
          </div>
        ))}
      </dl>

      {p.precautions && (
        <p className="mx-6 mt-5 flex gap-2 rounded-control border border-over bg-over-bg px-4 py-3 text-small text-ink-900">
          <ShieldAlert className="mt-0.5 size-4 flex-none text-over" aria-hidden="true" />
          <span>
            <strong className="text-over">Please note: </strong>
            {p.precautions}
          </span>
        </p>
      )}

      <div className="grid gap-6 p-6 xl:grid-cols-3">
        <div className="flex flex-col gap-4 xl:col-span-2">
          <h3 className="label-caps text-ink-500">Your goals</h3>
          {p.goals.map((g, i) => {
            const c = goalColours[i % goalColours.length]!;
            const progressed = Boolean(g.current) && g.current !== g.baseline;
            const steps: [string, string, boolean][] = [
              ["Where you started", g.baseline, false],
              ["Where you are now", g.current, true],
              ["Your goal", g.target, false],
            ];
            return (
              <article key={g.id} className="rounded-card border border-border bg-surface p-5">
                <div className="flex items-start gap-4">
                  <span
                    className={cn(
                      "flex size-10 flex-none items-center justify-center rounded-card text-small font-bold",
                      c.badge,
                    )}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-section font-semibold text-ink-900">
                      {g.title || g.description}
                    </p>
                    {g.title && g.description && (
                      <p className="mt-0.5 text-small text-ink-700">{g.description}</p>
                    )}
                  </div>
                  <Tag tone={progressed ? "healthy" : "neutral"}>
                    {progressed ? "Moving forward" : "Just started"}
                  </Tag>
                </div>
                <ol className="mt-5 grid gap-3 md:grid-cols-3">
                  {steps.map(([label, value, isNow], n) => (
                    <li
                      key={label}
                      className={cn(
                        "relative rounded-control p-3.5",
                        isNow ? cn(c.soft, "ring-1 ring-border") : "bg-sunken",
                        n === 2 && "border border-dashed border-border-strong bg-surface",
                      )}
                    >
                      <p
                        className={cn(
                          "flex items-center gap-1.5 label-caps",
                          isNow ? c.ink : "text-ink-500",
                        )}
                      >
                        {n === 0 ? (
                          <Flag className="size-3" aria-hidden="true" />
                        ) : n === 1 ? (
                          <MapPin className="size-3" aria-hidden="true" />
                        ) : (
                          <Target className="size-3" aria-hidden="true" />
                        )}
                        {label}
                      </p>
                      <p className="mt-1 text-small text-ink-900">
                        {value ? `${value}${g.unit ? ` ${g.unit}` : ""}` : "Not recorded yet"}
                      </p>
                    </li>
                  ))}
                </ol>
              </article>
            );
          })}
        </div>

        <div className="flex flex-col gap-4">
          <h3 className="label-caps text-ink-500">Practice at home</h3>
          {p.activities.length === 0 ? (
            <p className="rounded-card border border-dashed border-border-strong px-4 py-6 text-center text-small text-ink-500">
              No home activities yet.
            </p>
          ) : (
            p.activities.map((x) => (
              <article
                key={x.id}
                className="flex flex-col gap-2 rounded-card border border-healthy/25 bg-healthy-bg/60 p-4"
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-9 flex-none items-center justify-center rounded-control bg-surface text-healthy">
                    <House className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-small font-semibold text-ink-900">{x.name}</p>
                    <span className="mt-1 inline-flex rounded-full bg-surface px-2.5 py-0.5 text-caption font-semibold text-healthy">
                      {friendlyFrequency(x.frequency)}
                    </span>
                  </div>
                </div>
                {x.instructions && <p className="text-small text-ink-700">{x.instructions}</p>}
                {x.logs[0] && (
                  <p className="text-caption text-ink-500">
                    Last: {x.logs[0].status} · {relativeTime(x.logs[0].at)}
                  </p>
                )}
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------- documents */

/** One colour per kind of document: reports, summaries, agreements, letters. */
function documentLook(kind: string) {
  const k = kind.toLowerCase();
  if (/agreement/.test(k)) return { strip: "bg-kind-teal", tile: "bg-kind-teal/12 text-kind-teal" };
  if (/summary/.test(k))
    return { strip: "bg-kind-violet", tile: "bg-kind-violet/12 text-kind-violet" };
  if (/report/.test(k)) return { strip: "bg-accent-fill", tile: "bg-accent-tint text-accent" };
  return { strip: "bg-kind-blue", tile: "bg-kind-blue/12 text-kind-blue" };
}

function DocumentsView({ d, reload }: { d: PortalDto; reload: () => void }) {
  const fresh = d.documents.filter((x) => x.unread).length;
  const waiting = d.uploads.filter((u) => /wait|review|pending|received/i.test(u.status)).length;
  return (
    <div className="flex flex-col gap-8">
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(
          [
            [
              FileText,
              "Shared with you",
              d.documents.length,
              "letters, reports and forms",
              "bg-accent-fill text-on-accent",
              "bg-on-accent/15",
              "text-on-accent/80",
            ],
            [
              Bell,
              "New to read",
              fresh,
              fresh ? "open them below" : "all read",
              "bg-sidebar text-sidebar-ink",
              "bg-sidebar-hover",
              "text-sidebar-muted",
            ],
            [
              Upload,
              "Your uploads",
              d.uploads.length,
              "sent from the phone app",
              "border border-border bg-surface text-ink-900",
              "bg-kind-blue/12 text-kind-blue",
              "text-ink-500",
            ],
            [
              Hourglass,
              "Waiting for review",
              waiting,
              "checked by the office",
              "border border-border bg-surface text-ink-900",
              "bg-watch-bg text-watch",
              "text-ink-500",
            ],
          ] as [LucideIcon, string, number, string, string, string, string][]
        ).map(([Icon, label, n, sub, box, tile, muted]) => (
          <li
            key={label}
            className={cn("relative isolate overflow-hidden rounded-card p-5 shadow-lift", box)}
          >
            <span className={cn("grid size-10 place-items-center rounded-control", tile)}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <p className="mt-4 text-[2rem] leading-none font-bold tabular-nums">{n}</p>
            <p className="mt-1.5 text-small font-semibold">{label}</p>
            <p className={cn("text-caption", muted)}>{sub}</p>
          </li>
        ))}
      </ul>

      <section aria-labelledby="shared-title">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 id="shared-title" className="text-section font-semibold text-ink-900">
            Shared with you
          </h2>
          {fresh > 0 && <Tag tone="available">{fresh} new</Tag>}
        </div>
        {d.documents.length === 0 ? (
          <EmptyNote title="Nothing shared yet.">
            Letters and reports appear here once your care team releases them.
          </EmptyNote>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {d.documents.map((doc) => {
              const Icon = documentIcon(doc.kind);
              const look = documentLook(doc.kind);
              return (
                <li
                  key={doc.id}
                  className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-lift transition-transform hover:-translate-y-0.5"
                >
                  <span className={cn("h-1.5", look.strip)} aria-hidden="true" />
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start gap-4">
                      <span
                        className={cn(
                          "grid size-14 flex-none place-items-center rounded-card",
                          look.tile,
                        )}
                      >
                        <Icon className="size-7" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2">
                          <span className="text-caption font-semibold tracking-wide text-ink-500 uppercase">
                            {doc.kind}
                          </span>
                          {doc.unread && <Tag tone="available">New</Tag>}
                        </p>
                        <p className="mt-1 line-clamp-2 text-small leading-snug font-semibold text-ink-900">
                          {doc.title}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {doc.date && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sunken px-2.5 py-0.5 text-caption font-medium text-ink-700">
                          <CalendarDays className="size-3" aria-hidden="true" />
                          {shortDate(doc.date)}
                        </span>
                      )}
                      {doc.version && (
                        <span className="rounded-full bg-sunken px-2.5 py-0.5 text-caption font-medium text-ink-700">
                          {doc.version}
                        </span>
                      )}
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4">
                      <span className="flex items-center gap-1.5 text-caption text-ink-500">
                        <ShieldCheck className="size-3.5 text-healthy" aria-hidden="true" />
                        Released by your care team
                      </span>
                      {doc.href && (
                        <a
                          href={doc.href}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() =>
                            doc.unread &&
                            void act({ type: "read", id: doc.id }, reload, "Marked as read.")
                          }
                          className="inline-flex h-9 items-center gap-1.5 rounded-control bg-accent-fill px-3.5 text-caption font-semibold text-on-accent hover:bg-accent-fill-hover hover:text-on-accent hover:no-underline"
                        >
                          Open <ArrowRight className="size-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="uploads-title">
        <h2 id="uploads-title" className="mb-3 text-section font-semibold text-ink-900">
          Your uploads
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {d.uploads.map((u, i) => (
            <li
              key={i}
              className="flex h-full flex-col rounded-card border border-border bg-surface p-5 shadow-lift"
            >
              <div className="flex items-start gap-4">
                <span className="grid size-12 flex-none place-items-center rounded-card bg-kind-blue/12 text-kind-blue">
                  <FileText className="size-6" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-small font-semibold text-ink-900">
                    {u.name}
                  </span>
                  <span className="block text-caption text-ink-500">
                    {u.category} · {relativeTime(u.at)}
                  </span>
                </span>
              </div>
              <div className="mt-auto pt-4">
                <Tag tone={statusTone(u.status)}>{u.status}</Tag>
              </div>
            </li>
          ))}
          <li>
            <Link
              href="/mobile/patient"
              className="flex h-full min-h-32 flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-border-strong bg-surface/60 p-5 text-center text-ink-700 transition-colors hover:border-accent hover:text-accent hover:no-underline"
            >
              <span className="grid size-11 place-items-center rounded-full bg-accent-tint text-accent">
                <Upload className="size-5" aria-hidden="true" />
              </span>
              <span className="text-small font-semibold">Upload a document</span>
              <span className="text-caption text-ink-500">
                Take a photo in the phone app; the office checks it
              </span>
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------- messages */

function MessagesView({ myId }: { myId: string }) {
  const chats = useConversations();
  const all = chats.data?.conversations ?? [];
  // A family account sees every linked patient's chats; the filter narrows to one person.
  const people = [...new Set(all.flatMap((c) => (c.patientName ? [c.patientName] : [])))];
  const [who, setWho] = useState<string>("all");
  const list = who === "all" ? all : all.filter((c) => c.patientName === who);
  const [open, setOpen] = useState<string | null>(null);
  const current = list.find((c) => c.id === open) ?? list[0];
  if (chats.error && !chats.data) return <ErrorNote message={chats.error} onRetry={chats.reload} />;
  if (!chats.data) return <Skeleton className="h-96" />;
  if (all.length === 0)
    return (
      <EmptyNote title="No conversations yet.">
        Your therapist can message you once you&apos;re in care.
      </EmptyNote>
    );
  return (
    <div className="grid h-[calc(100dvh-var(--topbar-h)-15.75rem)] min-h-[440px] overflow-hidden rounded-card border border-border bg-surface shadow-lift md:grid-cols-[320px_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col border-b border-border md:border-r md:border-b-0">
        <div className="flex h-[66px] flex-none items-center justify-between gap-3 border-b border-border px-4">
          <span className="text-section font-semibold text-ink-900">Conversations</span>
          <span className="rounded-full bg-accent-tint px-2.5 py-0.5 text-caption font-semibold text-accent">
            {list.length}
          </span>
        </div>
        {people.length > 1 && (
          <div
            role="group"
            aria-label="Show chats for"
            className="flex flex-none [scrollbar-width:none] gap-1.5 overflow-x-auto border-b border-border px-4 py-2.5"
          >
            {[
              { id: "all", label: "All family", count: all.length },
              ...people.map((p) => ({
                id: p,
                label: p.split(" ")[0] ?? p,
                count: all.filter((c) => c.patientName === p).length,
              })),
            ].map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={who === o.id}
                title={o.id === "all" ? "Everyone's chats" : o.id}
                onClick={() => {
                  setWho(o.id);
                  setOpen(null);
                }}
                className={cn(
                  "inline-flex h-8 flex-none cursor-pointer items-center gap-1.5 rounded-full border px-3 text-caption font-semibold whitespace-nowrap transition-colors",
                  who === o.id
                    ? "border-accent-fill bg-accent-fill text-on-accent"
                    : "border-border-strong text-ink-700 hover:bg-canvas",
                )}
              >
                {o.label}
                <span className={who === o.id ? "text-on-accent/80" : "text-ink-500"}>
                  {o.count}
                </span>
              </button>
            ))}
          </div>
        )}
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {list.length === 0 && (
            <li className="px-4 py-6 text-small text-ink-500">No chats for this person yet.</li>
          )}
          {list.map((c) => {
            const on = c.id === current?.id;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setOpen(c.id)}
                  className={cn(
                    "relative flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors",
                    on ? "bg-accent-tint" : "hover:bg-canvas",
                  )}
                >
                  {on && (
                    <span
                      className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-accent-fill"
                      aria-hidden="true"
                    />
                  )}
                  <span className="rounded-full">
                    <Avatar name={c.title} size={40} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-small font-semibold text-ink-900">
                        {c.title}
                      </span>
                      {c.lastAt && (
                        <span className="flex-none text-caption text-ink-500">
                          {relativeTime(c.lastAt)}
                        </span>
                      )}
                    </span>
                    {c.patientName && (
                      <span className="mt-0.5 mb-0.5 inline-flex max-w-full items-center rounded-tag border border-border-strong px-1.5 text-caption font-medium text-ink-700">
                        <span className="truncate">For {c.patientName}</span>
                      </span>
                    )}
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-caption text-ink-500">
                        {c.lastMessage ?? c.subtitle}
                      </span>
                      {c.unread > 0 && (
                        <span className="grid h-5 min-w-5 flex-none place-items-center rounded-full bg-accent-fill px-1.5 text-caption font-semibold text-on-accent">
                          {c.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {current && (
        <section className="flex min-h-0 flex-col">
          <header className="flex h-[66px] flex-none items-center gap-3 bg-accent-fill px-5 text-on-accent">
            <span className="rounded-full ring-2 ring-on-accent/50">
              <Avatar name={current.title} size={42} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-section font-semibold">{current.title}</span>
              <span className="block truncate text-caption text-on-accent/80">
                {current.subtitle}
                {current.patientName ? ` · about ${current.patientName}` : ""}
              </span>
            </span>
            <span className="hidden items-center gap-1.5 rounded-full bg-on-accent/15 px-3 py-1 text-caption font-semibold sm:inline-flex">
              <ShieldCheck className="size-3.5" aria-hidden="true" /> Secure chat
            </span>
          </header>
          <div className="flex min-h-0 flex-1 flex-col">
            <ChatThread key={current.id} conversationId={current.id} myId={myId} />
          </div>
        </section>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------- payments */

/** The bar colour for an invoice's status. */
const STRIP: Record<TagTone, string> = {
  healthy: "bg-healthy",
  watch: "bg-watch",
  over: "bg-over",
  available: "bg-available",
  neutral: "bg-accent-fill",
} as Record<TagTone, string>;

function PaymentsView({ d }: { d: PortalDto }) {
  const due = d.invoices.reduce((n, i) => n + i.due, 0);
  const paid = d.invoices.reduce((n, i) => n + i.paid, 0);
  const billed = d.invoices.reduce((n, i) => n + i.total, 0);
  const share = billed > 0 ? Math.round((paid / billed) * 100) : 0;
  const owing = d.invoices.filter((i) => i.due > 0);
  const f = d.funding;
  const now = useNow();
  const daysLeft =
    f?.end && now !== null ? Math.ceil((Date.parse(f.end) - now) / 86_400_000) : null;
  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <section
          aria-label="Funding"
          className="relative isolate overflow-hidden rounded-card bg-sidebar p-6 text-sidebar-ink shadow-lift xl:col-span-2"
        >
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -bottom-24 -z-10 h-72 w-72 text-sidebar-ink opacity-[0.06]"
            viewBox="0 0 256 256"
            fill="none"
          >
            <circle cx="128" cy="128" r="112" stroke="currentColor" strokeWidth="28" />
            <circle cx="128" cy="128" r="56" stroke="currentColor" strokeWidth="20" />
          </svg>
          <div className="flex items-start justify-between gap-3">
            <span className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-control bg-accent-fill text-on-accent">
                <Landmark className="size-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-caption font-semibold tracking-wide text-sidebar-muted uppercase">
                  Your funding
                </span>
                <span className="block text-h2 leading-tight font-bold">
                  {f?.program || "No funding on file"}
                </span>
              </span>
            </span>
            {f?.status && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-healthy-bg px-2.5 py-1 text-caption font-semibold text-healthy">
                <span className="size-1.5 rounded-full bg-healthy" aria-hidden="true" />
                {f.status}
              </span>
            )}
          </div>
          {f && (
            <dl className="mt-6 grid grid-cols-3 gap-3">
              {(
                [
                  ["Managed by", f.type || "—"],
                  ["Plan ends", f.end ? shortDate(f.end) : "—"],
                  [
                    "Time left",
                    daysLeft === null ? "—" : daysLeft > 0 ? `${daysLeft} days` : "Ended",
                  ],
                ] as [string, string][]
              ).map(([k, v]) => (
                <div key={k} className="rounded-control bg-sidebar-hover px-3 py-2.5">
                  <dt className="text-caption text-sidebar-muted">{k}</dt>
                  <dd className="text-small font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <section
          aria-label="To pay"
          className="relative isolate flex flex-col overflow-hidden rounded-card bg-accent-fill p-6 text-on-accent shadow-lift"
        >
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-16 -z-10 h-56 w-56 text-on-accent opacity-[0.08]"
            viewBox="0 0 256 256"
            fill="none"
          >
            <circle cx="128" cy="128" r="112" stroke="currentColor" strokeWidth="28" />
          </svg>
          <span className="flex items-center gap-2 text-small font-semibold text-on-accent/85">
            <span className="grid size-9 place-items-center rounded-control bg-on-accent/15">
              <Wallet className="size-4.5" aria-hidden="true" />
            </span>
            To pay
          </span>
          <p className="mt-4 text-[2.25rem] leading-none font-bold tracking-tight tabular-nums">
            {money(due)}
          </p>
          <p className="mt-2 text-small text-on-accent/85">
            {owing.length === 0
              ? "Nothing owing. Thank you."
              : `Across ${owing.length} invoice${owing.length === 1 ? "" : "s"}`}
          </p>
          {owing.length > 0 && (
            <ul className="mt-auto flex flex-wrap gap-1.5 pt-4">
              {owing.slice(0, 3).map((i) => (
                <li
                  key={i.id}
                  className="rounded-full bg-on-accent/15 px-2.5 py-0.5 font-mono text-caption font-semibold"
                >
                  {i.number}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Paid so far"
          className="flex flex-col rounded-card border border-border bg-surface p-6 shadow-lift"
        >
          <span className="flex items-center gap-2 text-small font-semibold text-ink-700">
            <span className="grid size-9 place-items-center rounded-control bg-healthy-bg text-healthy">
              <CircleCheck className="size-4.5" aria-hidden="true" />
            </span>
            Paid so far
          </span>
          <p className="mt-4 text-[2.25rem] leading-none font-bold tracking-tight text-ink-900 tabular-nums">
            {money(paid)}
          </p>
          <p className="mt-2 text-small text-ink-500">
            of {money(billed)} billed · {d.invoices.length} invoice
            {d.invoices.length === 1 ? "" : "s"}
          </p>
          <div className="mt-auto pt-4">
            <div
              className="h-2.5 overflow-hidden rounded-full bg-sunken"
              role="progressbar"
              aria-label="Share paid"
              aria-valuenow={share}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full rounded-full bg-healthy" style={{ width: `${share}%` }} />
            </div>
            <p className="mt-1.5 text-caption font-semibold text-healthy">{share}% paid</p>
          </div>
        </section>
      </div>

      <section aria-labelledby="invoices-title">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 id="invoices-title" className="text-section font-semibold text-ink-900">
            Invoices
          </h2>
          <span className="text-caption text-ink-500">Newest first</span>
        </div>
        {d.invoices.length === 0 ? (
          <EmptyNote title="No invoices yet.">They appear here once a visit is billed.</EmptyNote>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {d.invoices.map((inv) => {
              const tone = statusTone(inv.status);
              const part = inv.total > 0 ? Math.round((inv.paid / inv.total) * 100) : 0;
              return (
                <li
                  key={inv.id}
                  className="group flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-lift transition-transform hover:-translate-y-0.5"
                >
                  <span className={cn("h-1.5", STRIP[tone])} aria-hidden="true" />
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <span className="grid size-11 place-items-center rounded-control bg-accent-tint text-accent">
                        <Receipt className="size-5" aria-hidden="true" />
                      </span>
                      <Tag tone={tone}>{inv.status}</Tag>
                    </div>
                    <p className="mt-4 font-mono text-small font-semibold text-ink-900">
                      {inv.number}
                    </p>
                    <p className="text-caption text-ink-500">
                      {inv.issuedAt ? `Issued ${shortDate(inv.issuedAt)}` : "Not issued yet"}
                    </p>
                    {inv.lines.length > 0 && (
                      <p className="mt-2 line-clamp-2 text-caption text-ink-700">
                        {inv.lines
                          .slice(0, 2)
                          .map((l) => l.description)
                          .join(" · ")}
                      </p>
                    )}
                    <p className="mt-4 text-h2 leading-none font-bold text-ink-900 tabular-nums">
                      {money(inv.total)}
                    </p>
                    <div className="mt-auto pt-4">
                      <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
                        <div
                          className="h-full rounded-full bg-healthy"
                          style={{ width: `${part}%` }}
                        />
                      </div>
                      <p className="mt-1.5 flex justify-between text-caption">
                        <span className="text-ink-500">Paid {money(inv.paid)}</span>
                        <span
                          className={cn(
                            "font-semibold",
                            inv.due > 0 ? "text-accent" : "text-healthy",
                          )}
                        >
                          {inv.due > 0 ? `${money(inv.due)} to pay` : "Settled"}
                        </span>
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------- referrals */

function ReferralsView({ d, reload }: { d: PortalDto; reload: () => void }) {
  const requests = useCareRequests();
  const [ask, setAsk] = useState<OpenRequest | null>(null);
  // Opened from a notification (?ref=…): that referral shows at once. The view renders only
  // after the portal data loads in the browser, so reading the address here is safe.
  const [open, setOpen] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("ref"),
  );
  const shown = d.referrals.find((r) => r.ref === open) ?? null;
  const me = d.profile.legalName || d.profile.preferredName || "You";
  return (
    <div className="flex flex-col gap-6">
      {ask && (
        <RequestSheet
          ask={ask}
          onClose={() => setAsk(null)}
          onSent={() => {
            setAsk(null);
            requests.reload();
          }}
        />
      )}
      <RequestButtons data={requests.data} onOpen={setAsk} />
      <section aria-labelledby="my-requests">
        <h2 id="my-requests" className="mb-3 text-section font-semibold text-ink-900">
          My requests
        </h2>
        <MyRequests requests={requests} onOpen={setAsk} />
      </section>
      <h2 className="text-section font-semibold text-ink-900">Referrals</h2>
      {d.referrals.length === 0 ? (
        <EmptyNote title="No referrals.">
          Referrals someone else made for you appear here with their progress.
        </EmptyNote>
      ) : (
        <section className="overflow-hidden rounded-card border border-border bg-surface shadow-lift">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead className="bg-sunken">
                <tr className="label-caps text-ink-500">
                  <th className="px-5 py-3 font-semibold">For</th>
                  <th className="px-3 py-3 font-semibold">Services</th>
                  <th className="px-3 py-3 font-semibold">Reference</th>
                  <th className="px-3 py-3 font-semibold">Sent</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="w-12 px-5 py-3" aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {d.referrals.map((r) => {
                  const who = r.forOther ?? me;
                  return (
                    <tr
                      key={r.ref}
                      tabIndex={0}
                      onClick={() => setOpen(r.ref)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") setOpen(r.ref);
                      }}
                      className="group cursor-pointer border-t border-border transition-colors hover:bg-accent-tint/40 focus-visible:bg-accent-tint/40 focus-visible:outline-none"
                    >
                      <td className="px-5 py-3.5">
                        <span className="flex items-center gap-3">
                          <Avatar name={who} kind="patient" size={40} />
                          <span className="min-w-0">
                            <span className="block font-semibold text-ink-900 group-hover:text-accent">
                              {who}
                            </span>
                            <span className="block text-caption text-ink-500">
                              {r.forOther ? "Referred by you" : "Your own referral"}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-3.5">
                        <span className="flex flex-wrap gap-1.5">
                          {r.services.map((x) => (
                            <span
                              key={x.name}
                              className="rounded-full bg-accent-tint px-2.5 py-0.5 text-caption font-semibold text-accent"
                            >
                              {x.name}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 font-mono text-caption text-ink-700">{r.ref}</td>
                      <td className="px-3 py-3.5 text-small text-ink-700">
                        {shortDate(r.submitted)}
                      </td>
                      <td className="px-3 py-3.5">
                        <span className="flex flex-col items-start gap-1">
                          <Tag tone={statusTone(r.status)}>{r.status}</Tag>
                          {r.actionNeeded && (
                            <span className="text-caption font-semibold text-watch">
                              Details needed
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <ChevronRight
                          className="inline size-5 text-ink-500 transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-border md:hidden">
            {d.referrals.map((r) => {
              const who = r.forOther ?? me;
              return (
                <li key={r.ref}>
                  <button
                    type="button"
                    onClick={() => setOpen(r.ref)}
                    className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left hover:bg-accent-tint/40"
                  >
                    <Avatar name={who} kind="patient" size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink-900">{who}</span>
                      <span className="block truncate text-caption text-ink-500">
                        {r.services.map((x) => x.name).join(", ")} · {shortDate(r.submitted)}
                      </span>
                    </span>
                    <Tag tone={statusTone(r.status)}>{r.status}</Tag>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {shown && <ReferralProfile r={shown} me={me} reload={reload} onClose={() => setOpen(null)} />}
    </div>
  );
}

/**
 * One referral as a profile: who it is for, what was asked, and its progress. Someone who referred
 * another person sees progress only, never their care.
 */
function ReferralProfile({
  r,
  me,
  reload,
  onClose,
}: {
  r: PortalDto["referrals"][number];
  me: string;
  reload: () => void;
  onClose: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const [sending, setSending] = useState(false);
  const who = r.forOther ?? me;
  const stages = [
    "Submitted",
    "Under review",
    "Being assessed by our team",
    "Funding Review",
    "Accepted",
  ];
  const reached = new Set(r.timeline.map((t) => t.status.toLowerCase()));
  const done = stages.filter((s) => reached.has(s.toLowerCase())).length;
  const pct = Math.round((Math.max(done, 1) / stages.length) * 100);
  return (
    <Sheet title="Referral" description={r.ref} onClose={onClose} size="md">
      <div className="flex flex-col gap-5">
        <section className="flex flex-wrap items-center gap-4 rounded-card bg-accent-tint p-5">
          <Avatar name={who} kind="patient" size={64} />
          <div className="min-w-0 flex-1">
            <p className="type-display text-h2 text-ink-900">{who}</p>
            <p className="text-small text-ink-700">
              {r.forOther ? "You referred them" : "Your own referral"} · sent{" "}
              {shortDate(r.submitted)}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Tag tone={statusTone(r.status)}>{r.status}</Tag>
              {r.services.map((x) => (
                <span
                  key={x.name}
                  className="rounded-full bg-surface px-2.5 py-0.5 text-caption font-semibold text-accent"
                >
                  {x.name}
                </span>
              ))}
            </div>
          </div>
        </section>

        {r.forOther && r.clientId ? (
          <div className="flex flex-wrap items-center gap-3 rounded-card border border-accent/30 bg-surface p-4">
            <UserPlus className="size-5 flex-none text-accent" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-small text-ink-700">
              <strong className="text-ink-900">{r.forOther} is on your family list.</strong> Open
              their portal to see their visits, plan and messages.
            </p>
            <Button variant="primary" onClick={() => void switchTo(r.clientId)}>
              Open {r.forOther.split(" ")[0]}&apos;s portal
            </Button>
          </div>
        ) : r.forOther ? (
          <p className="flex items-start gap-2 rounded-control bg-available-bg px-3 py-2 text-small text-available">
            <UserPlus className="mt-0.5 size-4 flex-none" aria-hidden="true" />
            <span>
              Once Medisense accepts this referral, {r.forOther} joins your family list and you can
              open their portal from here.
            </span>
          </p>
        ) : null}
        {r.actionNeeded && (
          <section className="rounded-card border-2 border-watch bg-watch-bg p-5">
            <p className="flex items-center gap-2 text-section font-semibold text-ink-900">
              <CircleAlert className="size-5 flex-none text-watch" aria-hidden="true" />
              Medisense needs a few details
            </p>
            {r.asked.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1.5">
                {r.asked.map((x) => (
                  <li key={x} className="flex items-start gap-2 text-body text-ink-900">
                    <span
                      aria-hidden="true"
                      className="mt-2 size-1.5 flex-none rounded-full bg-watch"
                    />
                    {x}
                  </li>
                ))}
              </ul>
            )}
            {r.question && (
              <p className="mt-3 rounded-control bg-surface px-3 py-2 text-small text-ink-700 italic">
                &ldquo;{r.question}&rdquo;
              </p>
            )}
            <textarea
              aria-label="Your answer"
              rows={4}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Write the details here. You can also send documents from Documents and reports."
              className="mt-3 w-full rounded-(--radius-field) border border-border-strong bg-surface px-3 py-2 text-small text-ink-900 outline-none placeholder:text-ink-400 focus:border-accent focus:shadow-focus"
            />
            <div className="mt-3 flex justify-end">
              <Button
                variant="primary"
                loading={sending}
                disabled={answer.trim().length < 2}
                onClick={async () => {
                  setSending(true);
                  const ok = await act(
                    { type: "referral-answer", ref: r.ref, text: answer, file: "" },
                    reload,
                    "Sent. It's back with our team.",
                  );
                  setSending(false);
                  if (ok) {
                    setAnswer("");
                    onClose();
                  }
                }}
              >
                Send the details
              </Button>
            </div>
          </section>
        )}

        <section className="rounded-card border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-section text-ink-900">Progress</h3>
            <span className="text-caption font-semibold text-ink-700">{pct}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
            <div className="h-full rounded-full bg-accent-fill" style={{ width: `${pct}%` }} />
          </div>
          <ol className="relative mt-5 ml-2 flex flex-col gap-4 border-l-2 border-border pl-5">
            {r.timeline.map((t, i) => (
              <li key={i} className="relative">
                <span
                  className={cn(
                    "absolute top-1 -left-[27px] size-3 rounded-full border-2 border-surface",
                    i === r.timeline.length - 1 ? "bg-accent ring-4 ring-accent-tint" : "bg-accent",
                  )}
                  aria-hidden="true"
                />
                <p className="text-small font-semibold text-ink-900">{t.status}</p>
                <p className="text-caption text-ink-500">
                  {shortDate(t.at)}
                  {t.note ? ` · ${t.note}` : ""}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {r.services.length > 0 && (
          <section className="rounded-card border border-border bg-surface p-5">
            <h3 className="text-section text-ink-900">Services asked for</h3>
            <ul className="mt-3 flex flex-col gap-2">
              {r.services.map((x) => (
                <li
                  key={x.name}
                  className="flex items-center justify-between gap-3 rounded-control bg-sunken px-3 py-2 text-small"
                >
                  <span className="font-semibold text-ink-900">{x.name}</span>
                  <Tag tone={statusTone(x.status)}>{x.status}</Tag>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Sheet>
  );
}

/* -------------------------------------------------------------------- account */

/** The account page's main action: set or change the password, in a centred modal. */
function PasswordAction() {
  const { data } = usePatientSignIn();
  const [open, setOpen] = useState(false);
  const has = Boolean(data?.hasPassword);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 flex-none cursor-pointer items-center gap-2 self-start rounded-control bg-surface px-4 text-small font-semibold text-accent shadow-lift transition-transform hover:-translate-y-px active:scale-[0.98] lg:self-center"
      >
        <KeyRound className="size-4" aria-hidden="true" />
        {has ? "Change password" : "Set a password"}
      </button>
      {open && (
        <Sheet
          title={has ? "Change your password" : "Set a password"}
          description="Sign in with your email and password, instead of a code every time."
          onClose={() => setOpen(false)}
          size="sm"
        >
          <PasswordForm onDone={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  );
}

function AccountView({ d, name }: { d: PortalDto; name: string }) {
  const p = d.profile;
  const signIn = usePatientSignIn();
  const given = d.consents.filter((c) => /given|granted|yes/i.test(c.state)).length;
  const consentIcon = (state: string): LucideIcon =>
    /given|granted|yes/i.test(state)
      ? CircleCheck
      : /refus|withdr|declin/i.test(state)
        ? CircleX
        : CircleDashed;
  const security: [LucideIcon, string, string, string][] = [
    [UserRound, "Signed in as", name, "bg-accent-tint text-accent"],
    [Mail, "Sign-in email", p.email || "—", "bg-kind-blue/12 text-kind-blue"],
    [
      KeyRound,
      "Sign-in options",
      signIn.data?.hasPassword ? "Password or email code" : "Email code · no password yet",
      "bg-kind-violet/12 text-kind-violet",
    ],
    [
      ShieldCheck,
      "Privacy",
      "Every opening of your record is logged",
      "bg-healthy-bg text-healthy",
    ],
  ];
  return (
    <div className="flex flex-col gap-6">
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {security.map(([Icon, k, v, tile]) => (
          <li
            key={k}
            className="flex items-center gap-3 rounded-card border border-border bg-surface p-4 shadow-lift"
          >
            <span className={cn("grid size-11 flex-none place-items-center rounded-card", tile)}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-caption text-ink-500">{k}</span>
              <span className="block truncate text-small font-semibold text-ink-900" title={v}>
                {v}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <div className="grid items-stretch gap-6 xl:grid-cols-3">
        <Card title="Your details" className="xl:col-span-2">
          <dl className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {(
              [
                [UserRound, "Legal name", p.legalName],
                [CalendarDays, "Date of birth", p.dob ? birthDate(p.dob) : ""],
                [Mail, "Email", p.email],
                [Phone, "Mobile", p.phone],
                [MapPin, "Address", p.address],
                [
                  HeartHandshake,
                  "Emergency contact",
                  p.emergency ? `${p.emergency.name} (${p.emergency.relationship})` : "",
                ],
              ] as [LucideIcon, string, string][]
            ).map(([Icon, k, v]) => (
              <div
                key={k}
                className="flex items-start gap-3 rounded-control border border-border bg-canvas p-3"
              >
                <span className="grid size-9 flex-none place-items-center rounded-control bg-accent-tint text-accent">
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <dt className="text-caption text-ink-500">{k}</dt>
                  <dd className="text-small font-semibold break-words text-ink-900">{v || "—"}</dd>
                </span>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-caption text-ink-500">
            To change your details, use Me in the phone app; legal details are checked by the office
            first.
          </p>
        </Card>
        <Card title="Who can see your record">
          {d.representatives.length === 0 ? (
            <p className="text-small text-ink-500">Only you and your care team.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {d.representatives.map((r) => (
                <li
                  key={r.name}
                  className="flex items-center gap-3 rounded-control border border-border bg-canvas p-3"
                >
                  <Avatar name={r.name} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-small font-semibold text-ink-900">{r.name}</span>
                    <span className="block text-caption text-ink-500">
                      {r.relationship || r.role}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {(r.scope.length ? r.scope : ["Limited access"]).map((sc) => (
                        <Tag key={sc} tone="outline">
                          {sc}
                        </Tag>
                      ))}
                    </span>
                  </span>
                  <Tag tone={statusTone(r.status)}>{r.status}</Tag>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card
        title="Your consents"
        action={
          <span className="text-caption text-ink-500">
            {given} of {d.consents.length} given
          </span>
        }
      >
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {d.consents.map((c) => {
            const tone = statusTone(c.state);
            const Icon = consentIcon(c.state);
            return (
              <li
                key={c.key}
                className="flex h-full flex-col gap-2 rounded-control border border-border p-3"
              >
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "grid size-9 flex-none place-items-center rounded-control",
                      tone === "healthy"
                        ? "bg-healthy-bg text-healthy"
                        : /refus|withdr|declin/i.test(c.state)
                          ? "bg-over-bg text-over"
                          : "bg-sunken text-ink-500",
                    )}
                  >
                    <Icon className="size-4.5" aria-hidden="true" />
                  </span>
                  <Tag tone={tone}>{c.state}</Tag>
                </span>
                <span className="text-small font-semibold text-ink-900">{c.label}</span>
                <span className="text-caption text-ink-500">{c.help}</span>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
