import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { AddTherapist } from "@/features/admin-flow/people/add-therapist";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Add a therapist · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/therapists/new", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <AddTherapist />
    </PageContainer>
  );
}

/** Invites a therapist and works out the checks they must send. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
