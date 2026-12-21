import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { TherapistFlowBand } from "@/features/admin-flow/therapist-offer";
import { OfflinePage } from "@/features/live/offline-page";
import { TodayPage } from "@/features/live/today-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Today · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/therapist/home", "therapist"))) return <OfflinePage />;
  return (
    <PageContainer>
      <TherapistFlowBand />
      <TodayPage />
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
