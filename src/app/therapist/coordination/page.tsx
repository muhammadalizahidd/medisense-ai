import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { FollowUpsPage } from "@/features/live/follow-ups/follow-ups-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Follow-ups · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/therapist/coordination", "therapist"))) return <OfflinePage />;
  return (
    <PageContainer>
      <FollowUpsPage />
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
