import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { ClinicalOversight } from "@/features/admin-flow/oversight";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Clinical oversight · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/oversight", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <ClinicalOversight />
    </PageContainer>
  );
}

/** Overdue clinical work by therapist and open incidents; admin reminds, reassigns or escalates. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
