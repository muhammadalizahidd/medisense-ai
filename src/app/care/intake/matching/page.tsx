import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { Intake } from "@/features/admin-flow/intake/intake";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Matching · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/intake/matching", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <Intake space="matching" />
    </PageContainer>
  );
}

/** Finding a therapist for everyone Intake has approved. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
