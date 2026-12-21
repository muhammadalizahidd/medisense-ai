import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { ChangeRequests } from "@/features/admin-flow/change-requests";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Change requests · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/operations/changes", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <ChangeRequests />
    </PageContainer>
  );
}

/** Every request to move, change or cancel a booked visit, owned by admin. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
