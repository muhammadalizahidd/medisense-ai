import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { ReferralsInbox } from "@/features/admin-flow/referrals-inbox";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Referrals · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/referrals", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <ReferralsInbox />
    </PageContainer>
  );
}

/** Every new referral, however it came in, before it becomes a patient. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
