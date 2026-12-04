import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { ReferralAutomation } from "@/features/ask/referral-automation";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Referral automation · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/referrals/automation", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <ReferralAutomation />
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
