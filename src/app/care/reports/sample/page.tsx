import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { SampleReport } from "@/features/reports/sample-report";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Sample report · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/reports/sample", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <SampleReport />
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
