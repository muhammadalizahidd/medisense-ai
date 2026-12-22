import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { PayRates } from "@/features/live/pay-rates";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Pay rates · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/hr/pay", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <PayRates />
    </PageContainer>
  );
}

/** How each therapist is paid, and from which date. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
