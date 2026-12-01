"use client";

import {
  ArrowRight,
  CalendarCheck,
  Check,
  ChevronsUpDown,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileText,
  HeartPulse,
  House,
  LogOut,
  MapPin,
  MessageCircle,
  Monitor,
  ShieldCheck,
  Smartphone,
  Target,
  UserPlus,
  UserRound,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { WelcomeHero } from "@/components/shell/welcome-hero";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/premium";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { Tag, type TagTone } from "@/components/ui/tag";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api, ApiError, signOut, useResource, useSession } from "@/lib/live/client";
import { linkRelationships, type FamilyDto, type FamilyPatientDto } from "@/lib/live/family";
import type { PortalAppointment, PortalDto, PortalPlan } from "@/lib/live/portal";
import { relativeTime, shortDate, slotLabel, timeOfDay } from "@/lib/live/time";
import type { ClientHomeDto } from "@/lib/live/types";
import { EmptyNote, ErrorNote, Skeleton } from "./bits";
import { ChatThread } from "./chat-thread";
import { useConversations } from "./conversations";
import { TextArea, TextField } from "./form-bits";

/* -------------------------------------------------------------------- navigation */

type View =
  | "home"
  | "patients"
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
  { id: "patients", label: "My patients", icon: Users },
  { id: "appointments", label: "Appointments", icon: CalendarDays },
  { id: "telehealth", label: "Telehealth", icon: Video },
  { id: "care", label: "Care plan and goals", icon: Target },
  { id: "documents", label: "Documents and reports", icon: FileText },
  { id: "messages", label: "Messages", icon: MessageCircle },
  { id: "payments", label: "Funding and payments", icon: CreditCard },
  { id: "referrals", label: "Referrals", icon: ClipboardList },
  { id: "account", label: "Account and security", icon: ShieldCheck },
];

