import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { PatientWebPortal } from "@/features/live/patient-web";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "My Medisense · Patient portal" };

/** The portal's pages; any other address under /patient is a 404. */
const PAGES = [
  "home",
  "visits",
  "care",
  "history",
  "documents",
  "requests",
  "messages",
  "family",
  "account",
];

/** Pages that moved, so saved links and old notifications still land somewhere useful. */
const MOVED: Record<string, string> = {
  appointments: "visits",
  telehealth: "visits",
  payments: "account",
  referrals: "requests",
};

async function Content({ params }: { params: Promise<{ view: string }> }) {
  const { view } = await params;
  const moved = MOVED[view];
  if (moved) redirect(`/patient/${moved}`);
  if (!PAGES.includes(view)) notFound();
  if (!(await requirePageUser(`/patient/${view}`, "client"))) return <OfflinePage />;
  return <PatientWebPortal />;
}

/**
 * The patient web portal, one address per page (/patient/home, /patient/visits…): the same
 * records, rules and actions as the patient app, laid out for a desktop or tablet browser.
 */
export default function PatientPortalPage({ params }: { params: Promise<{ view: string }> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Content params={params} />
    </Suspense>
  );
}
