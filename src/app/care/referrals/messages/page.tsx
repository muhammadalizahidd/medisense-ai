import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { ReferralMessages } from "@/features/admin-flow/referral-messages";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Referral messages · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/referrals/messages", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <ReferralMessages />
    </PageContainer>
  );
}

/** The automatic messages to referrers and families, and what was sent. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
