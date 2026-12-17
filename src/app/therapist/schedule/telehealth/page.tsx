import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { TelehealthHub } from "@/features/live/telehealth/hub-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Telehealth · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/therapist/schedule/telehealth", "therapist")))
    return <OfflinePage />;
  return (
    <PageContainer>
      <TelehealthHub />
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
