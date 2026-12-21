import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { CloseOff } from "@/features/admin-flow/close-off";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Visits to close off · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/operations/close-off", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <CloseOff />
    </PageContainer>
  );
}

/** Past visits each therapist still has to close off, and the reminders sent. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
