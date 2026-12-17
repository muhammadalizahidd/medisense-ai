import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { CloseOffPage } from "@/features/live/schedule/close-off-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "To close off · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/therapist/schedule/close-off", "therapist")))
    return <OfflinePage />;
  return (
    <PageContainer>
      <CloseOffPage />
    </PageContainer>
  );
}

/** The session is checked inside Suspense, so the page frame shows straight away. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
