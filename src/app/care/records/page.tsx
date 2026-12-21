import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { ClinicalRecords } from "@/features/admin-flow/clinical-records";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Clinical records · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/records", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <ClinicalRecords />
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