const TITLES: Record<View, { title: string; line: string }> = {
  home: { title: "Home", line: "" },
  patients: {
    title: "My patients",
    line: "Everyone on your account, and requests to add someone you care for.",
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
  referrals: { title: "Referrals", line: "Referrals you've made and anything we still need." },
  account: {
    title: "Account and security",
    line: "Your details, how we contact you, and who can see your record.",
  },
};

/** The open page, kept in the address (?view=…) so refresh and back work. */
function useView() {
  const [view, setViewState] = useState<View>("home");
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("view");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
    if (NAV.some((n) => n.id === wanted)) setViewState(wanted as View);
  }, []);
  const setView = useCallback((next: View) => {
    setViewState(next);
    const url = new URL(window.location.href);
    if (next === "home") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    window.history.pushState(null, "", url);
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
  const { user, loading } = useSession();
  const [view, setView] = useView();
  const signedIn = user?.role === "client";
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
  const unread = (chats.data?.conversations ?? []).reduce((n, c) => n + c.unread, 0);
  const newDocs = (portal.data?.documents ?? []).filter((d) => d.unread).length;
  const due = (portal.data?.invoices ?? []).reduce((n, i) => n + i.due, 0);

  if (loading)
    return (
      <div className="p-10">
        <Skeleton className="h-64" />
      </div>
    );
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
    <div className="min-h-dvh bg-page lg:grid lg:grid-cols-[288px_minmax(0,1fr)]">
      <aside className="border-b border-border bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0">
        <div className="flex items-center gap-3 px-6 pt-6 pb-5">
          <span className="grid size-10 place-items-center rounded-control bg-accent-fill text-on-accent">
            <HeartPulse className="size-5" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-section font-semibold text-ink-900">Medisense</span>
            <span className="block text-caption text-ink-500">Patient portal</span>
          </span>
        </div>
        <PatientSwitcher
          patients={patients}
          fallbackName={home.data?.name ?? user.name}
          fallbackMrn={home.data?.mrn ?? portal.data?.profile.mrn ?? ""}
          onManage={() => setView("patients")}
        />
        <nav
          aria-label="Portal"
          className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-y-auto"
        >
          {NAV.map((n) => {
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
                    ? "bg-accent-fill text-on-accent"
                    : "text-ink-700 hover:bg-accent-tint hover:text-accent",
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
        <div className="hidden flex-col gap-1 border-t border-border p-3 lg:flex">
          <Link
            href="/mobile/patient"
            className="flex h-10 items-center gap-3 rounded-control px-3 text-small font-medium text-ink-700 hover:bg-accent-tint hover:text-accent hover:no-underline"
          >
            <Smartphone className="size-4.5" aria-hidden="true" /> Open the phone app
          </Link>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              window.location.replace("/login");
            }}
            className="flex h-10 cursor-pointer items-center gap-3 rounded-control px-3 text-left text-small font-medium text-ink-700 hover:bg-over-bg hover:text-over"
          >
            <LogOut className="size-4.5" aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>

      <main className="mx-auto w-full max-w-[1240px] px-4 py-6 md:px-8 lg:py-8">
        {viewing && viewing.relationship !== "Self" && (
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-card border border-accent/40 bg-accent-tint px-4 py-3 text-small text-ink-900">
            <Users className="size-4 text-accent" aria-hidden="true" />
            <span className="flex-1">
              You&apos;re looking at <strong>{viewing.name}</strong>&apos;s record as their{" "}
              {viewing.relationship.toLowerCase()}.
            </span>
            <button
              type="button"
              onClick={() => void switchTo(null)}
              className="cursor-pointer font-semibold text-accent hover:underline"
            >
              Back to my own record
            </button>
          </div>
        )}
        {view !== "home" && (
          <header className="mb-6">
            <h1 className="type-display text-h1 text-ink-900">{page.title}</h1>
            <p className="mt-1 text-body text-ink-700">{page.line}</p>
          </header>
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
        ) : view === "patients" ? (
          <MyPatientsView family={family.data} reload={family.reload} />
        ) : view === "home" ? (
          <>
            {patients.length > 1 && <FamilyOverview patients={patients} />}
            <HomeView
              home={home.data}
              d={portal.data}
              unread={unread}
              due={due}
              go={setView}
              reload={portal.reload}
            />
          </>
        ) : view === "appointments" ? (
          <AppointmentsView d={portal.data} reload={portal.reload} />
        ) : view === "telehealth" ? (
          <TelehealthView d={portal.data} />
        ) : view === "care" ? (
          <CareView d={portal.data} reload={portal.reload} />
        ) : view === "documents" ? (
          <DocumentsView d={portal.data} reload={portal.reload} />
        ) : view === "messages" ? (
          <MessagesView myId={user.id} />
        ) : view === "payments" ? (
          <PaymentsView d={portal.data} />
        ) : view === "referrals" ? (
          <ReferralsView d={portal.data} />
        ) : (
          <AccountView d={portal.data} name={user.name} />
        )}
      </main>
    </div>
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
        className="flex w-full cursor-pointer items-center gap-3 rounded-card border border-border bg-canvas p-3 text-left transition-colors hover:border-accent"
      >
        <Avatar name={current?.name ?? fallbackName} size={44} kind="patient" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-small font-semibold text-ink-900">
            {current?.name ?? fallbackName}
          </span>
          <span className="block truncate font-mono text-caption text-ink-500">
            {current?.mrn ?? fallbackMrn}
          </span>
        </span>
        {many && <ChevronsUpDown className="size-4 flex-none text-ink-500" aria-hidden="true" />}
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

/** Two or more people on the account: everyone's next visit at a glance, one click to open. */
function FamilyOverview({ patients }: { patients: FamilyPatientDto[] }) {
  return (
    <section aria-labelledby="family-title" className="mb-6">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id="family-title" className="text-section font-semibold text-ink-900">
            Family overview
          </h2>
          <p className="text-caption text-ink-500">
            Everyone on your account. Choose who to look at.
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {patients.map((x) => (
          <button
            key={x.clientId}
            type="button"
            onClick={() =>
              !x.active && void switchTo(x.relationship === "Self" ? null : x.clientId)
            }
            className={cn(
              "flex cursor-pointer flex-col gap-3 rounded-card border p-4 text-left shadow-lift transition-all hover:-translate-y-0.5",
              x.active
                ? "border-accent bg-accent-tint"
                : "border-border bg-surface hover:border-accent",
            )}
          >
            <span className="flex items-center gap-3">
              <Avatar name={x.name} size={44} kind="patient" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-section font-semibold text-ink-900">
                  {x.name}
                </span>
                <span className="block text-caption text-ink-500">
                  {x.relationship === "Self" ? "You" : x.relationship}
                </span>
              </span>
              {x.active && <Tag tone="healthy">Viewing</Tag>}
            </span>
            <span className="rounded-control bg-canvas px-3 py-2 text-small">
              {x.nextVisit ? (
                <>
                  <span className="block font-semibold text-ink-900">
                    Next: {slotLabel(x.nextVisit.start)}
                  </span>
                  <span className="block text-caption text-ink-500">
                    {x.nextVisit.discipline}
                    {x.nextVisit.therapistName ? ` with ${x.nextVisit.therapistName}` : ""}
                  </span>
                </>
              ) : (
                <span className="text-ink-500">No visit booked</span>
              )}
            </span>
            <span className="text-caption text-ink-500">
              {x.upcoming} upcoming visit{x.upcoming === 1 ? "" : "s"}
            </span>
          </button>
        ))}
      </div>
    </section>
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
  if (!family) return <Skeleton className="h-64" />;
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm({ ...form, [k]: v });
  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <div className="flex flex-col gap-6 xl:col-span-3">
        <Card title="On your account">
          <ul className="flex flex-col gap-3">
            {family.patients.map((x) => (
              <li
                key={x.clientId}
                className="flex flex-wrap items-center gap-3 rounded-control border border-border p-3"
              >
                <Avatar name={x.name} size={44} kind="patient" />
                <span className="min-w-0 flex-1">
                  <span className="block text-small font-semibold text-ink-900">{x.name}</span>
                  <span className="block text-caption text-ink-500">
                    {x.relationship === "Self" ? "You" : x.relationship} ·{" "}
                    <span className="font-mono">{x.mrn}</span>
                  </span>
                </span>
                {x.active ? (
                  <Tag tone="healthy">Viewing</Tag>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => void switchTo(x.relationship === "Self" ? null : x.clientId)}
                  >
                    Open
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Your requests">
          {family.requests.length === 0 ? (
            <p className="text-small text-ink-500">No requests yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {family.requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-3 text-small">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink-900">{r.patientName}</span>
                    <span className="block text-caption text-ink-500">
                      {r.relationship} · asked {relativeTime(r.requestedAt)}
                      {r.reason ? ` · ${r.reason}` : ""}
                    </span>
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
      <Card title="Link an existing patient" className="xl:col-span-2">
        <p className="-mt-2 mb-4 text-small text-ink-700">
          For a child or someone you&apos;re the authorised representative of. We check the details
          and your relationship before anything is shared. An MRN alone never opens a record.
        </p>
        {sent ? (
          <div className="flex flex-col gap-3">
            <p
              role="status"
              className="rounded-control bg-healthy-bg px-3 py-3 text-small text-healthy"
            >
              {sent}
            </p>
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
            <TextField
              label="Patient's MRN"
              required
              placeholder="MRN-12112026-0001"
              value={form.mrn}
              onChange={(v) => set("mrn", v.toUpperCase())}
            />
            <TextField
              label="Patient's date of birth"
              type="date"
              required
              max={new Date().toISOString().slice(0, 10)}
              value={form.dob}
              onChange={(v) => set("dob", v)}
            />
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
              value={form.note}
              onChange={(v) => set("note", v)}
            />
            <Button type="submit" variant="primary" loading={busy}>
              <UserPlus className="size-4" aria-hidden="true" /> Send request
            </Button>
          </form>
        )}
      </Card>
    </div>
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

function statusTone(s: string): TagTone {
  const v = s.toLowerCase();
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
          { href: "/my?view=appointments", label: "My appointments", icon: CalendarDays },
          { href: "/my?view=messages", label: "Message my team", icon: MessageCircle },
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
                        <span className="flex items-center gap-1.5 text-caption text-ink-500">
                          {isVideo(a) ? (
                            <Video className="size-3.5" aria-hidden="true" />
                          ) : (
                            <MapPin className="size-3.5" aria-hidden="true" />
                          )}
                          {a.mode}
                        </span>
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
        <Card
          title="For you today"
          action={d.actions.length > 0 && <Tag tone="watch">{d.actions.length} to do</Tag>}
        >
          {d.actions.length === 0 ? (
            <p className="text-small text-ink-500">You&apos;re all up to date.</p>
          ) : (
            <ul className="-mx-2 flex flex-col">
              {d.actions.slice(0, 5).map((a, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => go(tabFor(a.tab, a.kind))}
                    className="flex w-full cursor-pointer items-start gap-3 rounded-control px-2 py-2.5 text-left hover:bg-accent-tint"
                  >
                    <span
                      className="mt-1 size-2 flex-none rounded-full bg-watch-dot"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-small font-semibold text-ink-900">{a.title}</span>
                      <span className="block truncate text-caption text-ink-500">{a.detail}</span>
                    </span>
                    <ChevronRight
                      className="mt-0.5 size-4 flex-none text-ink-500"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Your care team" action={<More onClick={() => go("messages")}>Messages</More>}>
          <ul className="flex flex-col gap-3">
            {home.team.length === 0 ? (
              <p className="text-small text-ink-500">Your therapist appears here once assigned.</p>
            ) : (
              home.team.map((t) => (
                <li key={t.therapistName + t.discipline} className="flex items-center gap-3">
                  <Avatar name={t.therapistName} size={40} />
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
              ))
            )}
          </ul>
        </Card>
        <Card
          title="How your goals are going"
          action={<More onClick={() => go("care")}>Care plan</More>}
          className="xl:col-span-2"
        >
          {goals.length === 0 ? (
            <p className="text-small text-ink-500">
              Your goals appear here once your therapist shares your plan.
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-3">
              {goals.map((g) => (
                <li key={g.id} className="rounded-control border border-border bg-canvas p-4">
                  <p className="text-caption font-semibold text-accent">{g.service}</p>
                  <p className="mt-1 line-clamp-2 text-small font-semibold text-ink-900">
                    {g.title || g.description}
                  </p>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-caption">
                    {[
                      ["Start", g.baseline],
                      ["Now", g.current],
                      ["Goal", g.target],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-ink-500">{k}</dt>
                        <dd className="font-semibold text-ink-900">{v || "—"}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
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
          <span className="flex items-center gap-1.5">
            {isVideo(a) ? (
              <Video className="size-4" aria-hidden="true" />
            ) : (
              <MapPin className="size-4" aria-hidden="true" />
            )}
            {a.mode}
          </span>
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
        <ul className="flex flex-col gap-3">
          {list.map((a) => (
            <li key={a.id}>
              <VisitRow a={a} reload={reload} onChange={() => setChanging(a)} />
            </li>
          ))}
        </ul>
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
  return (
    <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-lift md:flex-row md:items-center">
      <DateBlock iso={a.start} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-section font-semibold text-ink-900">{timeOfDay(a.start)}</span>
          <span className="text-body text-ink-700">{a.service}</span>
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-500">
          <span className="flex items-center gap-1.5">
            <Avatar name={a.clinician} size={20} /> {a.clinician}
          </span>
          <span className="flex items-center gap-1.5">
            {isVideo(a) ? (
              <Video className="size-4" aria-hidden="true" />
            ) : (
              <MapPin className="size-4" aria-hidden="true" />
            )}
            {a.mode}
          </span>
          <span className="font-mono">{a.ref}</span>
        </p>
        {pending && (
          <p className="mt-2 text-caption font-semibold text-watch">
            You asked to {a.changeRequest?.type.toLowerCase()} this visit · waiting for the office
          </p>
        )}
      </div>
      <div className="flex flex-none flex-wrap items-center gap-2">
        {!upcoming ? (
          <Tag tone={statusTone(a.status)}>{a.status}</Tag>
        ) : a.confirmed ? (
          <Tag tone="healthy">Confirmed</Tag>
        ) : (
          <Tag tone="watch">Please confirm</Tag>
        )}
        {upcoming && a.telehealthJoinOpen && <JoinButton id={a.id} />}
        {upcoming && !a.confirmed && !a.telehealthJoinOpen && (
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
        {upcoming && (
          <Button size="sm" disabled={pending} onClick={onChange}>
            Change or cancel
          </Button>
        )}
      </div>
    </div>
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

function PlanCard({ p, reload }: { p: PortalPlan; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Card
      title={`${p.service} plan`}
      action={
        <span className="flex items-center gap-2">
          <Tag tone={statusTone(p.state)}>{p.state}</Tag>
          {!p.acknowledged && (
            <Button
              size="sm"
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
              I&apos;ve read my plan
            </Button>
          )}
        </span>
      }
    >
      <p className="-mt-2 mb-4 text-small text-ink-500">
        With {p.clinician} · version {p.version} · next review {shortDate(p.reviewDate)}
        {p.acknowledged && ` · read ${relativeTime(p.acknowledged)}`}
      </p>
      {p.precautions && (
        <p className="mb-4 rounded-control border border-over bg-over-bg px-3 py-2 text-small text-over">
          <strong>Please note:</strong> {p.precautions}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 label-caps text-ink-500">Goals</h3>
          <ul className="flex flex-col gap-3">
            {p.goals.map((g) => (
              <li key={g.id} className="rounded-control border border-border bg-canvas p-4">
                <p className="text-small font-semibold text-ink-900">{g.title || g.description}</p>
                {g.title && g.description && (
                  <p className="mt-1 text-caption text-ink-500">{g.description}</p>
                )}
                <dl className="mt-3 grid grid-cols-3 gap-2 text-caption">
                  {[
                    ["Start", g.baseline],
                    ["Now", g.current],
                    ["Goal", g.target],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-ink-500">{k}</dt>
                      <dd className="font-semibold text-ink-900">
                        {v ? `${v}${g.unit ? ` ${g.unit}` : ""}` : "—"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 label-caps text-ink-500">Practice at home</h3>
          {p.activities.length === 0 ? (
            <p className="text-small text-ink-500">No home activities yet.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {p.activities.map((x) => (
                <li key={x.id} className="rounded-control border border-border p-4">
                  <p className="flex items-center justify-between gap-2 text-small font-semibold text-ink-900">
                    {x.name}
                    <span className="text-caption font-normal text-ink-500">{x.frequency}</span>
                  </p>
                  <p className="mt-1 text-caption text-ink-700">{x.instructions}</p>
                  {x.logs[0] && (
                    <p className="mt-2 text-caption text-ink-500">
                      Last: {x.logs[0].status} · {relativeTime(x.logs[0].at)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------- documents */

function DocumentsView({ d, reload }: { d: PortalDto; reload: () => void }) {
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Card title="Shared with you" className="xl:col-span-2">
        {d.documents.length === 0 ? (
          <p className="text-small text-ink-500">Nothing shared yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {d.documents.map((doc) => (
              <li key={doc.id} className="flex items-center gap-3 py-3">
                <span className="grid size-10 flex-none place-items-center rounded-control bg-accent-tint text-accent">
                  <FileText className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-small font-semibold text-ink-900">
                    {doc.title}
                    {doc.unread && <Tag tone="available">New</Tag>}
                  </span>
                  <span className="block text-caption text-ink-500">
                    {doc.kind} · {shortDate(doc.date)} · version {doc.version}
                  </span>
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
                    className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border-strong px-3 text-caption font-semibold text-ink-900 hover:border-accent hover:text-accent hover:no-underline"
                  >
                    Open <ArrowRight className="size-3.5" aria-hidden="true" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Your uploads">
        {d.uploads.length === 0 ? (
          <p className="text-small text-ink-500">
            Nothing uploaded yet. Use the phone app to take a photo of a document.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {d.uploads.map((u, i) => (
              <li key={i} className="flex items-center justify-between gap-2 text-small">
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink-900">{u.name}</span>
                  <span className="text-caption text-ink-500">
                    {u.category} · {relativeTime(u.at)}
                  </span>
                </span>
                <Tag tone={statusTone(u.status)}>{u.status}</Tag>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------- messages */

function MessagesView({ myId }: { myId: string }) {
  const chats = useConversations();
  const list = chats.data?.conversations ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const current = list.find((c) => c.id === open) ?? list[0];
  if (chats.error && !chats.data) return <ErrorNote message={chats.error} onRetry={chats.reload} />;
  if (!chats.data) return <Skeleton className="h-96" />;
  if (list.length === 0)
    return (
      <EmptyNote title="No conversations yet.">
        Your therapist can message you once you&apos;re in care.
      </EmptyNote>
    );
  return (
    <div className="grid h-[calc(100dvh-12rem)] min-h-[520px] overflow-hidden rounded-card border border-border bg-surface shadow-lift md:grid-cols-[320px_minmax(0,1fr)]">
      <ul className="overflow-y-auto border-b border-border md:border-r md:border-b-0">
        {list.map((c) => {
          const on = c.id === current?.id;
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setOpen(c.id)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors",
                  on ? "bg-accent-tint" : "hover:bg-canvas",
                )}
              >
                <Avatar name={c.title} size={40} />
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
      {current && (
        <section className="flex min-h-0 flex-col">
          <header className="flex items-center gap-3 border-b border-border px-5 py-3">
            <Avatar name={current.title} size={36} />
            <span>
              <span className="block text-small font-semibold text-ink-900">{current.title}</span>
              <span className="block text-caption text-ink-500">{current.subtitle}</span>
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

function PaymentsView({ d }: { d: PortalDto }) {
  const due = d.invoices.reduce((n, i) => n + i.due, 0);
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Funding">
          {d.funding ? (
            <dl className="grid grid-cols-2 gap-3 text-small">
              {[
                ["Program", d.funding.program],
                ["Managed by", d.funding.type],
                ["Plan ends", d.funding.end ? shortDate(d.funding.end) : "—"],
                ["Status", d.funding.status],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-caption text-ink-500">{k}</dt>
                  <dd className="font-semibold text-ink-900">{v || "—"}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-small text-ink-500">No funding on file.</p>
          )}
        </Card>
        <Card title="To pay">
          <p className="type-display text-h1 text-ink-900">{money(due)}</p>
          <p className="mt-1 text-small text-ink-500">
            across {d.invoices.filter((i) => i.due > 0).length} invoice(s)
          </p>
        </Card>
        <Card title="Paid so far">
          <p className="type-display text-h1 text-ink-900">
            {money(d.invoices.reduce((n, i) => n + i.paid, 0))}
          </p>
          <p className="mt-1 text-small text-ink-500">{d.invoices.length} invoice(s) issued</p>
        </Card>
      </div>
      <Card title="Invoices">
        {d.invoices.length === 0 ? (
          <p className="text-small text-ink-500">No invoices yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-small">
              <thead className="bg-sunken">
                <tr>
                  {["Invoice", "Issued", "Paid by", "Total", "Due", "Status"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left label-caps text-ink-500">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {d.invoices.map((i) => (
                  <tr key={i.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-ink-900">{i.number}</td>
                    <td className="px-4 py-3 text-ink-700">
                      {i.issuedAt ? shortDate(i.issuedAt) : "—"}
                    </td>
                    <td className="px-4 py-3 text-ink-700">{i.payer}</td>
                    <td className="px-4 py-3 text-ink-900 tabular-nums">{money(i.total)}</td>
                    <td className="px-4 py-3 font-semibold text-ink-900 tabular-nums">
                      {money(i.due)}
                    </td>
                    <td className="px-4 py-3">
                      <Tag tone={statusTone(i.status)}>{i.status}</Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------- referrals */

function ReferralsView({ d }: { d: PortalDto }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-end">
        <Link
          href="/refer"
          className="inline-flex h-10 items-center gap-2 rounded-control bg-accent-fill px-4 text-small font-semibold text-on-accent hover:bg-accent-fill-hover hover:text-on-accent hover:no-underline"
        >
          <ClipboardList className="size-4" aria-hidden="true" /> Make a new referral
        </Link>
      </div>
      {d.referrals.length === 0 ? (
        <EmptyNote title="No referrals.">
          Referrals you make appear here with their progress.
        </EmptyNote>
      ) : (
        d.referrals.map((r) => (
          <Card
            key={r.ref}
            title={r.services.map((s) => s.name).join(", ") || "Referral"}
            action={<Tag tone={statusTone(r.status)}>{r.status}</Tag>}
          >
            <p className="-mt-2 mb-4 font-mono text-caption text-ink-500">
              {r.ref} · sent {shortDate(r.submitted)}
            </p>
            {r.actionNeeded && (
              <p className="mb-4 rounded-control bg-watch-bg px-3 py-2 text-small text-watch">
                <strong>We need:</strong> {r.actionNeeded}
              </p>
            )}
            <ol className="relative ml-2 flex flex-col gap-4 border-l-2 border-border pl-5">
              {r.timeline.map((t, i) => (
                <li key={i} className="relative">
                  <span
                    className="absolute top-1 -left-[27px] size-3 rounded-full border-2 border-surface bg-accent"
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
          </Card>
        ))
      )}
    </div>
  );
}

/* -------------------------------------------------------------------- account */

function AccountView({ d, name }: { d: PortalDto; name: string }) {
  const p = d.profile;
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card title="Your details">
        <div className="mb-4 flex items-center gap-4">
          <Avatar name={name} size={64} kind="patient" />
          <span>
            <span className="block text-section font-semibold text-ink-900">
              {p.preferredName || p.legalName}
            </span>
            <span className="block font-mono text-caption text-ink-500">{p.mrn}</span>
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-4 text-small">
          {[
            ["Legal name", p.legalName],
            ["Date of birth", p.dob ? shortDate(p.dob) : "—"],
            ["Email", p.email],
            ["Mobile", p.phone],
            ["Address", p.address],
            [
              "Emergency contact",
              p.emergency ? `${p.emergency.name} (${p.emergency.relationship})` : "—",
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-caption text-ink-500">{k}</dt>
              <dd className="font-semibold break-words text-ink-900">{v || "—"}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-caption text-ink-500">
          To change your details, use Me in the phone app; legal details are checked by the office
          first.
        </p>
      </Card>
      <div className="flex flex-col gap-6">
        <Card title="Who can see your record">
          {d.representatives.length === 0 ? (
            <p className="text-small text-ink-500">Only you and your care team.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {d.representatives.map((r) => (
                <li key={r.name} className="flex items-center gap-3">
                  <Avatar name={r.name} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-small font-semibold text-ink-900">{r.name}</span>
                    <span className="block text-caption text-ink-500">
                      {r.relationship || r.role} · {r.scope.join(", ") || "Limited access"}
                    </span>
                  </span>
                  <Tag tone={statusTone(r.status)}>{r.status}</Tag>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Your consents">
          <ul className="flex flex-col gap-3">
            {d.consents.map((c) => (
              <li key={c.key} className="flex items-start justify-between gap-3 text-small">
                <span>
                  <span className="block font-semibold text-ink-900">{c.label}</span>
                  <span className="block text-caption text-ink-500">{c.help}</span>
                </span>
                <Tag tone={statusTone(c.state)}>{c.state}</Tag>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Sign-in and security">
          <ul className="flex flex-col gap-3 text-small text-ink-700">
            <li className="flex items-center gap-3">
              <UserRound className="size-4 text-accent" aria-hidden="true" /> Signed in as {name}
            </li>
            <li className="flex items-center gap-3">
              <ShieldCheck className="size-4 text-accent" aria-hidden="true" /> Every time your
              record is opened, it&apos;s logged.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
