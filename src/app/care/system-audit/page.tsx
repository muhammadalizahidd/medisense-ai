import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { OperationalReport } from "@/features/ops-audit/operational-report";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "System comparison · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/system-audit", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <OperationalReport />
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
