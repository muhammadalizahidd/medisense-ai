"use client";

import { usePathname } from "next/navigation";
import { useCallback, useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Empty } from "@/features/admin-flow/ui";
import { useResource, useSession } from "@/lib/live/client";
import type { AccessScope, FamilyDto } from "@/lib/live/family";
import type { PortalDto } from "@/lib/live/portal";
import type { ClientHomeDto } from "@/lib/live/types";
import { ErrorNote, Skeleton } from "./bits";
import { useConversations } from "./conversations";
import { PatientAssistant, usePatientEnhance } from "./enhance-patient";
import { PatientStarter } from "./patient-starter";
import { AccountView } from "./portal-account-web";
import { CareView } from "./portal-care-web";
import { FamilyView, switchTo } from "./portal-family-web";
import { sendPortal, type Run } from "./portal-forms";
import { HomeView } from "./portal-home-web";
import type { Go, View } from "./portal-kit";
import { usePortalLook } from "./portal-look";
import { MessagesView } from "./portal-messages-web";
import { PortalTabBar, PortalTopBar, SECTIONS } from "./portal-shell";
import { VisitsView } from "./portal-visits-web";

/* -------------------------------------------------------------------- navigation */

const PAGES: Record<View, string> = {
  home: "Home",
  visits: "Visits",
  care: "Care plan",
  history: "History",
  documents: "Documents",
  requests: "Therapy requests",
  messages: "Messages",
  family: "My family",
  account: "Account",
};
const isView = (v: string | undefined): v is View => v !== undefined && Object.hasOwn(PAGES, v);

/** The module each page needs when looking at a linked patient. */
const VIEW_SCOPE: Partial<Record<View, AccessScope>> = {
  visits: "Appointments",
  care: "Care plan",
  documents: "Documents",
  messages: "Messages",
};

const HISTORY_VIEWS: View[] = ["care", "visits", "documents"];

/**
 * The page in the address: /patient/home, /patient/visits and so on. Switching pages pushes the
 * address without a reload; Next keeps usePathname in step, so links, Back and Forward work.
 */
function useView() {
  const part = usePathname().split("/")[2];
  const view: View = isView(part) ? part : "home";
  const [chat, setChat] = useState<string | null>(null);
  const go = useCallback((next: View, open?: string) => {
    setChat(open ?? null);
    window.history.pushState(null, "", `/patient/${next}`);
    window.scrollTo({ top: 0 });
  }, []);
  return [view, go, chat] as const;
}

/* -------------------------------------------------------------------- shell */

export function PatientWebPortal() {
  const { user, loading, reload: reloadUser } = useSession();
  const [view, go, chat] = useView();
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
  const allowed = (v: View): boolean => {
    if (v === "family") return family.data?.main !== false;
    // The history shows whichever parts were shared, so any one of them opens it.
    if (v === "history") return HISTORY_VIEWS.some(allowed);
    const need = VIEW_SCOPE[v];
    return !need || !viewing?.scope || viewing.scope.includes(need);
  };
  const unread = (chats.data?.conversations ?? []).reduce((n, c) => n + c.unread, 0);
  const newDocs = (portal.data?.documents ?? []).filter((d) => d.unread).length;
  const waiting = (portal.data?.offers.length ?? 0) + (portal.data?.questions.length ?? 0);
  const run: Run = (action) => sendPortal(action, portal.reload);
  // Named on every page and form, so nobody acts on the wrong person's care.
  const who = viewing && viewing.relationship !== "Self" ? viewing.name : null;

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
        <div className="max-w-md rounded-card border border-border bg-surface p-8 text-center">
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

  const counts: Partial<Record<View, number>> = {
    visits: allowed("visits") ? waiting : 0,
    care: allowed("documents") ? newDocs : 0,
    messages: unread,
  };
  const items = SECTIONS.flatMap((x) => {
    // A section opens on its first shared page; one with none shared leaves the menu.
    const to = x.pages.find(allowed);
    return to ? [{ ...x, to, count: counts[x.id] ?? 0 }] : [];
  });
  const mainAccount = family.data?.main === true;
  const nav = { items, view, go };
  return (
    // The patient app's palette (navy, sky teal and pink) and typeface, unless the person picked
    // another theme from Appearance; then the portal follows that theme like the rest of the site.
    <div
      data-app-kind={look === "medisense" ? "patient" : undefined}
      className="min-h-dvh bg-page font-sans"
    >
      <PortalTopBar
        {...nav}
        me={{ name: user.name, email: user.email }}
        who={who}
        canGoBack={patients.some((x) => x.relationship === "Self")}
        patients={patients}
        family={mainAccount}
        brand={{
          active: look === "medisense",
          onChange: (on) => setLook(on ? "medisense" : "theme"),
        }}
        onAsk={() => setAsking(true)}
      />
      <main className="mx-auto w-full max-w-340 px-4 pt-6 pb-26 md:px-6 md:pt-8 md:pb-14 xl:px-8">
        {asking && <PortalAssistant onClose={() => setAsking(false)} onView={go} />}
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
          <Empty>
            {who ?? "This patient"}&apos;s {PAGES[view].toLowerCase()} isn&apos;t part of what was
            shared with you.
          </Empty>
        ) : view === "family" ? (
          <FamilyView family={family.data} reload={family.reload} />
        ) : view === "home" ? (
          <HomeView
            home={home.data}
            d={portal.data}
            me={user.name}
            who={who}
            unread={unread}
            family={patients}
            canAddFamily={mainAccount}
            allowed={allowed}
            go={go}
            run={run}
          />
        ) : view === "visits" ? (
          <VisitsView
            d={portal.data}
            who={who}
            people={patients}
            run={run}
            go={go}
            onOpenPerson={(p) =>
              void switchTo(p.relationship === "Self" ? null : p.clientId, "/patient/visits")
            }
          />
        ) : view === "messages" ? (
          <MessagesView key={chat} myId={user.id} patients={patients} startWith={chat} />
        ) : view === "care" || view === "history" || view === "documents" || view === "requests" ? (
          <CareView
            d={portal.data}
            who={who}
            run={run}
            view={view}
            go={go}
            allowed={allowed}
            reload={portal.reload}
          />
        ) : (
          <AccountView
            d={portal.data}
            me={{ name: user.name, email: user.email }}
            who={who}
            run={run}
            onSaved={portal.reload}
          />
        )}
        <p className="mt-8 border-t border-border pt-4 text-small text-ink-700">
          In an emergency call <a href="tel:000">000</a>. To reach Medisense call{" "}
          <a href="tel:0730004100">07 3000 4100</a>.
        </p>
      </main>
      <PortalTabBar {...nav} />
    </div>
  );
}

/* -------------------------------------------------------------------- assistant */

/** Where an answer's action button leads in the portal. */
const ASSIST_VIEW: Record<string, View> = {
  history: "history",
  care: "care",
  messages: "messages",
  documents: "documents",
  upload: "documents",
  visits: "visits",
  appointments: "visits",
  telehealth: "visits",
  requests: "requests",
  funding: "account",
};

/** Ask Medisense in the web portal: answers from the patient's own records, in a side panel. */
function PortalAssistant({ onClose, onView }: { onClose: () => void; onView: Go }) {
  const r = usePatientEnhance();
  return (
    <Sheet
      title="Ask Medisense"
      description="Answers from your own Medisense records, with a link to where you act."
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
