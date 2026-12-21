import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { AddReferral } from "@/features/admin-flow/add-referral";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Add referral · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/referrals/new", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <AddReferral />
    </PageContainer>
  );
}

/** Referrals that come by phone, email, fax or My Aged Care, with the website form's questions. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
