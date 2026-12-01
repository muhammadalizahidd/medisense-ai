import { Suspense } from "react";
import type { Metadata } from "next";
import { PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { PatientWebPortal } from "@/features/live/patient-web";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "My Medisense · Patient portal" };

async function Content() {
  if (!(await requirePageUser("/my", "client"))) return <OfflinePage />;
  return <PatientWebPortal />;
}

/**
 * The patient web portal: the same records, rules and actions as the patient app, laid out for a
 * desktop or tablet browser. Signed-out visitors are sent to sign in.
 */
export default function MyPortalPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Content />
    </Suspense>
  );
}
