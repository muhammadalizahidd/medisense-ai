import { Suspense } from "react";
import type { Metadata } from "next";
import { PageContainer, PageLoading } from "@/components/ui/page";
import { MatchTherapist } from "@/features/admin-flow/match-therapist";
import { OfflinePage } from "@/features/live/offline-page";
import { requirePageUser } from "@/server/page-auth";

export const metadata: Metadata = { title: "Match a therapist · Medisense" };

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await requirePageUser(`/care/referrals/${id}/match`, "admin"))) return <OfflinePage />;
  return (
    <PageContainer>
      <MatchTherapist id={id} />
    </PageContainer>
  );
}

/** A ranked shortlist for an accepted referral, and the offer to the chosen therapist. */
export default function Page(props: Parameters<typeof PageContent>[0]) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PageContent {...props} />
    </Suspense>
  );
}
