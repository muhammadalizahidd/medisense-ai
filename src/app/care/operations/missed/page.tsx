import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { MissedVisits } from "@/features/admin-flow/missed-visits";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Cancelled and did not attend · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/operations/missed", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <MissedVisits />
    </PageContainer>
  );
}

/** Every visit that didn't happen, followed up and rebooked by admin. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
