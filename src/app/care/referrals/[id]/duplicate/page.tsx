import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { DuplicateCheck } from "@/features/admin-flow/duplicate-check";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Duplicate check · Medisense" };

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await requirePageUser(`/care/referrals/${id}/duplicate`, "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <DuplicateCheck id={id} />
    </PageContainer>
  );
}

/** A new referral beside the person it might already be. */
export default function Page(props: Parameters<typeof PageContent>[0]) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent {...props} />
    </Suspense>
  );
}
