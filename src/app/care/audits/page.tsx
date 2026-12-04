import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OperationsAudit } from "@/features/ask/operations-audit";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Operations audit · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/audits", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <OperationsAudit />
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
