import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { EmailCheck } from "@/features/admin-flow/email-check";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Check referrals from email · Medisense" };

async function PageContent() {
  if (!(await requirePageUser("/care/referrals/email", "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <EmailCheck />
    </PageContainer>
  );
}

/** Referral emails, each read into a draft for a person to check. */
export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent />
    </Suspense>
  );
}
