import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { AppRequests } from "@/features/admin-flow/app-requests";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Patient app requests · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/operations/app-requests", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <AppRequests />
    </PageContainer>
  );
}

/** Changes families send from the patient app, approved by admin. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
