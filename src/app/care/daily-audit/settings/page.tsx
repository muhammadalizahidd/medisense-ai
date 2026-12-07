import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { OfflinePage } from "@/features/live/offline-page";
import { DailyAudit } from "@/features/ops-audit/daily-audit";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Report settings · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/daily-audit/settings", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <DailyAudit view="settings" />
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
