import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { FailedTexts } from "@/features/admin-flow/failed-texts";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Failed texts · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/operations/failed-texts", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <FailedTexts />
    </PageContainer>
  );
}

/** Texts that didn't reach the family, and the numbers to fix. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
